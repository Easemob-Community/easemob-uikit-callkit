# CallKit V5 Vue3 — P2 任务清单

> 依据：`.trae/specs/callkit-v5-vue3-p2/spec.md`
> 规则：逐项完成后立即勾选；P2 验收前不进入 P3；发包需再次确认。

## A. RTC 事件通道

- [x] A1. `src/platform/rtc/types.ts` 新增并导出 `RemoteUserEvent`
- [x] A2. `WebRtcService` 新增 `subscribeRemoteEvents` + `notifyRemoteEvent`，在 `bindClientEvents` 的 joined/left/published/unpublished/volume 中通知（publish 通知在订阅完成后）
- [x] A3. 确认不覆盖 adapter 的 `setEventHandlers`，`autoSubscribe` 保持 true

## B. 群聊状态投影

- [x] B1. 新建 `src/store/groupCall.ts`：类型、state、`syncFromCore`、`reset`、`applyProfile`、`setLocalMedia`、`setRemoteUid`、`setRemoteMedia`、`markLeft`、`scheduleRemove`、`setDuration`、`touchMedia`、getters
- [x] B2. `syncFromCore` 保留已有成员的 uid 与本地/远端媒体标志；会话变化时清理延迟移除 timer

## C. RTC 桥

- [x] C1. 新建 `src/modules/groupCall/GroupRtcBridge.ts`：单例、uid→userId 缓存与兜底解析、remote event 处理、track map、`start/stop`
- [x] C2. 确认 bridge 不调用 `core.reportRtcEvent`
- [x] C3. 资料 enrich：`resolveUserProfiles` 后 `applyProfile`

## D. core 事件桥与公共 API

- [x] D1. `useCallKitCore` 的 `syncFromCore` 增加群会话/参与者投影
- [x] D2. `handleCoreEvent` 增加 `groupCallInit`、`participantJoined/Left`、`groupCall*` 结束分支、群聊期间的 `localAudioChanged/localVideoChanged`、`callDurationUpdated`
- [x] D3. `detachInstance` 停止 bridge 并重置群 store；返回值暴露 `groupSession`、`groupParticipants`
- [x] D4. 新建 `src/composables/useParticipants.ts`（列表、本地成员、轨道读取、mediaRevision）
- [x] D5. `useCallKit.groupCall` 传 `ext.groupName` 并 enrich 群资料；新增 `toggleAudio/toggleVideo`；扩展 `UseCallKitReturn`

## E. 群聊 UI

- [x] E1. 新增 `CallKitIcon.vue` + `iconRegistry.ts`（内联 SVG，无外部资源依赖）
- [x] E2. 新增 `ParticipantTile.vue`：视频播放、镜像、头像占位、邀请中/等待画面、静音与说话图标
- [x] E3. 新增 `VideoGrid.vue` 与 `MainVideoLayout.vue`，通过 `getVideoTrack` 函数 prop 取轨道
- [x] E4. 新增 `GroupCallShell.vue`：拖拽、群名/时长、静音/摄像头/挂断/添加成员/清屏；媒体开关走 core
- [x] E5. 新增 `EasemobChatGroupMemberList.vue`：外部 members 优先，内部拉取守卫
- [x] E6. 新增 `EasemobChatGroupCall.vue` 自动显隐，导出 `EasemobChatMultiCall` 别名
- [x] E7. 迁移/调整 `GroupCallShell.css`、`ParticipantTile.css`、`VideoGrid.css`、成员列表 CSS

## F. 邀请通知

- [x] F1. `InvitationNotification.vue` 群聊分支：群名/群头像兜底/群组描述
- [x] F2. 确认群聊接受/拒绝仍走 `useCallKit.accept/reject`

## G. 导出与工程

- [x] G1. `src/modules/groupCall/index.ts` 导出组件与 store
- [x] G2. `src/index.ts` 导出群聊 store、`useParticipants`、组件与视图类型

## H. 测试与验证

- [x] H1. 新增 `src/store/groupCall.test.ts`
- [x] H2. 新增 `src/modules/groupCall/GroupRtcBridge.test.ts`（fake service）
- [x] H3. `vue-tsc --noEmit --skipLibCheck` 0 报错
- [x] H4. `vitest run`（v5）49/49 全绿
- [x] H5. `vite build` 成功（dist 含群聊 d.ts 与样式）
- [x] H6. core-v5 `vitest run` 保持 149/149
- [x] H7. 输出验证结果摘要，等待用户三账号手动验收

## I. 明确不做

- [x] I1. 未修改 `packages/callkit-core-v5`
- [x] I2. 未修改 `packages/callkit-vue3`
- [x] I3. 未修改 `test/` 工程
- [x] I4. 未 commit / push
