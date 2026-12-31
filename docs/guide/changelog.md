# 更新日志

本页记录环信音视频 CallKit 各端组件库、App 插件与核心状态机包的公开版本变更。

::: tip 版本说明
- **重大版本**：包含破坏性 API 变更，需要按迁移说明调整接入代码
- **次要版本**：新增通话能力、平台适配或配置项，向下兼容
- **补丁版本**：问题修复与体验优化，向下兼容
:::

## 当前源码变更（未单独发版）

- Core 在发送群邀请前校验并复制成员名单，避免空名单导致意外群发。
- Core 日志遮盖可识别的 Token、密码和 Authorization 字段。事件和 RTC 适配器仍收到原始数据，业务日志请只记录必要的事件名和错误类型。

## App 插件：`em-callkit-app-x` & `em-callkit-app`

### 1.0.8 (2026-12-29)

- 两端新增[前台来电栏与通话小窗](./call-window)，默认仍为全屏。复用 IM 连接的模板改用 `attachCallWindow`，升级时请同时更新通话页。
- 群语音和群视频支持[通话中追加邀请](./calling#app-invite)。Host 仅在省略 `participantIds` 时邀请全群其他成员，显式传空数组会报错。
- 支持简体中文、繁体中文和英文。全屏通话默认深色，来电栏、小窗与邀请面板可选深色或浅色。
- 使用 Core V5 0.2.1。传统 uni-app 请同步升级 `em-agora-rtc-uts` 至 1.1.2，修复恢复全屏时宿主监听器被覆盖的问题。

### 1.0.7 (2026-12-24)

- App 入房前补取 RTC 凭证或 UID 仍失败时，宿主会提示并结束对应通话。配套 Core V5 0.2.0 或兼容的更新版本。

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
