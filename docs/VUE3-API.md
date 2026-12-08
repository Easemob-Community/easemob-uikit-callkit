---
title: Vue 3 Composables 与事件
description: "@easemob-community/callkit-vue3-v5 的 useCallKit、useCallKitEvents、useMediaDevices 与状态快照 API 参考。"
---

# Vue 3 Composables 与事件

## `useCallKit()`

通话控制的主入口 Composable。**必须在 `<EasemobChatCallKitProvider>` 的子组件内调用**。

```ts
import { useCallKit } from '@easemob-community/callkit-vue3-v5'

const kit = useCallKit()
```

### 方法列表

| 方法 | 参数签名 | 返回值 | 说明 |
|---|---|---|---|
| `call` | `(params: { targetUser: string; type?: 'audio' \| 'video'; callerInfo?: UserInfo })` | `Promise<void>` | 发起 1v1 单聊通话（`type` 默认为 `'video'`） |
| `groupCall` | `(params: { groupId: string; participantIds: string[]; groupName?: string; callType?: 'audio' \| 'video'; callerInfo?: UserInfo })` | `Promise<void>` | 发起群聊多人通话（`participantIds` 不可为空，无需包含自己） |
| `inviteMoreParticipants` | `(participantIds: string[])` | `Promise<void>` | 在进行中的群通话里追加邀请新成员 |
| `accept` | `()` | `Promise<void>` | 被叫接听当前来电（自动携带缓存中的本人资料回传） |
| `reject` | `()` | `Promise<void>` | 被叫主动拒绝当前来电 |
| `rejectBusy` | `()` | `Promise<void>` | 被叫以忙线原因拒绝来电 |
| `cancel` | `()` | `Promise<void>` | 主叫在接通前取消呼叫 |
| `hangup` | `(reason?: 'normal' \| 'cancel' \| 'timeout')` | `Promise<void>` | 挂断当前单聊或群聊通话（默认 `'normal'`） |
| `toggleAudio` | `()` | `void` | 切换本地麦克风开关（统一经 Core 状态机同步） |
| `toggleVideo` | `()` | `void` | 切换本地摄像头开关（统一经 Core 状态机同步） |
| `getDevices` | `()` | `Promise<{ cameras: MediaDeviceOption[]; microphones: MediaDeviceOption[] }>` | 枚举可用摄像头与麦克风设备 |
| `switchCamera` | `(deviceId: string)` | `Promise<void>` | 切换至指定摄像头（需本地视频轨处于开启状态） |
| `switchMicrophone` | `(deviceId: string)` | `Promise<void>` | 切换至指定麦克风 |
| `setUserInfo` | `(userId: string, info: { nickname?: string; avatarURL?: string })` | `void` | 显式注入单个用户资料（最高优先级） |
| `setUserInfoMap` | `(map: Record<string, { nickname?: string; avatarURL?: string }>)` | `void` | 批量显式注入用户资料 |
| `getState` | `()` | `CallKitStateSnapshot` | 获取当前通话状态快照 |

### `CallKitStateSnapshot` 类型

`kit.getState()` 返回调用时刻的统一状态快照：

```ts
interface CallKitStateSnapshot {
  isGroup: boolean            // 是否为群聊会话
  isInCall: boolean           // 是否已接通处于通话中
  status: CALL_STATUS         // 状态枚举（IDLE / INVITING / ALERTING / IN_CALL 等）
  callId: string              // 当前通话唯一 ID
  callType: 'audio' | 'video' // 媒体类型
  peerUserId: string          // 单聊对端 userId（群聊为空字符串）
  groupId: string             // 群聊 groupId（单聊为空字符串）
  audioEnabled: boolean       // 本地麦克风是否开启
  videoEnabled: boolean       // 本地摄像头是否开启
  duration: number            // 当前已通话秒数
}
```

---

## `useCallKitEvents()` 与 `callKitEventBus`

用于订阅通话全生命周期事件（如生成聊天话单、埋点上报、联动加载群成员等）。每个订阅方法均返回退订函数 `() => void`，请在组件 `onUnmounted` 时调用退订。

```ts
import { onUnmounted } from 'vue'
import { useCallKitEvents } from '@easemob-community/callkit-vue3-v5'

const events = useCallKitEvents()

const offEnded = events.onCallEnded((payload) => {
  console.log('通话结束:', payload)
})

const offIncoming = events.on('incomingCall', (payload) => {
  console.log('收到来电:', payload)
})

onUnmounted(() => {
  offEnded()
  offIncoming()
})
```

如果在非 Vue 组件上下文（如纯 TypeScript Service 模块）中监听事件，可直接导入单例 `callKitEventBus`：

```ts
import { callKitEventBus } from '@easemob-community/callkit-vue3-v5'

const off = callKitEventBus.on('callEnded', (payload) => {
  console.log('通话结束:', payload)
})
```

### 事件清单

| 分类 | 事件名称 |
|---|---|
| **通用生命周期** | `incomingCall`、`callAccepted`、`callEnded`、`callCanceled`、`callRefused`、`callTimeout`、`callBusy`、`callDurationUpdated`、`callError` |
| **单聊精确事件** | `singleCallInvited`、`singleCallAccepted`、`singleCallConnected`、`singleCallStarted`、`singleCallEnded`、`singleCallCanceled`、`singleCallRefused`、`singleCallTimeout`、`singleCallBusy` |
| **群聊精确事件** | `groupCallInit`、`groupCallInvited`、`groupCallAccepted`、`groupCallConnected`、`groupCallStarted`、`groupCallEnded`、`groupCallCanceled`、`groupCallRefused`、`groupCallTimeout`、`groupCallBusy`、`participantJoined`、`participantLeft` |
| **本地媒体状态** | `localAudioChanged`、`localVideoChanged` |

---

## `useMediaDevices()`

提供响应式的摄像头与麦克风设备列表，并自动监听浏览器 `navigator.mediaDevices` 的 `devicechange` 热插拔事件：

```ts
import { useMediaDevices } from '@easemob-community/callkit-vue3-v5'

const {
  cameras,              // Ref<MediaDeviceOption[]>
  microphones,          // Ref<MediaDeviceOption[]>
  selectedCameraId,     // Ref<string>
  selectedMicrophoneId, // Ref<string>
  refresh,              // () => Promise<void>
  selectCamera,         // (deviceId: string) => Promise<void>
  selectMicrophone,     // (deviceId: string) => Promise<void>
} = useMediaDevices()
```

---

## 只读状态 Store 与底层诊断

当需要自定义通话状态栏或读取底层环境告警时，可按需使用以下辅助入口：

- **`useSingleCallStore()` / `useGroupCallStore()` / `useGlobalCallStore()`**：只读消费格式化通话计时（`formattedCallDuration` / `formattedDuration`）、群聊实时成员列表（`participantList`）与窗口最小化状态（`isMinimized`）。
- **`useCallKitCore()`**：读取底层媒体诊断状态，包括 `mediaInputStatus`（无麦克风/无摄像头输入告警）、`autoplayBlocked`（浏览器自动播放拦截标记）、`networkOnline`、`error`，以及手动触发音频恢复的 `resumeAutoplay()`。

---

## 已知限制与注意事项

1. **群成员数据源**：`EasemobChatGroupCall` 的通话中邀请面板依赖外部传入 `:members` Prop；未传时仍可正常接听和观看群视频，但点击「邀请成员」列表为空。
2. **浏览器自动播放限制**：部分桌面或移动端浏览器在用户未产生交互手势前可能拦截远端音频自动播放，此时通话窗口会弹出「恢复声音」提示条，用户点击一次即可恢复（或由业务按钮调用 `useCallKitCore().resumeAutoplay()`）。
3. **连接登出顺序**：退出账号时，务必先将传给 Provider 的 `chatClient.value` 置为 `null`（触发内部安全销毁与退出声网频道），再调用 `client.logout()`。
