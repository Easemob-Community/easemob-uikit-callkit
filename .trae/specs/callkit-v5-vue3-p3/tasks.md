# CallKit V5 Vue3 — P3 任务清单

> 依据：`.trae/specs/callkit-v5-vue3-p3/spec.md`
> 规则：逐项完成后立即勾选；P3 验收前不进入 P4；发包需再次确认。

## A. RTC 基础能力

- [x] A1. `src/platform/rtc/types.ts` 新增 `MediaDeviceOption`、`AutoplayStatus`、`DEFAULT_AUTOPLAY_STATUS`
- [x] A2. `WebRtcService` 增加远端音频播放/停止/批量恢复与 autoplay 状态订阅
- [x] A3. `WebRtcService` 增加 `getDevices()`（摄像头/麦克风枚举，失败返回空数组）
- [x] A4. `user-unpublished('audio')`/`user-left`/`leaveChannel`/`destroy` 清理远端音频元素

## B. 资料优先级与群资料

- [x] B1. `store/globalCall.ts` 增加字段级来源等级与 `groupInfoMap`，`setUserInfo` 支持 `source`
- [x] B2. `services/UserProfileService.ts` 用户资料按 `provider` 写入、群资料写入缓存并返回
- [x] B3. `useCallKitCore` 的 `callerInfo/calleeInfo` 按 `signal` 写入
- [x] B4. `store/groupCall.ts` 增加 `applyGroupName/setGroupAvatar`
- [x] B5. `useCallKitCore` 增加 `ensureGroupProfile` 与 `syncGroupFromCore` 群名兜底
- [x] B6. `InvitationNotification` 群名/群头像缓存兜底

## C. 铃声

- [x] C1. 新增 `src/services/RingtoneService.ts`（WebAudio 合成音、可注入 AudioContext、单例）
- [x] C2. `Provider` 订阅 core 事件驱动来电/去电/停止，并接入 `enableRingtone`
- [x] C3. `visibilitychange(hidden)`/`pagehide`/卸载停止铃声

## D. 体验状态桥

- [x] D1. `useCallKitCore` 增加 `autoplayBlocked`/`resumeAutoplay`/`networkOnline`/`clearError`
- [x] D2. `attachInstance/detachInstance` 绑定/解绑网络监听并复位新增状态
- [x] D3. `useRtcService` 代理设备枚举与远端音频恢复

## E. UI 提示

- [x] E1. `EasemobChatCallStream` 增加网络/错误/autoplay 提示与远端音频播放（音视频通话均播放音频轨）
- [x] E2. `GroupCallShell` 增加媒体输入/网络/错误/autoplay 提示条
- [x] E3. `GroupCallShell.css` 新增提示条样式
- [x] E4. `GroupRtcBridge` 接入群聊远端音频播放/停止

## F. 导出与类型

- [x] F1. `src/index.ts` 导出铃声服务、autoplay/设备类型、群资料类型
- [x] F2. `src/types.ts` 更新 `enableRingtone` 注释

## G. 测试与验证

- [x] G1. 新增 `RingtoneService.test.ts`
- [x] G2. 新增 `store/globalCall.test.ts`（字段级优先级）
- [x] G3. 新增 `store/singleCall.test.ts`（时长归零）
- [x] G4. 扩展 `store/groupCall.test.ts`（`applyGroupName`）
- [x] G5. `vue-tsc --noEmit --skipLibCheck` 0 报错
- [x] G6. `vitest run`（v5）67/67 全绿
- [x] G7. `vite build` 成功
- [x] G8. core-v5 `vitest run` 保持 149/149
- [x] G9. 输出验证摘要，等待用户手动验收

## H. 明确不做

- [x] H1. 未修改 `packages/callkit-core-v5`
- [x] H2. 未修改 `packages/callkit-vue3`
- [x] H3. 未修改 `test/`
- [x] H4. 未 commit / push
