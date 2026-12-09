# 单聊与群聊通话

本文介绍在完成快速开始接入后，如何在 Web 与移动端发起一对一及群组音视频通话、补全成员资料、控制媒体设备以及在通话结束时生成聊天话单。

## 一对一音视频通话

### Web 端（Vue 3）

在 `EasemobChatCallKitProvider` 子组件内使用 `useCallKit()`：

```ts
import { useCallKit } from '@easemob-community/callkit-vue3-v5'

const kit = useCallKit()

// 发起 1v1 视频通话（语音传 type: 'audio'）
await kit.call({
  targetUser: 'bob',
  type: 'video',
})

// 主叫在接通前取消呼叫
await kit.cancel()

// 通话接通后挂断
await kit.hangup()
```

被叫端默认由 `<InvitationNotification />` 自动弹出接听/拒绝通知卡；如需在自定义业务 UI 中接管来电操作，可调用 `kit.accept()`、`kit.reject()` 或 `kit.rejectBusy()`。

### App 端（uni-app x / 传统 uni-app）

```ts
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'

// 一对一视频外呼
await host.inviteCall({
  calleeUserId: 'bob',
  callType: CALL_TYPE.VIDEO_1V1,
})

// 一对一语音外呼
await host.inviteCall({
  calleeUserId: 'bob',
  callType: CALL_TYPE.AUDIO_1V1,
})
```

外呼或收到来电时，Host 会自动导航至 `/pages/call/call`，由 `<em-call-stage>` 接管预览、振铃、接听与挂断。

## 群组多人通话与追加邀请

### Web 端群聊与中途拉人

环信 IM SDK 5 的 `ChatClient` 核心未内置群成员列表查询，`<EasemobChatGroupCall>` 顶部的「邀请成员」面板依赖外部传入 `:members` 过滤未入会成员：

```vue
<EasemobChatGroupCall
  :group-id="activeGroupId"
  :group-name="activeGroupName"
  :members="activeGroupMembers"
/>
```

发起群通话与通话中追加邀请（`participantIds` 只需传**被邀请的其他成员 ID**，无需包含当前登录用户本人）：

```ts
// 发起群视频（群语音传 callType: 'audio'）
await kit.groupCall({
  groupId: 'group-1001',
  groupName: '产品周会',
  participantIds: ['bob', 'carol'],
  callType: 'video',
})

// 通话进行中追加邀请成员
await kit.inviteMoreParticipants(['dave'])
```

> 当用户作为**被叫**接听群通话时，可监听 `groupCallAccepted` 事件按 `payload.groupId` 异步加载群成员赋给 `activeGroupMembers`，确保被叫在通话中也能使用邀请面板。

### App 端群聊成员选择与资料预热

推荐先拉取群成员并经业务选人弹窗勾选后，显式传入 `participantIds`（省略 `participantIds` 时会默认邀请全群除自己外的所有成员）：

```ts
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'

// 1. 拉取群内除本人外的成员 ID
const allMemberIds = await host.fetchGroupMemberIds('group_001')
const selectedIds = allMemberIds.slice(0, 3) // 实际替换为选人组件结果

// 2. 预热昵称与头像缓存后发起群呼
await host.primeUserProfiles(selectedIds)
await host.inviteGroupCall({
  groupId: 'group_001',
  participantIds: selectedIds,
  callType: CALL_TYPE.VIDEO_MULTI, // 群语音用 CALL_TYPE.AUDIO_MULTI
})
```

::: info 群呼实时投递边界
服务端仅向呼叫时刻在线且能接收实时 WebSocket 消息的被邀请成员投递群呼邀请；当时离线或进程被系统挂起的成员重新上线后不会收到历史群呼补投。
:::

## 用户资料补全（Web 端推荐实现）

建议在登录成功后调用一次 `kit.setUserInfo(myId, { nickname, avatarURL })`，并为 `EasemobChatCallKitProvider` 配置 `:get-user-info` 批量兜底：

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

export function createSDK5UserInfoProvider(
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

## 媒体控制与设备切换

Web 端静音、摄像头开关与外设切换必须通过 `useCallKit()`（或 [`useMediaDevices()`](../api/composables/use-media-devices)）调用，切勿绕过状态机直接操作声网 Client：

```ts
kit.toggleAudio()
kit.toggleVideo()

const { cameras, microphones } = await kit.getDevices()
if (cameras[0]) await kit.switchCamera(cameras[0].deviceId)
if (microphones[0]) await kit.switchMicrophone(microphones[0].deviceId)
```

## 监听通话结束写入聊天话单

在聊天应用中，可订阅 `callEnded` 事件把通话时长或结束原因写入本地会话消息列表：

```ts
import { onUnmounted } from 'vue'
import { useCallKitEvents } from '@easemob-community/callkit-vue3-v5'

const events = useCallKitEvents()
const offEnded = events.onCallEnded((payload) => {
  console.log('通话结束:', payload.callId, payload.reason, payload.duration)
})

onUnmounted(() => offEnded())
```

App 端则可通过 `createCallKitHost({ onEvent })` 或 `createUniappAppCallKit({ onEvent })` 监听 `event.type === 'callEnded'` 完成相同的话单记录。
