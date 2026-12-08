# API 与组件参考手册（`@easemob-community/callkit-vue3-v5`）

## 1. 组件一览与 Props / Emits

### `EasemobChatCallKitProvider`
根装配组件，负责初始化 `CallKitCore`、`WebRtcService`、铃声服务与 IM 监听，并在 `chatClient` 切换/置空时自动热更新或销毁。

| Prop | 类型 | 必填 | 说明 |
|---|---|---|---|
| `chatClient` | `SDK5ChatClient` | 是 | 已登录且注册了 `ChatManager` 的 `easemob-websdk@5.x` 实例 |
| `agoraAppId` | `string` | 否 | 声网 AppId；不传则由环信服务端 `getRTCTokenInfo` 动态返回 |
| `agoraClient` | `any` | 否 | 注入自定义 Agora RTC Client；空闲时立即替换，通话中待挂断后生效 |
| `initConfig` | `CallKitV5InitConfig` | 否 | 初始化配置（超时、铃声、日志级别等，见下表） |
| `getUserInfo` | `UserInfoProvider` | 否 | 批量查询用户昵称/头像：`(userIds: string[]) => Promise<Array<{ userId: string; nickname?: string; avatarUrl?: string }>>` |
| `getGroupInfo` | `GroupInfoProvider` | 否 | 批量查询群组名称/头像：`(groupIds: string[]) => Promise<Array<{ groupId: string; groupName?: string; groupAvatar?: string }>>` |
| `isMiniCore` | `boolean` | 否 | `miniCore` 兼容标记，默认 `false` |

#### `CallKitV5InitConfig`
| 字段 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `debug` | `boolean` | `false` | 开启调试日志（等价于 `LogLevel.DEBUG`） |
| `logLevel` | `LogLevel` | 自动 | 显式日志级别（`ERROR` / `WARN` / `INFO` / `DEBUG` / `VERBOSE`），优先级高于 `debug` |
| `enableRingtone` | `boolean` | `true` | 是否启用来电/去电 WebAudio 合成提示音（页面隐藏时自动停铃） |
| `draggable` | `boolean` | `true` | 通话窗口是否可拖拽 |
| `resizable` | `boolean` | `true` | 预留兼容配置 |
| `inviteTimeout` | `number` | `30000` | 呼叫邀请超时时间（毫秒） |

---

### `EasemobChatSingleCall`
1v1 单聊大窗 + 最小化悬浮小窗，根据单聊事件自动显隐。

- **Props（均可选）**：
  - `targetUser?: string`：主叫目标用户 ID（默认自动从 Core 状态推断）
  - `type?: 'audio' | 'video'`：通话类型（默认自动从 Core 状态读取）
  - `backgroundImage?: string`：视频等待态自定义背景图 URL（支持本地静态资源路径）
  - `enableRingtone?: boolean`：默认 `true`
- **Emits**：
  - `callStarted: []`
  - `callEnded: []`
  - `callCanceled: []`

---

### `EasemobChatGroupCall`（别名：`EasemobChatMultiCall`）
多人音视频通话大窗（支持宫格 `VideoGrid` / 主视频 `MainVideoLayout` 切换）与最小化小窗，根据群聊状态自动显隐。

- **Props（均可选，但群聊邀请面板依赖 `members`）**：
  - `groupId?: string`：当前群 ID
  - `groupName?: string`：当前群名称
  - `members?: GroupMember[]`：群成员列表 `Array<{ userId: string; nickname?: string; avatarUrl?: string }>`，供通话中「邀请成员」弹层筛选未入会的群成员

---

### `InvitationNotification`
被叫右上角来电通知卡片（自动区分单聊/群聊、语音/视频，展示头像昵称及接听/拒绝按钮），无需传任何 Props，挂载在 Provider 内即可自动工作。

---

### 其他可独立复用的 UI 组件
- `DeviceSelector`：摄像头/麦克风切换弹层（单聊和群聊底部控制栏已内置接入）。
- `EasemobChatMiniWindow`：通用最小化悬浮窗（`@expand`、`@close`）。

---

## 2. `useCallKit()` 门面 API

必须在 `EasemobChatCallKitProvider` 的子组件内调用：

```ts
const kit = useCallKit()
```

| 方法 | 参数签名 | 返回值 | 说明 |
|---|---|---|---|
| `call` | `(params: { targetUser: string; type?: 'audio' \| 'video'; callerInfo?: UserInfo })` | `Promise<void>` | 发起 1v1 通话（默认 `'video'`） |
| `groupCall` | `(params: { groupId: string; participantIds: string[]; groupName?: string; callType?: 'audio' \| 'video'; callerInfo?: UserInfo })` | `Promise<void>` | 发起群聊通话（`participantIds` 不可为空） |
| `inviteMoreParticipants` | `(participantIds: string[])` | `Promise<void>` | 群通话进行中追加邀请成员 |
| `accept` | `()` | `Promise<void>` | 被叫接听当前来电（自动附带本地缓存的本人资料作为 `calleeInfo` 回传） |
| `reject` | `()` | `Promise<void>` | 被叫主动拒绝来电 |
| `rejectBusy` | `()` | `Promise<void>` | 被叫以忙线状态拒绝来电 |
| `hangup` | `(reason?: 'normal' \| 'cancel' \| 'timeout')` | `Promise<void>` | 挂断当前单聊或群聊（默认 `'normal'`） |
| `cancel` | `()` | `Promise<void>` | 主叫在接通前取消呼叫 |
| `toggleAudio` | `()` | `void` | 切换本地麦克风开关（单聊/群聊统一经 Core 状态机驱动） |
| `toggleVideo` | `()` | `void` | 切换本地摄像头开关（单聊/群聊统一经 Core 状态机驱动） |
| `getDevices` | `()` | `Promise<{ cameras: MediaDeviceOption[]; microphones: MediaDeviceOption[] }>` | 枚举可用摄像头与麦克风 |
| `switchCamera` | `(deviceId: string)` | `Promise<void>` | 切换摄像头（需本地视频轨已开启） |
| `switchMicrophone` | `(deviceId: string)` | `Promise<void>` | 切换麦克风 |
| `setUserInfo` | `(userId: string, info: { nickname?: string; avatarURL?: string })` | `void` | 显式注入单个用户资料（最高优先级） |
| `setUserInfoMap` | `(map: Record<string, { nickname?: string; avatarURL?: string }>)` | `void` | 批量注入用户资料 |
| `getState` | `()` | `CallKitStateSnapshot` | 获取单聊/群聊统一的当前状态快照 |

### `CallKitStateSnapshot` 结构
```ts
interface CallKitStateSnapshot {
  isGroup: boolean                 // 是否为群聊
  isInCall: boolean                // 是否已接通处于通话中
  status: CALL_STATUS              // CALL_STATUS 枚举（IDLE / INVITING / ALERTING / IN_CALL 等）
  callId: string                   // 当前通话 ID
  callType: 'audio' | 'video'      // 媒体类型
  peerUserId: string               // 单聊对端 userId（群聊为空字符串）
  groupId: string                  // 群聊 groupId（单聊为空字符串）
  audioEnabled: boolean            // 本地麦克风是否开启
  videoEnabled: boolean            // 本地摄像头是否开启
  duration: number                 // 已通话秒数
}
```
> 注意：`getState()` 返回的是调用时刻的快照对象；如需在模板中响应式读取单聊/群聊状态或每秒通话时长，可结合 `useSingleCallStore()` / `useGroupCallStore()` 或事件驱动更新。

---

## 3. 事件订阅：`useCallKitEvents()` 与 `useCallKitCore()`

### 业务层快捷事件：`useCallKitEvents()`
适合在业务组件中监听通话结束生成聊天话单、统计时长等：

```ts
import { onUnmounted } from 'vue'
import { useCallKitEvents } from '@easemob-community/callkit-vue3-v5'

const events = useCallKitEvents()

// 监听通话结束
const offCallEnded = events.onCallEnded((payload) => {
  // payload 包含 callId, reason, duration, callerUserId, calleeUserId, isLocal 等字段
  console.log('callEnded:', payload)
})

// 监听任意其它事件（返回退订函数）
const offIncoming = events.on('incomingCall', (payload) => {
  console.log('收到来电:', payload)
})

onUnmounted(() => {
  offCallEnded()
  offIncoming()
})
```

### 常用事件名列表
- **通用 / 来电**：`incomingCall`、`callAccepted`、`callEnded`、`callCanceled`、`callRefused`、`callTimeout`、`callBusy`、`callDurationUpdated`、`callError`
- **单聊精确事件**：`singleCallInvited`、`singleCallAccepted`、`singleCallConnected`、`singleCallStarted`、`singleCallEnded`、`singleCallCanceled`、`singleCallRefused`、`singleCallTimeout`、`singleCallBusy`
- **群聊精确事件**：`groupCallInit`、`groupCallInvited`、`groupCallAccepted`、`groupCallConnected`、`groupCallStarted`、`groupCallEnded`、`groupCallCanceled`、`groupCallRefused`、`groupCallTimeout`、`groupCallBusy`、`participantJoined`、`participantLeft`
- **本地媒体变更**：`localAudioChanged`、`localVideoChanged`

> 非 Vue 组件上下文（如纯 TS service 模块）可直接导入单例 `callKitEventBus` 使用 `callKitEventBus.on(event, handler)`。

---

## 4. 设备与高级响应式状态读取

- **`useMediaDevices()`**：提供响应式的 `cameras`、`microphones`、`selectedCameraId`、`selectedMicrophoneId`、`refresh()`、`selectCamera()`、`selectMicrophone()`，并自动监听浏览器 `navigator.mediaDevices` 设备热插拔。
- **`useSingleCallStore()` / `useGroupCallStore()` / `useGlobalCallStore()`**：只读消费格式化时长（`formattedCallDuration` / `formattedDuration`）、群成员实时状态（`participantList`）或窗口最小化状态（`isMinimized`）。
- **`useCallKitCore()`**：当业务需要读取底层诊断信息（`mediaInputStatus` 无麦克风/无画面告警、`autoplayBlocked` 自动播放受阻状态、`networkOnline`、`error`）或调用 `resumeAutoplay()` 时使用。
