# 更新日志

本页记录环信音视频 CallKit 各端组件库、App 插件与核心状态机包的公开版本变更。

::: tip 版本说明
- **重大版本**：包含破坏性 API 变更，需要按迁移说明调整接入代码
- **次要版本**：新增通话能力、平台适配或配置项，向下兼容
- **补丁版本**：问题修复与体验优化，向下兼容
:::

## App 插件：`em-callkit-app-x` & `em-callkit-app`

### 1.0.1 (2026-12-08)

- **新增**：内置标准 AI 快速接入技能包（`em-callkit-app-x-integration` 与 `em-callkit-app-integration`），提供 `host-standalone.ts`、`host-existing-client.ts` 及带完整事件桥的 `call.uvue` / `call.nvue` 模板。
- **优化**：补齐插件市场隐私与双端权限声明，完善与已有 `easemob-websdk` `5.x` `ChatClient` 实例的连接复用文档。

### 1.0.0 (2026-12-03)

- **新增**：首发支持 Android / iOS 一对一与群聊语音、视频通话（主叫预览、被叫振铃、接听、拒接、取消、挂断、超时与忙线）。
- **新增**：`em-callkit-app-x` 支持 uni-app x 标准模式与 Vapor 蒸汽模式（配套 `em-agora-rtc-uts-x`）；`em-callkit-app` 支持传统 uni-app Vue 3 + `.nvue`（配套 `em-agora-rtc-uts`）。
- **新增**：提供 `createCallKitHost` 一站式入口、`createUniappAppCallKit` 连接复用入口、`attachCallStageHost` JSON 事件桥以及 `<em-call-stage>` 一屏舞台组件。

## Web 组件库与核心：`@easemob-community/callkit-vue3-v5` & `callkit-core-v5`

### 0.1.0 (2026-12)

- **新增**：发布零平台依赖的 `@easemob-community/callkit-core-v5` 信令核心，统一管理 1v1 状态机、群聊多人会话、信令编解码与超时仲裁。
- **新增**：发布 `@easemob-community/callkit-vue3-v5`，提供 `EasemobChatCallKitProvider`、`EasemobChatSingleCall`、`EasemobChatGroupCall`、`InvitationNotification`、`DeviceSelector` 与 `EasemobChatMiniWindow` 组件。
- **新增**：提供 `useCallKit`、`useCallKitEvents`、`useMediaDevices`、`useCallKitCore` 组合式函数与三级用户/群组资料优先级机制。
- **新增**：内置 `callkit-vue3-v5-integration` Agent Skill 与 `npx callkit-v5-skill` 命令行同步工具。
