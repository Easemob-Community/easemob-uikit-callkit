# Tasks — callkit-v5-vue3 P1：单聊 RTC 与 UI

> 依赖 spec.md。阶段门禁：每项完成后更新状态；P1 验收通过后才进入 P2。

## T1 基础层
- [x] `src/utils/logger.ts`：等级 ERROR/WARN/INFO/DEBUG/VERBOSE，`logger.rtc()`，`setLevel/setDebug/getCurrentLevelName`，导出 `Logger` 类型供 core 使用。
- [x] `src/events/CallKitEventBus.ts`：`on/off/emit/clear` + 泛型事件名。
- [x] `src/types.ts`：`ProviderConfig`（chatClient、initConfig{debug,logLevel,enableRingtone,resizable,draggable,inviteTimeout}、getUserInfo、getGroupInfo、isMiniCore）、`CallParams`、`GroupCallParams`、`UseCallKitReturn`。
- [x] `src/config/assets.ts`：`DEFAULT_BACKGROUND_IMAGE`、`getAssetUrl(custom, fallback)`。
- [x] `src/store/chatClient.ts`、`globalCall.ts`、`singleCall.ts`（plain reactive + useXStore）。

## T2 Web RTC
- [x] `src/platform/rtc/types.ts`：`MediaInputStatus`、`WebRtcServiceConfig`、编码基线常量 `DEFAULT_ENCODER_CONFIG = {width:1280,height:720,frameRate:20,bitrateMin:1500,bitrateMax:2500}`。
- [x] `src/platform/rtc/WebRtcService.ts`：移植 v4 能力 + 显式编码基线；generation 监控；`destroy` 幂等。
- [x] `src/platform/rtc/WebRtcAdapter.ts`：实现 `RtcAdapter`；代际取消 `CallKitRtcCancelledError`；RTC 事件回传 `onReport`；setEnabled 回读校验。
- [x] `src/platform/rtc/WebRtcAdapter.test.ts`：join→publish 顺序、重复 publish 幂等、leave 幂等、旧 generation 取消、setEnabled 不一致抛错。
- [x] `src/platform/factory.ts`：新增 `rtcService?`、`resolveUserIdByRtcUid?`；`updateClient` 同步 rtc 解析器；不改变 P0 行为。

## T3 组合式 API
- [x] `src/services/UserProfileService.ts`。
- [x] `src/composables/useCallKitCore.ts`：`attach/detach/handleCoreEvent`、单聊投影、媒体订阅、RTC user-left 兜底、谓词、`onCallEvent`。
- [x] `src/composables/useCallKit.ts`：call/hangup/cancel/accept/reject/rejectBusy/setUserInfo/setUserInfoMap。
- [x] `src/composables/useRtcService.ts`：toggle 代理 core；switch 代理 service。
- [x] `src/composables/useCallKitEvents.ts`：模块级单例订阅。
- [x] `src/composables/useDraggable.ts`：从 v4 迁移。

## T4 UI
- [x] `EasemobChatCallKitProvider.vue`：装配 factory+RTC，账号切换 updateClient，卸载 dispose。
- [x] `singleCall/EasemobChatSingleCall.vue`、`EasemobChatCallWaiting.vue`、`EasemobChatCallStream.vue`、`CallControls.vue`、`CallInfoBar.vue` + styles。
- [x] `InvitationNotification.vue`、`EasemobChatMiniWindow.vue`。
- [x] 组件外部 props/emits 保持 v4 形态；UI 不直调 RTC join/leave/publish，单聊开关只走 core。

## T5 导出与工程
- [x] `src/index.ts`：导出 VERSION、createCallKitV5、composables、components、stores、types、CALL_STATUS/CALL_TYPE/HANGUP_REASON。
- [x] `package.json`：devDependencies 增加 `agora-rtc-sdk-ng`（与 peer 版本一致），`vue` 若缺失则补 dev 依赖。
- [x] `vite.config.ts` 外部化 `vue`/`agora-rtc-sdk-ng`/`easemob-websdk`（保持库构建）。

## T6 验证
- [x] `pnpm --filter @easemob-community/callkit-vue3-v5 typecheck`
- [x] `pnpm --filter @easemob-community/callkit-vue3-v5 test`
- [x] `pnpm --filter @easemob-community/callkit-vue3-v5 build`
- [x] `pnpm --filter @easemob-community/callkit-core-v5 test`（91/91）
- [x] 手动双账号场景（spec §8 第 5–10 项）由用户确认。
