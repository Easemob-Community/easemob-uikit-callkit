# Spec — callkit-v5-vue3 P1：单聊 RTC 与 UI

状态：待审批
阶段：P1（单聊 RTC 与 UI）
包：`packages/callkit-v5-vue3`（`@easemob-community/callkit-vue3-v5`）
依赖：`@easemob-community/callkit-core-v5`（workspace）、`agora-rtc-sdk-ng`、`easemob-websdk` 5.x、Vue 3

## 1. 背景与已核实事实

- P0 已完成：`src/index.ts`、`src/platform/factory.ts`、`src/platform/im/SDK5IMConnectionAdapter.ts`（含测试）、`factory.test.ts`、playground；typecheck / vitest 30 / build 通过。
- core-v5 合同：`CallKitCore` 配置 `rtcAdapter` 后会**自动驱动** `joinChannel / leaveChannel / publishLocalTracks / unpublishLocalTracks / setAudioEnabled / setVideoEnabled`；失败会回滚状态机。Vue 层**不得**重复执行这些指令。
- 单聊媒体开关唯一事实源是 `core.toggleAudio()/toggleVideo()`。
- 单聊 RTC 指令来源：状态机 `SHOULD_JOIN_RTC` → core 发 `shouldJoinRtc` + `shouldPublishTracks`；`CALL_ENDED` → `shouldLeaveRtc`。
- 取消错误名必须为 `CallKitRtcCancelledError`，core 视为正常控制流。
- 事件 payload 已含 `incomingCall.callerInfo`、`callAccepted.calleeInfo`；`callDurationUpdated` 是唯一计时来源。
- v4 源码未改动，可作为只读迁移参考；新包不复用 v4 的 `SignalRouter / CallService / 状态机 / callTimer`。

## 2. 目标

1. 新增 Web RTC 实现（服务 + 适配器），由 core 驱动完成单聊语音/视频通话。
2. 新增 Vue 3 状态桥与公开 API：单聊状态投影、媒体开关、接听/拒绝/挂断/取消。
3. 迁移单聊 UI：Provider、SingleCall、CallWaiting、CallStream、Controls、InfoBar、MiniWindow、InvitationNotification。
4. 单聊验收场景可手动验证，类型检查/单测/构建通过。

## 3. 非目标

- 不做群聊（P2）；不实现铃声、设备切换 UI、autoplay 恢复入口（P3）。
- 不修改 `callkit-core-v5` 源码与信令协议。
- 不引入 Pinia；store 用模块级 `reactive`，保持 `useXStore()` 调用形态。
- 不改 v4 包任何文件。

## 4. 架构决策

### 4.1 装配与所有权
- `createCallKitV5()` 仍是唯一装配入口（Provider 调用），新增可选参数：`rtcService`、`resolveUserIdByRtcUid`。
- Provider 负责：
  1. 创建非响应式 `WebRtcService` 并 `initialize()`；
  2. 创建 `WebRtcAdapter`（注入 service、日志、`reportRtcEvent` 回调、UID→userId 解析）；
  3. 调 `createCallKitV5({ client, rtcAdapter, onEvent: handleCoreEvent, userProfile, inviteTimeout })`；
  4. 将实例交给 `useCallKitCore().attach(instance)`；
  5. `chatClient` 变化时 `instance.updateClient`；卸载时 `useCallKitCore().detach()` → `instance.dispose()` → `rtcService.destroy()`。
- 事件回调在 factory 创建时即为 `(event) => handleCoreEvent(event)`，不依赖 core 初始化时序。

### 4.2 RTC 服务（仅原子能力）
- `WebRtcService` 不 import store、不 import Vue、不判断通话生命周期。
- 默认 `mode:'live'`、`codec:'h264'`、`setClientRole('host')`。
- 显式编码基线：`width:1280, height:720, frameRate:20, bitrateMin:1500, bitrateMax:2500`，单聊/群聊共用同一常量。
- 移植 v4 的：toggle 串行队列、开启先置标志再建轨、死轨先 close 再重建、`leaveChannel` 幂等串行、媒体输入监控（generation 守卫，连续 3 次无输入才上报）、`subscribe*` 多订阅、`switchCamera/switchMicrophone` 走同一队列。
- 对外暴露：`initialize/setAppId/setAutoSubscribe/joinChannel/leaveChannel/publishTracks/unpublishTracks/create|toggle|switch/getLocalVideoStream/getLocalVideoTrack/getLocalAudioTrack/getClient/getRemote*Track/destroy` 及 4 组 `subscribe*`。
- `user-published` 自动订阅唯一所有者：单聊默认 `autoSubscribe=true`；adapter 不重复订阅。

### 4.3 RTC 适配器（实现 core 合同 + 代际守卫）
- `WebRtcAdapter implements RtcAdapter`，字段：`service`、`generation`、`joined`、`published` 集合、`onReport`、`resolveUserId`。
- `joinChannel`：校验 channel/token/uid/appId；`uid` 非数值或 ≤0 抛错；`generation++` 快照；`await service.joinChannel`；`startMediaInputMonitor()`；`reportRtcEvent({type:'rtcJoined'})`；成功后若 generation 已变抛 `CallKitRtcCancelledError`。
- `publishLocalTracks(types)`：幂等（已发布跳过）；按类型 `createAudioTrack/createVideoTrack` 后 `publishTracks`；generation 变化抛取消错误。
- `unpublishLocalTracks(types)`：仅处理指定类型，更新本地已发布集合。
- `leaveChannel()`：`generation++`；停止监控；`service.leaveChannel()`；清 joined/published；`reportRtcEvent({type:'rtcLeft'})`；重复调用安全，不抛取消错误。
- `setAudioEnabled/setVideoEnabled`：调 service toggle，**回读真实状态**，与目标不一致抛错（让 core 回滚）；generation 变化抛取消错误。
- `subscribeRemoteUser/unsubscribeRemoteUser`：用 `resolveUserId(uid)` 找 Agora 远端用户；远端未发布时记录并安全返回；失败保留原始错误。
- `switchCamera/switchMicrophone`：转调 service。
- RTC 事件 → `onReport`：`user-joined→userJoined`、`user-left→userLeft`、`user-published→userPublished`、`user-unpublished→userUnpublished`、`network-quality→networkQuality`、`volume-indicator→speaking`（音量 > 0）；尽可能附带 `userId`（通过解析函数），失败仅带 uid。

### 4.4 状态层（无 Pinia）
- `src/store/chatClient.ts`：`client`、`isConnected`、`setClient`（先解绑旧 handler 再绑定 `callkit-chat-client-status`）、`getChatClient/getClientDeviceId/getIsConnected`。
- `src/store/globalCall.ts`：`userInfoMap`（上限 500 LRU）、`isMinimized`、`setUserInfo/batchSetUserInfo/setMinimized/getUserInfo/getIsMinimized`。
- `src/store/singleCall.ts`：单聊投影 `status/callId/channel/type/callerUserId/calleeUserId/callerDevId/calleeDevId/audioEnabled/videoEnabled/startTime`，`callDuration`（秒）+ `formattedCallDuration`；actions：`syncFromCore(state)`、`setDuration(seconds)`、`reset()`、`setMediaEnabled(kind, enabled)`。
- 群聊 store 本阶段不创建。

### 4.5 组合式 API
- `useCallKitCore`（模块级单例）：
  - `attach(instance: CallKitV5Instance)`：绑定 core 事件（factory 已统一回调，无需再 `onEvent`）、读取一次快照、订阅 RtcService 媒体状态（audio/video/localStream/mediaInput）、注册 RTC user-left 兜底（单聊 IN_CALL 且离场为对端 → `core.hangup({reason:'normal'})`）、`_attached=true`。
  - `detach()`：解绑订阅、清空 state、恢复 IDLE、`_attached=false`。
  - `handleCoreEvent(event)`：先 `syncFromCore(core.getSingleCallState())`，再按类型：
    - `incomingCall`：缓存 `callerInfo` 到 globalCall；
    - `callAccepted`：缓存 `calleeInfo`；
    - `callEnded`：`singleCall.reset()`；`globalCall.isMinimized=false`；
    - `callDurationUpdated`：`singleCall.setDuration(Math.floor(duration/1000))`；
    - `localAudioChanged/localVideoChanged`：写 singleCall 投影；
    - `callError`：记录 `_error`；
    - 所有事件：先写入 `_lastEvent`（最多 100 条日志），再广播到 `callKitEventBus`（模块级 EventBus 单例）。
  - 不对 `shouldJoinRtc/shouldLeaveRtc/shouldPublishTracks` 做任何 RTC 调用（core 已驱动 adapter）。
  - 暴露谓词：`canAccept/canReject/canHangup/isWaitingCalleeAction/isInActiveCall/isInCall/isCalling/isIdle`。
  - 暴露 `init?` 不需要；Provider 调用 `attach` 即可。
- `useCallKit`：`call/groupCall/hangup/cancel/accept/reject/rejectBusy/setUserInfo/setUserInfoMap`。`accept` 回传本地资料 `calleeInfo`；`call` 携带 `callerInfo` 并 enrich 被叫资料。`groupCall` 本阶段可保留实现但 P2 才验证（core API 已存在，不新增状态）。
- `useRtcService`：读 singleCall 投影，`toggleAudio/toggleVideo` 一律代理 `core.toggleAudio/toggleVideo`；`switchCamera/switchMicrophone` 转 adapter/service；`getLocalStream` 实时查询。
- `useCallKitEvents`：模块级单例订阅 `callKitEventBus`，向组件提供 `on/off`，支持 `onCallEnded` 记录（本阶段仅事件转发，不写通话记录存储）。
- `useDraggable`：直接迁移 v4（纯 DOM，无 store 依赖）。

### 4.6 事件总线
- 新建 `src/events/CallKitEventBus.ts`：轻量 `on/off/emit/clear`，payload 使用 `{...event.payload, isLocal}`。
- `buildLegacyPayload(event)`：`isLocal` 由 `payload.isRemote` 反推；无 `isRemote` 时按事件类型白名单推断。

### 4.7 资料服务
- `src/services/UserProfileService.ts`：`registerUserInfoProvider / registerGroupInfoProvider / clearProfileProviders / resolveUserProfiles(userIds)`；先缓存 → Provider → 回写 globalCallStore；Provider 失败仅告警。
- 默认 Provider 由 Provider.vue 注册：优先 `props.getUserInfo`，否则用 IM SDK `getUserInfo`（SDK5 接口差异在适配器内做兼容，本阶段以 `props.getUserInfo` 为主，缺省时跳过）。

## 5. 文件清单（新建/修改）

新建：
```
src/utils/logger.ts
src/events/CallKitEventBus.ts
src/types.ts
src/config/assets.ts
src/platform/rtc/types.ts
src/platform/rtc/WebRtcService.ts
src/platform/rtc/WebRtcAdapter.ts
src/store/chatClient.ts
src/store/globalCall.ts
src/store/singleCall.ts
src/services/UserProfileService.ts
src/composables/useCallKitCore.ts
src/composables/useCallKit.ts
src/composables/useRtcService.ts
src/composables/useCallKitEvents.ts
src/composables/useDraggable.ts
src/components/EasemobChatCallKitProvider.vue
src/components/InvitationNotification.vue
src/components/EasemobChatMiniWindow.vue
src/components/singleCall/EasemobChatSingleCall.vue
src/components/singleCall/EasemobChatCallStream.vue
src/components/singleCall/EasemobChatCallWaiting.vue
src/components/singleCall/CallControls.vue
src/components/singleCall/CallInfoBar.vue
src/components/singleCall/styles/*.css（5 个，从 v4 原样复制）
```

修改：
```
src/platform/factory.ts        // 新增 rtcService? resolveUserIdByRtcUid? 传递；updateClient 同步
src/index.ts                   // 导出组件、composables、store、类型、VERSION
package.json                   // dependencies 增加 agora-rtc-sdk-ng（peer 已存在，devDependencies 增加以便 typecheck）
```

不修改：`packages/callkit-core-v5/**`、`packages/callkit-vue3/**`。

## 6. 关键签名（决定级）

```ts
// platform/rtc/types.ts
export interface MediaInputStatus { hasCamera: boolean|null; hasMicrophone: boolean|null; audioInputActive: boolean|null; videoInputActive: boolean|null }
export interface WebRtcServiceConfig {
  appId: string
  client?: IAgoraRTCClient
  encoderConfig?: { width:number; height:number; frameRate:number; bitrateMin:number; bitrateMax:number }
  onUserJoined?: (user: IAgoraRTCRemoteUser) => void
  onUserLeft?: (user: IAgoraRTCRemoteUser, reason: string) => void
  onUserPublished?: (user: IAgoraRTCRemoteUser, mediaType: 'audio'|'video') => void
  onUserUnpublished?: (user: IAgoraRTCRemoteUser, mediaType: 'audio'|'video') => void
  onNetworkQualityChange?: (q: any) => void
  onVolumeIndicator?: (volumes: any[]) => void
}

// platform/rtc/WebRtcAdapter.ts
export interface WebRtcAdapterOptions {
  service: WebRtcService
  onReport: (report: RtcReport) => void
  resolveUserId?: (uid: number|string) => Promise<string|undefined> | string | undefined
  logger?: Logger
}
export class WebRtcAdapter implements RtcAdapter { /* 见 4.3 */ }
export class CallKitRtcCancelledError extends Error { name = 'CallKitRtcCancelledError' }

// composables/useCallKitCore.ts
export function useCallKitCore(): {
  callState: DeepReadonly<...>
  localStream, mediaInputStatus, peerUserId, lastEvent, error, isInitialized
  attach(instance: CallKitV5Instance): void
  detach(): Promise<void>
  inviteCall, answerCall, hangup, inviteGroupCall, inviteMoreParticipants
  toggleAudio, toggleVideo, reportRtcEvent, setUserInfo, setUsersInfo
  canAccept/canReject/canHangup/isWaitingCalleeAction/isInActiveCall/isInCall/isCalling/isIdle
  onCallEvent(handler): () => void
}
```

## 7. 事件 → 状态映射

| core 事件 | 处理 |
|---|---|
| `incomingCall` | 缓存 `callerInfo`；`eventBus.emit('incomingCall')` |
| `singleCallInvited`（isCaller） | 显示等待窗口 |
| `singleCallAccepted/Connected/Started` | 显示通话窗口 |
| `callDurationUpdated` | `singleCall.callDuration = floor(ms/1000)` |
| `callEnded` | 结束窗口、`singleCall.reset()`、`isMinimized=false` |
| `singleCallRefused/Busy/Canceled/Timeout` | 关闭窗口并提示 |
| `localAudioChanged/localVideoChanged` | 更新开关投影 |
| `callError` | 记录并广播，不吞错 |
| `shouldJoinRtc/shouldLeaveRtc/shouldPublishTracks` | 仅日志，不执行 RTC |

## 8. 验收与验证

自动：
1. `pnpm --filter @easemob-community/callkit-vue3-v5 typecheck` 零报错。
2. `pnpm --filter @easemob-community/callkit-vue3-v5 test` 全绿（P0 30 个 + 新增 adapter 幂等/代际单测）。
3. `pnpm --filter @easemob-community/callkit-vue3-v5 build` 成功。
4. `pnpm --filter @easemob-community/callkit-core-v5 test` 91/91 不回归。

手动（`test` 或 playground，双账号）：
5. 语音双向通话：主叫/被叫均能听到对方。
6. 视频双向通话：本地小窗、远端全屏可见；关闭摄像头显示占位；重新开启恢复。
7. 静音/取消静音双向生效；快速连点 5 次不产生重复轨道或泄漏。
8. 拒接、忙线、主叫取消、30s 超时：双方窗口正确关闭，无残留摄像头/麦克风占用。
9. 通话中最小化 → 小窗 → 展开，音视频继续。
10. 快速挂断后立即重呼：新通话正常，旧 join/publish 不污染新通话（代际取消生效）。

## 9. 风险与回滚

- 风险：SDK5 用户资料接口与 v4 不同 → 默认 Provider 缺失时仅用 `props.getUserInfo`，不影响通话。
- 风险：Agora `setEnabled(false)` 对视频轨终结底层 track → 严格沿用"先置标志再建轨"路径。
- 回滚：P1 全部为新增文件 + factory/index 增量修改；`git checkout` 仅需回退 factory/index/package.json。

## 10. 需要用户确认

- [ ] 同意上述文件清单与架构决策后，进入执行（TodoWrite 跟踪，逐项实现并验证）。
- [ ] 是否允许将 `agora-rtc-sdk-ng` 加入 devDependencies（用于本包 typecheck；peerDependency 已声明）。
