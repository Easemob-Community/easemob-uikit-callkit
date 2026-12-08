# 更新日志

## 1.0.1 (2026-12-08)

- 新增内置 AI 快速接入技能包（`skills/em-callkit-app-x-integration/`），支持在 Claude Code、Cursor、Antigravity、Codex 等 AI 编程工具中一键完成环境预检、依赖安装、路由注册与原生权限配置
- 提供两套标准接入代码模板：新项目 `createCallKitHost` 一站式托管模板（`host-standalone.ts`）、已有环信 SDK 5 `ChatClient` 实例复用模板（`host-existing-client.ts`）以及带完整跨页事件桥的 `call.uvue` 通话页模板
- 完善插件 `README.md` 中的 AI 工具一键接入指引

## 1.0.0 (2026-12-03)

首个发布版本。

- 支持 UniApp x 标准模式与 Vapor（蒸汽模式）
- 支持一对一、群聊语音与视频通话：主叫、被叫、接听、拒接、取消、挂断、超时与忙线
- 基于 `easemob-websdk` 5.x 与 `@easemob-community/callkit-core-v5` 0.1.x，信令逻辑与平台无关
- 配套 `em-agora-rtc-uts-x` 1.1.0，导入插件时由 HBuilderX 自动安装
- `@easemob-community/callkit-core-v5` 与 `easemob-websdk` 为宿主 npm 依赖，需在项目根目录安装
- 内置默认通话 UI：呼叫等待、通话中、最小化窗口、邀请通知与来电铃声
- 支持本地预览、前后台切换恢复预览、静音、扬声器/听筒切换与切换摄像头
- 要求 HBuilderX / uni-app x 5.34 或兼容版本，需要自定义基座或正式安装包
