---
title: 更新日志
description: 环信音视频 CallKit（Vue 3 Web、uni-app x 插件、uni-app 插件与 Core 核心包）版本发布记录。
---

# 更新日志

本页汇总环信音视频 CallKit 各端组件库与插件的公开版本变更记录。

## App 插件：`em-callkit-app-x` & `em-callkit-app`

### 1.0.1 (2026-12-08)

- **新增内置 AI 快速接入技能包**：
  - `em-callkit-app-x` 内置 `skills/em-callkit-app-x-integration/`（含 `call.uvue`、`host-standalone.ts`、`host-existing-client.ts` 标准模板）。
  - `em-callkit-app` 内置 `skills/em-callkit-app-integration/`（含纯 JS `call.nvue`、`host-standalone.ts`、`host-existing-client.ts` 标准模板）。
- **完善接入文档与权限声明**：补充插件市场隐私/权限声明、已有 `ChatClient` 连接复用指南以及 AI 编程工具一键接入说明。

### 1.0.0 (2026-12-03)

首个正式发布版本：

- 支持 **一对一、群聊语音与视频通话**：覆盖主叫外呼、本地画面预览、被叫振铃、接听、拒接、取消、挂断、无应答超时与忙线处理。
- 基于 `easemob-websdk@^5.0.0` 与 `@easemob-community/callkit-core-v5@^0.1.0` 构建，信令与平台 UI 解耦。
- `em-callkit-app-x` 配套 `em-agora-rtc-uts-x`，支持 `uni-app x` 标准模式与蒸汽模式（Vapor）；`em-callkit-app` 配套 `em-agora-rtc-uts`，支持传统 `uni-app` Vue 3 + `.nvue`。
- 提供 `createCallKitHost` 一站式宿主入口、`createUniappAppCallKit` 底层复用入口以及 `<em-call-stage>` 一屏通话舞台组件。
- 支持麦克风静音、摄像头开关、扬声器/听筒切换、前后置摄像头切换、群视频网格与小窗拖动。

---

## Web 组件库与核心：`@easemob-community/callkit-vue3-v5` & `callkit-core-v5`

### 0.1.0 (2026-12)

首个基于环信 IM SDK 5 的正式版本：

- **`@easemob-community/callkit-core-v5`**：
  - 提供零平台依赖的框架无关通话核心，管理 1v1 通话状态机、群聊多人会话、信令编解码、超时定时器与忙线仲裁。
  - 通过标准化的 IM 适配契约与 `RtcAdapter` 接口隔离底层 SDK 差异。
- **`@easemob-community/callkit-vue3-v5`**：
  - 提供 `<EasemobChatCallKitProvider>`、`<EasemobChatSingleCall>`、`<EasemobChatGroupCall>`、`<InvitationNotification>`、`<DeviceSelector>` 与 `<EasemobChatMiniWindow>` 组件，按通话状态自动显隐。
  - 提供 `useCallKit()`、`useCallKitEvents()`、`useMediaDevices()`、`useCallKitCore()` 等组合式 API。
  - 支持用户与群组资料三级优先级补全（显式注入 > 信令随包携带 > Provider 批量异步查询）及账号切换代际保护。
  - 内置 `callkit-vue3-v5-integration` Agent Skill 与 `npx callkit-v5-skill` 一键安装命令行工具。
