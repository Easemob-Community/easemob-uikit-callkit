# CallKit V5 Vue3 — P2 群聊规格

> 阶段：P2（群聊投影、RTC 上报、邀请通知、网格与成员管理）
> 前置：P1 单聊已完成并验证通过
> 约束：不改 `packages/callkit-core-v5` 源码与信令协议；不复制 v4 状态机/信令；UI 不直调 RTC join/leave/publish；单聊媒体开关仍只走 `core.toggleAudio()/toggleVideo()`

---

## 1. 目标与验收

### 目标

1. core `GroupCallSession` 成为群聊唯一事实源，Vue 层只做投影。
2. 远端音视频/静音/摄像头/说话状态通过 RTC 事件进入群聊 store，不使用固定默认值。
3. 群聊 UI 自动随 `groupCallInit` / `groupCallEnded` 显隐，支持网格、主画面、缩略图与视频占位。
4. 支持追加成员、成员主动离开、最后一人离开后 core 自动结束的可视化。
5. 三个账号可完成入群、取消、拒绝/超时、追加、离开、静音、视频占位全流程。

### 验收场景（手动，三账号）

- [ ] 主叫发起群视频 → 三个账号依次接听，网格显示 3 人，远端画面可见
- [ ] 主叫在邀请阶段取消 → 被叫弹窗关闭，无残留会话
- [ ] 部分成员拒绝 / 超时 → 其余成员正常通话，拒绝者从列表移除
- [ ] 通话中追加成员 → 新成员收到邀请，接听后进入网格
- [ ] 成员主动挂断 → 2 秒后从网格移除，其余人继续
- [ ] 本地静音/关摄像头 → 本端图标与占位即时变化，远端同步显示
- [ ] 远端关摄像头 → 本端显示头像占位；远端开摄像头 → 画面恢复
- [ ] 最后一名远端离开 → 本地自动结束，Shell 隐藏
- [ ] 群聊最小化后 MiniWindow 显示“群组通话中 + 时长”

---

## 2. 架构决策

| 关注点 | 决策 | 理由 |
|---|---|---|
| 群会话事实源 | `core.getGroupCallSession()/getGroupCallParticipants()` | 不复制 v4 生命周期推断 |
| store 内容 | 仅可序列化投影（id/state/昵称/头像/静音/摄像头/说话） | 遵守“track 不进 store” |
| 远端轨道 | 非响应式 `GroupRtcBridge` 持有 `Map<userId, track>` | 避免 Agora 对象被 Vue 代理 |
| RTC 事件入口 | `WebRtcService.subscribeRemoteEvents()` 附加订阅 | adapter 独占 `setEventHandlers`，不可覆盖 |
| 核心 RTC 上报 | 仍由 `WebRtcAdapter → core.reportRtcEvent` 单一路径 | 防止重复上报 |
| 群聊本地媒体开关 | 统一走 `core.toggleAudio()/toggleVideo()` → `LOCAL_*_CHANGED` → adapter | 避免 UI 与 core 双写 RTC |
| 延迟移除 | 群 store 持有可取消 timer，执行前校验 sessionId/state | 防误杀重进成员 |
| 成员列表 | 优先使用外部 `members` prop；内部拉取为 best-effort 守卫 | SDK5 群成员 API 尚未在 adapter 中封装 |

---

## 3. 文件级实施清单

### 3.1 `src/platform/rtc/types.ts`（修改）

新增：

```ts
export type RemoteUserEvent =
  | { type: 'userJoined'; uid: number | string }
  | { type: 'userLeft'; uid: number | string; reason?: string }
  | { type: 'userPublished'; uid: number | string; mediaType: 'audio' | 'video' }
  | { type: 'userUnpublished'; uid: number | string; mediaType: 'audio' | 'video' }
  | { type: 'volumeIndicator'; volumes: Array<{ uid: number | string; level: number }> }
```

### 3.2 `src/platform/rtc/WebRtcService.ts`（修改）

1. 新增字段 `private remoteEventListeners = new Set<(event: RemoteUserEvent) => void>()`。
2. 新增 API：
   - `subscribeRemoteEvents(cb: (event: RemoteUserEvent) => void): () => void`
   - `private notifyRemoteEvent(event: RemoteUserEvent): void`（逐个 try/catch，异常只记日志）
3. 在 `bindClientEvents()` 内，在原有 `handlers.*` 调用之后追加通知：
   - `user-joined` → `{ type:'userJoined', uid }`
   - `user-left` → `{ type:'userLeft', uid, reason }`
   - `user-published`：**await 订阅尝试完成之后**通知 `{ type:'userPublished', uid, mediaType }`（保证 `getRemoteVideoTrack` 已可取）
   - `user-unpublished` → `{ type:'userUnpublished', uid, mediaType }`
   - `volume-indicator` → `{ type:'volumeIndicator', volumes }`
4. 不改 `autoSubscribe` 默认值（保持 `true`），不覆盖 `handlers`。

### 3.3 `src/store/groupCall.ts`（新增）

模块级 `reactive` 单例 + `useGroupCallStore()`，不依赖 Pinia。

```ts
export interface GroupParticipantView {
  userId: string
  nickname: string
  avatarUrl?: string
  state: 'invited' | 'accepted' | 'joinedRtc' | 'left'
  isLocal: boolean
  isMuted: boolean
  isCameraOn: boolean
  isSpeaking: boolean
  uid?: number | string
  joinedAt?: number
}

export interface GroupSessionView {
  sessionId: string
  callId: string
  groupId: string
  groupName: string
  callType: 'audio' | 'video'
  status: 'inviting' | 'inCall' | 'ended'
  callerUserId: string
  startTime: number
  duration: number
}
```

State：`session`、`participants: Map<string, GroupParticipantView>`、`mediaRevision: number`、`pendingRemoveTimers: Map<string, timer>`（非响应式，模块级）。

Actions（全部为方法，不暴露裸 Map 写入口）：

| 方法 | 行为 |
|---|---|
| `syncFromCore(session, participants)` | 空会话→`reset()`；否则写 session 与 participants；**保留已存在成员的 uid / 本地 isMuted / isCameraOn / 远端媒体标志**，仅新增成员采用 core 初值；会话变化时 clear pending timers |
| `reset()` | 清空 session/participants/timers，`mediaRevision++` |
| `applyProfile(userId, {nickname, avatarUrl})` | 仅更新资料字段 |
| `setLocalMedia(kind, enabled)` | 更新本地成员 `isMuted/isCameraOn` |
| `setRemoteUid(userId, uid)` | 写入 uid |
| `setRemoteMedia(userId, patch)` | 更新 `isMuted/isCameraOn/isSpeaking` |
| `markLeft(userId)` | 状态置 `left` |
| `scheduleRemove(userId, delayMs = 2000)` | 覆盖同 userId timer；回调校验 `session.sessionId` 未变且 state 仍为 `left` 才删除 |
| `setDuration(seconds)` | 群聊时长 |
| `touchMedia()` | `mediaRevision++` |

Getters：`participantList`（本地优先，其余按 joinedAt/startTime 排序）、`localParticipant`、`activeParticipants`、`isActive`、`formattedDuration`、`mediaRevision`。

### 3.4 `src/modules/groupCall/GroupRtcBridge.ts`（新增）

模块级单例：

```ts
export function startGroupRtcBridge(service: WebRtcService): void
export function stopGroupRtcBridge(): void
export function getGroupRtcBridge(): GroupRtcBridge | null
export function getRemoteVideoTrack(userId: string): IRemoteVideoTrack | null
export function getLocalVideoTrack(): ICameraVideoTrack | null
```

职责：

- `start`：幂等；`service.subscribeRemoteEvents(handleRemoteEvent)`；记录 `service`。
- `stop`：退订、清空 uid 缓存与 track map，不调用 leave。
- `handleRemoteEvent`：
  - `userJoined`：解析 uid→userId（先查缓存，再 `chatClient.getUserIdByRTCUIds` 兜底，带 in-flight 去重）；`store.setRemoteUid`；`store.touchMedia()`；异步 `resolveUserProfiles([userId])` 后 `store.applyProfile`。
  - `userLeft`：解析 userId；`store.markLeft` + `store.scheduleRemove(userId, 2000)`；清除 track。
  - `userPublished('video')`：`store.setRemoteMedia(userId,{isCameraOn:true})`；`trackMap.set(userId, service.getRemoteVideoTrack(uid))`；`touchMedia`。
  - `userUnpublished('video')`：`setRemoteMedia({isCameraOn:false})`；删 track；`touchMedia`。
  - `userPublished('audio')`：`setRemoteMedia({isMuted:false})`。
  - `userUnpublished('audio')`：`setRemoteMedia({isMuted:true})`。
  - `volumeIndicator`：按 uid→userId 批量更新 `isSpeaking`（level > 0）。
- 明确**不调用** `core.reportRtcEvent`（adapter 已上报），避免重复状态流转。
- 防御：会话已结束或 userId 不在 store 时，`userJoined` 可补建成员（资料来自 globalCallStore/Provider），否则忽略。

### 3.5 `src/composables/useCallKitCore.ts`（修改）

1. `syncFromCore()` 增加群聊投影：
   - `const session = core.getGroupCallSession()`
   - `session` 存在且 `groupId/callId` 有效 → `groupStore.syncFromCore(session, core.getGroupCallParticipants())`；否则 `groupStore.reset()`。
2. `handleCoreEvent` 新增：
   - `groupCallInit`：`resolveGroupProfiles([payload.groupId])`；`startGroupRtcBridge(rtcService)`（若 rtcService 存在）。
   - `participantJoined`：`resolveUserProfiles([payload.userId])` 后 `groupStore.applyProfile`（资料来自 globalCallStore）。
   - `participantLeft`：`groupStore.markLeft` + `groupStore.scheduleRemove(userId, 2000)`。
   - `groupCallInvited|Started|Accepted|Connected`：仅确保 bridge 已启动。
   - `groupCallEnded|Canceled|Timeout|Refused|Busy` 及 `callEnded/singleCallEnded`（当群会话存在时）：`stopGroupRtcBridge()`、`groupStore.reset()`、`globalCallStore.setMinimized(false)`、`localStream.value = null`。
   - `localAudioChanged/localVideoChanged`：`isGroupActive()` 时写 `groupStore.setLocalMedia(...)`，否则维持单聊 store 行为。
   - `callDurationUpdated`：同时 `groupStore.setDuration(floor(ms/1000))`。
3. `detachInstance()`：`stopGroupRtcBridge()` + `groupStore.reset()`。
4. 导出返回值增加 `groupSession`、`groupParticipants`（只读投影）。

### 3.6 `src/composables/useParticipants.ts`（新增）

```ts
export function useParticipants() {
  return {
    session, participants, localParticipant, activeParticipants,
    isActive, mediaRevision, durationText,
    getParticipantVideoTrack(userId): IRemoteVideoTrack | ICameraVideoTrack | null,
    hasVideo(userId): boolean,
  }
}
```

- 本地：`service.getLocalVideoTrack()`；远端：`getRemoteVideoTrack(userId)`。
- `participants` 依赖 `mediaRevision`，轨道变化后强制重算。

### 3.7 `src/composables/useCallKit.ts`（修改）

1. `groupCall` 传 `ext: { groupName: params.groupName }`，邀请后 `resolveGroupProfiles([groupId])`。
2. 新增 `toggleAudio()` / `toggleVideo()`（调用 `coreKit.toggleAudio/toggleVideo`），同步扩展 `UseCallKitReturn`。
3. `hangup` 对群聊沿用现有 `core.hangup`（core 已按类型选择 groupChat 发送）。

### 3.8 `src/modules/groupCall/components/**`（新增）

| 文件 | 说明 |
|---|---|
| `CallKitIcon.vue` | 内联 SVG 注册表渲染，props：`name/width/height/color` |
| `iconRegistry.ts` | 内联 SVG 字符串：`mic-on`、`mic-slash`、`video-camera`、`video-camera-xmark`、`phone-hang`、`person-add-fill`、`chevron-4-cluster`、`chevron-4-all-around`、`speaker-wave-2` |
| `ParticipantTile.vue` | props：`participant`、`videoTrack`；本地镜像；无视频/摄像头关闭显示头像占位；`invited` 显示“邀请中...”，`joinedRtc` 无画面显示“已接通，等待画面...” |
| `VideoGrid.vue` | props：`participants`、`selectedId`、`getVideoTrack`；1/2/4/6/9/动态网格 |
| `MainVideoLayout.vue` | props：`participants`、`selectedId`、`getVideoTrack`；主画面 + 可滚动缩略图 |
| `GroupCallShell.vue` | 读取 store；拖拽（`useDraggable`）；标题/群名/时长；静音、摄像头、挂断、添加成员、清屏；渲染 VideoGrid |
| `EasemobChatGroupMemberList.vue` | props：`groupId/members?/existingUserIds/invitingUserIds?`；外部 members 优先；内部拉取用 `(client as any).getGroupMembers?.(...)` 守卫，失败仅日志 |
| `EasemobChatGroupCall.vue` | 自动显隐：`groupStore.isActive && !globalCallStore.isMinimized` 时挂载 Shell；同时 `export { default as EasemobChatMultiCall }` 别名 |

样式：`GroupCallShell.css`、`ParticipantTile.css`、`VideoGrid.css`、`EasemobChatGroupMemberList.css` 从 v4 迁移并按 v5 类名/变量调整，不引入 v4 依赖。

媒体开关实现：

- 本地静音：`const next = !coreCallState.audioEnabled; coreKit.toggleAudio()`
- 本地摄像头：`coreKit.toggleVideo()`
- 本地状态展示读 `coreCallState.audioEnabled/videoEnabled` 与 `groupStore.localParticipant`。
- 不在 Shell 内直调 `service.toggleAudio/toggleVideo`。

### 3.9 `src/components/InvitationNotification.vue`（修改）

1. `isGroupCall` 为真时：
   - 标题使用 core 群会话 `groupName`（缺失时 `groupId`），头像使用首字母兜底。
   - 描述固定“邀请您加入群组视频/语音通话”。
2. 非群聊维持 callerInfo/userInfo 逻辑。
3. 群聊事件结束后关闭弹窗（已有 `groupCall*` 分支，保留）。

### 3.10 `src/modules/groupCall/index.ts` + `src/index.ts`（新增/修改）

- 导出 `useGroupCallStore`、`useParticipants`、`GroupCallShell`、`ParticipantTile`、`VideoGrid`、`EasemobChatGroupCall`、`EasemobChatMultiCall`。
- `src/index.ts` 增加对应公开导出与 `GroupParticipantView/GroupSessionView` 类型。

---

## 4. 明确不做

- 不修改 `packages/callkit-core-v5` 任何源码。
- 不修改 v4 `packages/callkit-vue3`。
- 不新增第二套 Agora Client / 第二套信令。
- 不把 Agora track、MediaStream 放进响应式 store。
- 不在群聊 UI 中调用 `core.reportRtcEvent`。
- 不改 test 工程（P4 再接入 v5）。

---

## 5. 验证命令

```bash
# 1. 类型检查
cd packages/callkit-v5-vue3 && ../../node_modules/.bin/vue-tsc --noEmit --skipLibCheck

# 2. 新包单测
cd packages/callkit-v5-vue3 && ./node_modules/.bin/vitest run

# 3. 构建
cd packages/callkit-v5-vue3 && ./node_modules/.bin/vite build

# 4. core 回归（不得下降）
cd packages/callkit-core-v5 && ./node_modules/.bin/vitest run
```

预期：typecheck 0 报错；v5 单测全绿（P1 35 个 + P2 新增 ≥ 5 个）；build 成功；core 149/149。

新增单测：

- `src/store/groupCall.test.ts`：投影、资料保留、延迟移除可取消、`reset` 清理。
- `src/modules/groupCall/GroupRtcBridge.test.ts`：uid 解析、video 发布/取消发布、userLeft 延迟移除（注入 fake service/store）。

---

## 6. 风险与处置

| 风险 | 处置 |
|---|---|
| 群聊本地 toggle 走 core 后，成员对象的 isMuted/isCameraOn 与 core 快照不一致 | 群 store 本地字段只由 `local*Changed` 与初次 core 值驱动；`syncFromCore` 不覆盖已有本地媒体标志 |
| uid 与 userId 映射抖动 | bridge 内部缓存 + `getUserIdByRTCUIds` 兜底；失败仅日志，不创建幽灵成员（除非 userJoined） |
| 群成员列表 API 在 SDK5 中未知 | 外部 `members` 优先；内部调用做存在性守卫，失败显示空态，不阻塞主流程 |
| 与单聊共用 core 单状态机的媒体字段冲突 | 所有 `local*Changed` 先判断 `isGroupActive()`，群聊期间不写单聊 store |
| 远端 track 在订阅完成前读取为空 | `WebRtcService` 在 subscribe 完成后才通知 `userPublished`；bridge 读取 `getRemoteVideoTrack` 并 bump revision |

---

## 7. 交付物

- P2 代码变更（上述文件）
- 本 spec 与 `tasks.md`
- 验证命令输出记录（typecheck / vitest / build / core）
- 由用户完成的三账号手动验收
