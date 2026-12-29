# 单聊与群聊通话

完成接入后，可以给一位用户发起语音或视频通话，也可以邀请多位群成员。下面用场景入口区分 Web 和 App 的调用方式。

| 想做什么 | 从这里开始 |
| --- | --- |
| 给一位用户发起语音或视频通话 | [一对一通话](#一对一音视频通话) |
| 发起群通话，或在通话中追加邀请 | [群组多人通话](#群组多人通话与追加邀请) |
| 在来电和通话窗口显示昵称、头像 | [提供用户资料](#用户资料补全-web-端推荐实现) |
| 开关麦克风、摄像头或切换设备 | [媒体控制](#媒体控制与设备切换) |
| 通话结束后添加一条聊天记录 | [记录通话结果](#监听通话结束写入聊天话单) |

## 一对一音视频通话

### Web 端（Vue 3）

在 `EasemobChatCallKitProvider` 子组件内使用 `useCallKit()`：

```ts
import { useCallKit } from '@easemob-community/callkit-vue3-v5'

const kit = useCallKit()

// 分别绑定到对应按钮，按通话阶段调用
const dial = () => kit.call({ targetUser: 'bob', type: 'video' })
const cancel = () => kit.cancel() // 等待对方接听时
const hangup = () => kit.hangup() // 接通后
```

被叫端默认由 `<InvitationNotification />` 自动弹出接听/拒绝通知卡；如需在自定义业务 UI 中接管来电操作，可调用 `kit.accept()`、`kit.reject()` 或 `kit.rejectBusy()`。

### App 端（uni-app x / 传统 uni-app）

```ts
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'

// 使用登录时创建的 host，按用户选择发起一次呼叫
function dial(calleeUserId: string, video: boolean) {
  return host.inviteCall({
    calleeUserId,
    callType: video ? CALL_TYPE.VIDEO_1V1 : CALL_TYPE.AUDIO_1V1,
  })
}
```

默认情况下，外呼或收到来电时，Host 会自动导航至 `/pages/call/call`，由 `<em-call-stage>` 接管预览、振铃、接听与挂断。

## 群组多人通话与追加邀请

### Web 端发起群通话或追加邀请 {#web-端群聊与中途拉人}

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

### App 端选群成员并提前提供资料 {#app-端群聊成员选择与资料预热}

::: warning 取消选择时不要发起群呼
只有省略 `host.inviteGroupCall` 的 `participantIds` 才会查询并邀请全群其他成员。传入 `[]` 或过滤后只剩自己都会报错。直接调用 Core 的 `inviteGroupCall` 和 `inviteMoreParticipants` 时，必须传入非空列表，每个 ID 都要是非空白字符串。
:::

用 `await host.fetchGroupMemberIds(groupId)` 获取候选成员，在用户确认选择后调用下列函数。Host 会在发出邀请前预加载成员资料。

```ts
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'

async function inviteSelected(groupId: string, selectedIds: string[]) {
  const participantIds = [...new Set(selectedIds)].filter(id => id && id !== host.userId)
  if (!participantIds.length) return 0
  return host.inviteGroupCall({
    groupId,
    participantIds,
    callType: CALL_TYPE.VIDEO_MULTI, // 群语音用 CALL_TYPE.AUDIO_MULTI
  })
}
```

成员查询需要注册 `GroupManager`。Host 每次请求 200 人，按游标翻页并排除本人、去重。如果还有下一页却缺少游标、游标重复或读取 100 页仍未结束，查询会失败。请提示重试，避免使用不完整的名单发起群呼。

### App 通话中邀请成员 {#app-invite}

进入群语音或群视频后，点击右上角的人像加号。面板每页展示 20 人，支持跨页勾选。自己、已接听和已入房的成员会被排除，尚未接听的成员可以再次邀请。

点击「邀请」后，关闭面板不会撤回已提交的请求。重新打开可以查看发送进度，失败后可重试。按系统返回键会先关闭选人面板，通话继续。

使用[标准通话页](./advanced#app-通话页-json-事件桥协议)即可转发 `invite-action`。自行实现选人界面时，在当前群通话内调用 `await host.core.inviteMoreParticipants(['dave'])`，并捕获发送异常。

::: info 群呼实时投递边界
服务端仅向呼叫时刻在线且能接收实时 WebSocket 消息的被邀请成员投递群呼邀请；当时离线或进程被系统挂起的成员重新上线后不会收到历史群呼补投。
:::

## 在 Web 通话中显示昵称和头像 {#用户资料补全-web-端推荐实现}

登录后可调用 `kit.setUserInfo(myId, { nickname, avatarURL })` 提供自己的昵称和头像。再给 Provider 传入 `get-user-info`，以便在需要时批量获取对方或其他成员的资料。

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

## 通话结束后添加一条聊天记录 {#监听通话结束写入聊天话单}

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
