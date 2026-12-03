# CallKit V5 Vue3 — P3 完整体验规格

> 阶段：P3（资料兜底、计时、铃声、设备切换、媒体输入监控、autoplay 恢复、错误提示）
> 前置：P1 单聊 + P2 群聊已完成并静态验证（typecheck 0、v5 单测 49/49、build 成功、core 149/149）
> 约束：不修改 `packages/callkit-core-v5`、`packages/callkit-vue3`、`test/`；不 commit/push；不新增第二套 Agora Client/信令；UI 不直调 join/leave/publish；媒体开关仍只走 `core.toggleAudio()/toggleVideo()`；track/MediaStream 不进响应式 store。

---

## 1. 目标与验收

### 目标

1. **资料兜底**：资料优先级固定为 业务显式设置 > invite `callerInfo` > answer `calleeInfo` > Provider 拉取 > userId 占位；群资料（群名/群头像）进入缓存并落到群会话标题与邀请弹窗。
2. **计时**：`callDurationUpdated` 仍是唯一来源；单聊/群聊结束后时长无条件清零。
3. **铃声**：`enableRingtone` 真正生效；来电响铃、去电回铃、接听/结束停止；页面切后台或组件卸载立即停止。
4. **设备切换**：暴露 Web 真实支持的设备枚举（摄像头/麦克风），供业务查询后调用既有 `switchCamera/switchMicrophone`。
5. **媒体输入监控**：单聊（已有）+ 群聊 Shell 都展示“无设备 / 无输入”提示。
6. **autoplay 恢复**：远端音频播放失败时给出可见提示，并提供用户手势后的恢复入口。
7. **错误与网络**：`callError` 在单聊/群聊界面可见且可关闭；`navigator.onLine` 变化有可见诊断提示。

### 验收场景（手动，双/三账号）

- [ ] 业务 `setUserInfo` 设置昵称后，对端 invite/answer 携带的资料不覆盖它；Provider 晚到的资料只补空字段
- [ ] 群聊窗口标题与邀请弹窗显示 Provider 返回的群名（无则 groupId）
- [ ] 来电响铃、去电回铃；接听/拒接/取消/超时后铃声停止；切到后台铃声停止
- [ ] 纯音频单聊能听到远端声音；浏览器拦截自动播放时出现“点击恢复声音”，点击后可听到
- [ ] 群聊中远端音频可播放（或出现同样的 autoplay 提示）
- [ ] 业务可枚举摄像头/麦克风并调用 `switchCamera/switchMicrophone` 成功
- [ ] 拔掉/禁用麦克风或摄像头 → 单聊与群聊均显示对应提示
- [ ] 断网/恢复 → 界面出现/消失“网络已断开”提示
- [ ] 触发 `callError`（如无可用 RTC token）→ 界面提示错误文本，可关闭
- [ ] 单聊/群聊挂断后，大窗、小窗时长均归零

---

## 2. 架构决策

| 关注点 | 决策 | 理由 |
|---|---|---|
| 资料优先级 | `globalCallStore` 按“字段”记录来源等级（explicit=3 / signal=2 / provider=1），高等级才覆盖低等级 | 避免 invite/answer 覆盖业务显式资料，同时允许补空字段 |
| 群资料缓存 | `globalCallStore.groupInfoMap` + `getGroupInfo/setGroupInfo/batchSetGroupInfo` | 与用户资料同一套优先级模型，避免群名只存在临时返回值里 |
| 群名落 UI | `groupCallStore.applyGroupName()`，`syncFromCore` 时用缓存值兜底 | core 仍是会话事实源，群名只做展示补全 |
| 铃声 | 新增 `services/RingtoneService.ts`（WebAudio 合成音，可注入 AudioContext 便于单测），Provider 订阅 core 事件驱动 | 包内无音频资源；合成音零资源依赖，且可测试 |
| autoplay | `WebRtcService` 统一持有远端音频 `<audio>` 元素与 blocked 状态，`useCallKitCore` 投影为 `autoplayBlocked` | 播放属于 RTC 层，状态属于 core 桥；UI 只展示与触发恢复 |
| 设备枚举 | `WebRtcService.getDevices()` 封装 `AgoraRTC.getCameras/getMicrophones` | 只暴露 Web 真实能力，不伪造听筒/扬声器 |
| 媒体监控 | 复用现有 `mediaInputStatus`，群聊 Shell 增加同一套 computed 提示 | 不新增第二套监控 |
| 网络诊断 | `useCallKitCore` 监听 `online/offline` 暴露 `networkOnline` | 与通话状态解耦，只做可诊断提示 |
| 错误展示 | `useCallKitCore.clearError()` + 单聊/群聊顶部提示条 | 错误只保留一处事实源 |

---

## 3. 文件级实施清单

### 3.1 `src/platform/rtc/types.ts`（修改）

新增并导出：

```ts
export interface MediaDeviceOption {
  deviceId: string
  label: string
  kind: 'audioinput' | 'videoinput'
}

export interface AutoplayStatus {
  blocked: boolean
  error?: string
}

export const DEFAULT_AUTOPLAY_STATUS: AutoplayStatus = { blocked: false }
```

### 3.2 `src/platform/rtc/WebRtcService.ts`（修改）

1. **远端音频**（新增私有状态，非响应式）：
   - `remoteAudioElements: Map<string, { element: HTMLAudioElement; track: IRemoteAudioTrack }>`
   - `autoplayStatus: AutoplayStatus` + `autoplayListeners: Set<(s: AutoplayStatus) => void>`
2. 新增公开方法：
   - `async playRemoteAudio(uid: string | number): Promise<void>`
     - 无 `document` → 直接返回（SSR 守卫）
     - `getRemoteAudioTrack(uid)` 为空 → `logger.warn` 并返回
     - 已存在同 uid 元素则复用；否则 `document.createElement('audio')`，`autoplay=true`，`style.display='none'`，`document.body.appendChild`
     - `track.play(element)`，再 `element.play().catch(...)`
     - `catch` 中识别 `NotAllowedError` / `play() failed` → `setAutoplayStatus({ blocked: true, error })`；其他错误只记日志
   - `stopRemoteAudio(uid: string | number): void`：停止 track 播放、移除元素、删除缓存
   - `stopAllRemoteAudio(): void`
   - `async resumeRemoteAudio(): Promise<void>`：遍历 `client.remoteUsers`，对存在 `audioTrack` 的用户重新 `playRemoteAudio`；全部成功后 `setAutoplayStatus({ blocked: false })`；仍失败则保持 blocked
   - `subscribeAutoplayStatus(cb): () => void`（订阅时立即回调当前值）
   - `getAutoplayStatus(): AutoplayStatus`
   - `async getDevices(): Promise<{ cameras: MediaDeviceOption[]; microphones: MediaDeviceOption[] }>`
     - 内部调用 `AgoraRTC.getCameras()/getMicrophones()`，映射 `deviceId/label`；任一失败返回空数组并记日志
3. 事件清理接入：
   - `user-unpublished` 且 `mediaType==='audio'` → `stopRemoteAudio(uid)`
   - `user-left` → `stopRemoteAudio(uid)`
   - `leaveChannel` 与 `destroy` → `stopAllRemoteAudio()` 并复位 autoplay 状态
4. 不改 `autoSubscribe` 默认值，不覆盖 adapter handlers。

### 3.3 `src/services/RingtoneService.ts`（新增）

模块级单例 + 可注入工厂，便于单测：

```ts
export type RingtoneKind = 'incoming' | 'outgoing'
export interface RingtoneServiceOptions {
  audioContextFactory?: () => AudioContext | null
  volume?: number
}
export class RingtoneService {
  constructor(options?: RingtoneServiceOptions)
  setEnabled(enabled: boolean): void   // false 时立即 stop
  isEnabled(): boolean
  isPlaying(): boolean
  getKind(): RingtoneKind | null
  getLastError(): string | null
  play(kind: RingtoneKind): void       // 幂等：同 kind 正在播放则忽略
  stop(): void
  async resume(): Promise<boolean>     // 用户手势后恢复 suspended context
}
export function getRingtoneService(): RingtoneService
export function resetRingtoneService(): void
```

实现要点：

- 默认 `audioContextFactory`：`globalThis.AudioContext || (globalThis as any).webkitAudioContext`，不存在返回 null。
- 无可用 AudioContext：设置 `lastError='AudioContext 不可用'`，不进入播放态，只告警一次。
- 图案：incoming 每 2s 两次短音（约 0.35s，频率 480Hz/620Hz）；outgoing 每 4s 一次长音（约 0.8s，440Hz）。用 `setInterval` 触发，每次新建 `OscillatorNode + GainNode`，结束自动断开。
- `stop()`：清 interval、停止并断开所有活动 oscillator、`kind=null`。
- `resume()`：context 存在且 `state==='suspended'` 时 `await ctx.resume()`，返回是否 running。

### 3.4 `src/store/globalCall.ts`（修改）

1. 新增类型与状态：

```ts
export type ProfileSource = 'explicit' | 'signal' | 'provider'
export interface GroupInfo { groupName?: string; groupAvatar?: string }

interface GlobalCallState {
  userInfoMap: Map<string, UserInfo>
  userFieldSource: Map<string, { nickname?: ProfileSource; avatarURL?: ProfileSource }>
  groupInfoMap: Map<string, GroupInfo>
  groupFieldSource: Map<string, { groupName?: ProfileSource; groupAvatar?: ProfileSource }>
  isMinimized: boolean
}
```

2. `setUserInfo(userId, info, source: ProfileSource = 'explicit')`：
   - 按字段比较等级（explicit 3 > signal 2 > provider 1），仅当新等级 ≥ 现有等级才写入；写入后更新字段来源。
   - 保留既有 LRU 上限（500）与尾插逻辑。
3. `batchSetUserInfo(map, source: ProfileSource = 'provider')`。
4. 新增群资料：
   - `getGroupInfo(groupId): GroupInfo`
   - `setGroupInfo(groupId, info, source: ProfileSource = 'explicit')`（同样的字段等级逻辑）
   - `batchSetGroupInfo(map, source: ProfileSource = 'provider')`
5. `reset()` 清空两张 Map 与来源表，保留 `isMinimized=false`。

### 3.5 `src/services/UserProfileService.ts`（修改）

1. `resolveUserProfiles` → `globalCallStore.batchSetUserInfo(map, 'provider')`。
2. `resolveGroupProfiles` 返回类型改为 `Promise<Record<string, GroupInfo>>`，并写入 `globalCallStore.batchSetGroupInfo(result, 'provider')`。
3. 保留失败只记日志、不阻塞通话的语义。

### 3.6 `src/composables/useCallKitCore.ts`（修改）

1. 资料写入改为带来源：
   - `incomingCall` 的 `callerInfo` → `setUserInfo(callerUserId, callerInfo, 'signal')`
   - `callAccepted|singleCallAccepted` 的 `calleeInfo` → `setUserInfo(calleeUserId, calleeInfo, 'signal')`
2. 群资料落 UI：
   - 新增 `applyGroupProfileFromCache()`：读 `globalCallStore.getGroupInfo(session.groupId)`，有 `groupName` 时 `groupCallStore.applyGroupName(...)`、有 `groupAvatar` 时 `groupCallStore.setGroupAvatar(...)`。
   - `syncGroupFromCore()` 末尾调用它；若缓存为空且该 groupId 未请求过（模块级 `Set<string>`），触发 `resolveGroupProfiles([groupId])` 后再次应用。
   - `groupCallInit` 分支的 `resolveGroupProfiles` 复用同一套逻辑（改为 `ensureGroupProfile(groupId)`）。
3. 新增状态与 API：
   - `autoplayBlocked: Ref<boolean>`：订阅 `service.subscribeAutoplayStatus`，写入 `mediaUnsubscribers`。
   - `resumeAutoplay(): Promise<void>` → `rtcService?.resumeRemoteAudio()`。
   - `networkOnline: Ref<boolean>`：初始 `typeof navigator === 'undefined' ? true : navigator.onLine`；`attachInstance` 绑定 `window online/offline`，`detachInstance` 解绑。
   - `clearError(): void` → `error.value = null`。
   - `incomingCall` / `singleCallInvited` / `groupCallInit` 时清空 `error`。
4. `detachInstance` 复位 `autoplayBlocked=false`、解绑网络监听、清空群资料请求集合。
5. `UseCallKitCoreReturn` 增加上述字段与方法。

### 3.7 `src/composables/useRtcService.ts`（修改）

新增代理：

- `getDevices()` → `rtcService.getDevices()`（无 service 返回空数组）
- `playRemoteAudio(uid)` / `resumeRemoteAudio()` / `getAutoplayStatus()` / `subscribeAutoplayStatus(cb)`
- 保留既有 toggle 走 core 的约束。

### 3.8 `src/store/groupCall.ts`（修改）

新增：`applyGroupName(groupName: string)`、`setGroupAvatar(url?: string)`（仅更新 `session` 展示字段，不改会话身份）。

### 3.9 `src/components/EasemobChatCallKitProvider.vue`（修改）

1. 初始化完成后（`callKitCore.attach` 之后）：
   - `getRingtoneService().setEnabled(effectiveInitConfig.value.enableRingtone !== false)`
   - 订阅 `callKitCore.onCallEvent`：
     - `incomingCall` → `play('incoming')`
     - `singleCallInvited` 且 `payload.isCaller === true` → `play('outgoing')`
     - `groupCallInit` 且 `payload.callerUserId === 本地 userId`（无本地 userId 时按主叫处理）→ `play('outgoing')`
     - `callAccepted|singleCallAccepted|singleCallStarted|singleCallConnected|groupCallStarted|groupCallAccepted|groupCallConnected|callEnded|singleCallEnded|singleCallCanceled|singleCallRefused|singleCallTimeout|singleCallBusy|groupCallEnded|groupCallCanceled|groupCallRefused|groupCallTimeout|groupCallBusy|callCanceled|callRefused|callTimeout|callBusy|callError` → `stop()`
2. `watch` `initConfig.enableRingtone` 实时 `setEnabled`；关闭时 `stop()`。
3. `document.visibilitychange`（`hidden`）与 `pagehide` → `stop()`；卸载时解绑并 `stop()`。
4. 不改变 Provider 既有 props/事件。

### 3.10 `src/components/singleCall/EasemobChatCallStream.vue`（修改）

1. 新增提示区（与既有 `media-input-warning` 并列）：
   - `networkOnline === false` → “网络已断开，通话可能中断”
   - `error` 存在 → `error.error || error.type`，附“关闭”按钮调用 `clearError()`
   - `autoplayBlocked` → “浏览器已阻止远端音频播放”，按钮调用 `resumeAutoplay()`
2. 纯音频播放：
   - `onMounted` 中若 `isInCall` 且 `props.type === 'audio'` → 对 `client.remoteUsers` 逐个 `playRemoteAudio(uid)`
   - 既有 `userPublishedHandler` 增加 `mediaType === 'audio'` 分支（仅 audio 通话）→ `playRemoteAudio(user.uid)`
   - 进入通话的 watch 分支同样调用
3. `visibilitychange` 变可见时调用 `resumeAutoplay()`（浏览器恢复上下文的时机）。
4. 视频通话继续由远端视频容器播放音频，不重复 `playRemoteAudio`。

### 3.11 `src/modules/groupCall/GroupRtcBridge.ts`（修改）

- `userPublished` 且 `mediaType==='audio'` → 解析 userId 后 `service.playRemoteAudio(uid)`，并 `setRemoteMedia(userId,{isMuted:false})`
- `userUnpublished` 且 `mediaType==='audio'` → `service.stopRemoteAudio(uid)`，并 `setRemoteMedia(userId,{isMuted:true})`
- `userLeft` → `service.stopRemoteAudio(uid)`
- 仍不调用 `core.reportRtcEvent`。

### 3.12 `src/modules/groupCall/components/GroupCallShell.vue`（修改）+ `GroupCallShell.css`

1. 读取 `mediaInputStatus`、`autoplayBlocked`、`networkOnline`、`error`、`clearError`、`resumeAutoplay`。
2. 头部下方新增提示条（`.group-call-notices`）：
   - 媒体输入：`hasMicrophone===false` / `hasCamera===false`（仅视频）/ `audioInputActive===false` / `videoInputActive===false`（仅视频）
   - 网络断开、autoplay 被阻止（带“恢复声音”按钮）、`callError`（带“关闭”按钮）
3. CSS：提示条采用浅色/深色兼容样式，不遮挡网格；按钮可点。

### 3.13 `src/components/InvitationNotification.vue`（修改，轻量）

- 群聊分支的 `displayName` 增加 `globalCallStore.getGroupInfo(groupId)?.groupName` 兜底（`groupCallStore.session?.groupName` 之后、`groupId` 之前）。
- 头像兜底读取 `groupAvatar`（有则 `<img>`，无则首字母）。

### 3.14 `src/index.ts` + `src/types.ts`（修改）

- `index.ts` 导出：`RingtoneService`、`getRingtoneService`、`AutoplayStatus`、`MediaDeviceOption`、`GroupInfo`、`ProfileSource`。
- `types.ts`：`enableRingtone` 注释改为“是否启用提示音（WebAudio 合成音），默认 true”，不改字段名。

---

## 4. 明确不做

- 不修改 `packages/callkit-core-v5`、`packages/callkit-vue3`、`test/`。
- 不新增音频静态资源文件，不使用外部 CDN 铃声。
- 不实现移动端听筒/扬声器切换。
- 不新增每秒轮询或第二套计时器。
- 不把 `HTMLAudioElement`/track 放进响应式 store。
- 不 commit / push；不发包。

---

## 5. 验证命令

```bash
cd packages/callkit-v5-vue3 && ../../node_modules/.bin/vue-tsc --noEmit --skipLibCheck
cd packages/callkit-v5-vue3 && ./node_modules/.bin/vitest run
cd packages/callkit-v5-vue3 && ./node_modules/.bin/vite build
cd packages/callkit-core-v5 && ./node_modules/.bin/vitest run   # 不得低于 149/149
```

新增单测：

- `src/services/RingtoneService.test.ts`：enabled 门控、incoming/outgoing 切换、stop、无 AudioContext 时 lastError、resume。
- `src/store/globalCall.test.ts`：字段级优先级（explicit > signal > provider）、补空字段、群资料、reset。
- `src/store/singleCall.test.ts`：`setDuration` 与 `syncFromCore(null)` 归零。
- `src/store/groupCall.test.ts`（扩展）：`applyGroupName` 不影响会话身份。

预期：typecheck 0；v5 单测 49 + 新增 ≥ 12 全绿；build 成功；core 149/149。

---

## 6. 风险与处置

| 风险 | 处置 |
|---|---|
| 浏览器 autoplay 策略导致音频仍无法播放 | 只在用户手势（接听/点击恢复）后 `resumeRemoteAudio`；UI 持续展示可操作提示 |
| 铃声合成音在某些浏览器被拒绝 | `RingtoneService` 记录 `lastError`，不抛出、不影响通话；`enableRingtone=false` 完全跳过 |
| 字段级资料优先级被重复写入打乱 | 所有写入必须走 `setUserInfo/batchSetUserInfo` 并显式传 source，禁止直接改 Map |
| 群名缓存与 core `groupName` 冲突 | 业务显式设置最高；Provider 只补空；core 自带 groupName 时优先 core |
| 群聊音频重复播放 | 群聊只由 `GroupRtcBridge` 调 `playRemoteAudio`；单聊视频通话不调用 |
| 网络监听泄漏 | `attachInstance` 绑定、`detachInstance` 解绑，且只绑定一次 |

---

## 7. 交付物

- P3 代码变更（上述文件）
- `.trae/specs/callkit-v5-vue3-p3/spec.md` 与 `tasks.md`
- typecheck / vitest / build / core 回归输出记录
- 用户手动验收结果
