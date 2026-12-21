# useCallKit

Vue 3 Web 端发起与控制单群聊音视频通话、切换媒体设备、显式注入用户资料以及读取统一状态快照的主门面函数。

## 导入与签名

```ts
import { useCallKit } from '@easemob-community/callkit-vue3-v5'

const kit = useCallKit()
```

## 返回方法

| 方法 | 参数签名 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `call` | `(params: { targetUser: string; type?: 'audio' \| 'video'; callerInfo?: UserInfo })` | `Promise<void>` | 发起 1v1 单聊通话（默认 `'video'`） |
| `groupCall` | `(params: { groupId: string; participantIds: string[]; groupName?: string; callType?: 'audio' \| 'video'; callerInfo?: UserInfo })` | `Promise<void>` | 发起群聊多人通话（`participantIds` 不可为空，无需包含本人） |
| `inviteMoreParticipants` | `(participantIds: string[])` | `Promise<void>` | 群通话进行中追加邀请新成员 |
| `accept` | `()` | `Promise<void>` | 被叫接听当前来电（自动附带缓存中的本人资料回传） |
| `reject` | `()` | `Promise<void>` | 被叫主动拒绝当前来电 |
| `rejectBusy` | `()` | `Promise<void>` | 被叫以忙线状态拒绝来电 |
| `cancel` | `()` | `Promise<void>` | 主叫在接通前主动取消呼叫 |
| `hangup` | `(reason?: 'normal' \| 'cancel' \| 'timeout')` | `Promise<void>` | 挂断当前单聊或群聊通话（默认 `'normal'`） |
| `toggleAudio` | `()` | `void` | 切换本地麦克风静音开关（统一经 Core 状态机驱动） |
| `toggleVideo` | `()` | `void` | 切换本地摄像头开关（统一经 Core 状态机驱动） |
| `getDevices` | `()` | `Promise<{ cameras: MediaDeviceOption[]; microphones: MediaDeviceOption[] }>` | 枚举可用摄像头与麦克风 |
| `switchCamera` | `(deviceId: string)` | `Promise<void>` | 切换活动摄像头（需本地视频轨已开启） |
| `switchMicrophone` | `(deviceId: string)` | `Promise<void>` | 切换活动麦克风 |
| `setUserInfo` | `(userId: string, info: { nickname?: string; avatarURL?: string })` | `void` | 显式注入单个用户资料（最高优先级） |
| `setUserInfoMap` | `(map: Record<string, { nickname?: string; avatarURL?: string }>)` | `void` | 批量显式注入用户资料 |
| `getState` | `()` | `CallKitStateSnapshot` | 获取当前单聊/群聊统一的即时状态快照 |

## 最小用法

```ts
const kit = useCallKit()

// 登录后注入本人资料，使外呼/接听信令直接携带昵称头像
kit.setUserInfo('alice', { nickname: 'Alice', avatarURL: 'https://example.com/a.png' })

// 分别绑定拨号按钮和接通后的控制按钮
const dial = () => kit.call({ targetUser: 'bob', type: 'video' })
const toggleMute = () => kit.toggleAudio()
const hangup = () => kit.hangup()
```

## 使用边界

必须在 [`EasemobChatCallKitProvider`](/callkit/components/provider) 的子组件中调用；切勿在挂载 Provider 的同级组件 setup 顶层立即调用 `kit.call()`，也不要绕过 `toggleAudio()` / `toggleVideo()` 直接调用底层声网 SDK 的推流接口。
