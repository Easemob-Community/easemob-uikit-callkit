---
title: 发起与管理通话
description: 在 Vue 3 Web 中实现 1v1 与多人群聊音视频、通话中追加成员、三级用户资料补全、设备切换及聊天话单落库。
---

# 发起与管理通话

本文介绍在完成 [快速开始](/callkit/vue3/quickstart) 的 Provider 挂载后，如何处理单聊、群聊、用户头像昵称展示、摄像头/麦克风切换以及通话结束话单记录。

## 一对一单聊通话

在 `<EasemobChatCallKitProvider>` 的子组件中通过 `useCallKit()` 发起或响应 1v1 通话：

```ts
import { useCallKit } from '@easemob-community/callkit-vue3-v5'

const kit = useCallKit()

// 发起 1v1 视频通话（type 支持 'video' | 'audio'，默认 'video'）
await kit.call({
  targetUser: 'bob',
  type: 'video',
})

// 主叫在接通前主动取消呼叫
await kit.cancel()

// 通话接通后挂断
await kit.hangup()
```

被叫端默认由 `<InvitationNotification />` 弹窗展示接听与拒绝按钮，用户点击后组件会自动调用接听/拒绝逻辑。如果你希望在自定义业务横幅中控制接听，也可直接调用：

```ts
await kit.accept()     // 接听来电
await kit.reject()     // 主动拒绝
await kit.rejectBusy() // 以忙线状态拒绝
```

---

## 群组多人通话与追加邀请

### 1. 绑定当前群成员列表

环信 IM SDK 5 的 `ChatClient` 核心实例未内置群成员拉取接口。`<EasemobChatGroupCall>` 顶部控制栏的 **「邀请成员」** 弹窗会从你传入的 `:members` Prop 中自动过滤出尚未入会的成员供用户勾选：

```vue
<EasemobChatGroupCall
  :group-id="activeGroupId"
  :group-name="activeGroupName"
  :members="activeGroupMembers"
/>
```

`activeGroupMembers` 的结构为 `GroupMember[]`：

```ts
import { ref } from 'vue'
import type { GroupMember } from '@easemob-community/callkit-vue3-v5'

const activeGroupMembers = ref<GroupMember[]>([
  { userId: 'alice', nickname: 'Alice', avatarUrl: 'https://example.com/a.png' },
  { userId: 'bob', nickname: 'Bob', avatarUrl: 'https://example.com/b.png' },
  { userId: 'carol', nickname: 'Carol', avatarUrl: 'https://example.com/c.png' },
])
```

### 2. 发起群通话与中途追加成员

调用 `kit.groupCall()` 时，`participantIds` 只需传入**被邀请的其他群成员 `userId`**（无需包含当前登录者本人，状态机会自动将本人作为本地参与者加入）：

```ts
// 发起群视频通话（群语音传 callType: 'audio'）
await kit.groupCall({
  groupId: 'group-1001',
  groupName: '产品评审会',
  participantIds: ['bob', 'carol'],
  callType: 'video',
})

// 通话进行中通过代码追加邀请新成员
await kit.inviteMoreParticipants(['dave'])
```

### 3. 被叫接听群聊时同步群成员

当用户作为**被叫**收到群聊邀请并接听时，建议监听 `groupCallInit` 或 `groupCallAccepted` 事件，按事件携带的 `groupId` 异步拉取该群成员列表赋给 `activeGroupMembers`，这样被叫在通话界面中也能打开邀请面板继续拉人：

```ts
import { onUnmounted } from 'vue'
import { useCallKitEvents } from '@easemob-community/callkit-vue3-v5'

const events = useCallKitEvents()
const off = events.on('groupCallAccepted', async (payload) => {
  if (payload.groupId) {
    activeGroupMembers.value = await fetchMyGroupMembers(payload.groupId)
  }
})

onUnmounted(() => off())
```

---

## 用户与群组资料补全（三级优先级）

为了避免来电弹窗与视频宫格只展示裸 `userId`，CallKit 内部按字段维护**三级资料优先级**（低优先级不会覆盖高优先级已有值，仅补全缺失字段）：

1. **Level 3 — 显式注入（最高优先级）**：调用 `kit.setUserInfo(userId, info)` 或 `kit.setUserInfoMap(map)` 写入。
2. **Level 2 — 信令随包携带**：主叫外呼时自动读取本地缓存中的本人资料随 `invite` 信令发出；被叫点击接听时自动将本人资料随 `answerCall` 回传。
3. **Level 1 — Provider 异步查询**：缓存缺失时自动调用 Provider 上的 `:get-user-info` 与 `:get-group-info` 批量补全（内置账号切换代际保护，旧账号在途请求不会串号）。

> [!IMPORTANT] 注意头像字段名的大小写区分
> - `kit.setUserInfo` / `kit.setUserInfoMap` / `callerInfo` 使用 **`avatarURL`**（大写 `URL`）；
> - Provider `:get-user-info` 返回项与群聊 `:members` 使用 **`avatarUrl`**（驼峰 `Url`）。

### 推荐实践：登录时注入本人资料 + Provider 批量兜底

```ts
// 1. 当前用户登录成功后注入本人资料，让外呼/接听信令直接携带给对端，秒级显示
kit.setUserInfo(currentUser.id, {
  nickname: currentUser.name,
  avatarURL: currentUser.avatar,
})
```

Provider 侧支持对接**业务自有用户接口**或**环信 `UserInfoManager`**：

::: code-group

```ts [对接业务自有接口]
import type { GroupInfoProvider, UserInfoProvider } from '@easemob-community/callkit-vue3-v5'

const getUserInfo: UserInfoProvider = async (userIds) => {
  const res = await fetch('/api/users/batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userIds }),
  })
  const list: Array<{ id: string, name: string, avatar: string }> = await res.json()
  return list.map(item => ({
    userId: item.id,
    nickname: item.name,
    avatarUrl: item.avatar,
  }))
}

const getGroupInfo: GroupInfoProvider = async (groupIds) => {
  const res = await fetch('/api/groups/batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ groupIds }),
  })
  const list: Array<{ id: string, name: string, icon: string }> = await res.json()
  return list.map(item => ({
    groupId: item.id,
    groupName: item.name,
    groupAvatar: item.icon,
  }))
}
```

```ts [对接环信 UserInfoManager]
import type { SDK5ChatClient, UserInfoProvider } from '@easemob-community/callkit-vue3-v5'

export function createUserInfoProvider(
  getClient: () => SDK5ChatClient | null,
): UserInfoProvider {
  return async (userIds: string[]) => {
    const client = getClient()
    if (!client?.userInfoManager || !userIds.length) return []

    const users = await client.userInfoManager.getUserInfoByAttribute({
      userIds,
      attributes: ['nickname', 'avatarUrl'],
    })

    return users.map(u => ({
      userId: u.userId,
      nickname: u.nickname,
      avatarUrl: u.avatarUrl,
    }))
  }
}
```

:::

---

## 媒体控制与音视频设备切换

> [!WARNING]
> 开关麦克风和摄像头必须统一调用 `kit.toggleAudio()` / `kit.toggleVideo()` 走 Core 状态机，切勿绕过组件库直接操作底层声网实例的 `publish` / `unpublish`。

```ts
// 切换本地麦克风静音 / 取消静音
kit.toggleAudio()

// 切换本地摄像头开启 / 关闭
kit.toggleVideo()

// 枚举当前浏览器可用的摄像头与麦克风
const { cameras, microphones } = await kit.getDevices()

// 切换至指定设备
if (cameras[0]) await kit.switchCamera(cameras[0].deviceId)
if (microphones[0]) await kit.switchMicrophone(microphones[0].deviceId)
```

单聊与群聊窗口底部控制栏的「设置（齿轮）」按钮已内置接入 `<DeviceSelector />` 设备切换弹层；如需自建设置面板并监听 USB/蓝牙耳机热插拔，可使用 `useMediaDevices()` Composable（详见 [Composables 与事件](/callkit/vue3/api#usemediadevices)）。

---

## 监听通话结束写入聊天话单

即时通讯应用中，通常需要在通话结束时向当前聊天窗口插入一条本地「通话时长 / 已取消 / 对方已拒绝」系统提示或自定义消息：

```ts
import { onUnmounted } from 'vue'
import { useCallKitEvents } from '@easemob-community/callkit-vue3-v5'

const events = useCallKitEvents()

const offEnded = events.onCallEnded((payload) => {
  console.log('通话结束:', {
    callId: payload.callId,
    reason: payload.reason,
    duration: payload.duration,
  })
  // 在此处将话单记录写入业务聊天列表或上报统计
})

onUnmounted(() => {
  offEnded()
})
```
