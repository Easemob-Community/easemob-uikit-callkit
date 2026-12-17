# 更新日志

## 1.0.3 (2026-12-17)

- 修复 `em-call-stage.nvue` 中 `<agora-call-group v-if="...">` 与 `<agora-call-one-to-one v-else-if="...">` 互斥分支共用 `:key="componentKey"` 触发 Vue 3 模板编译器 `v-if/else branches must use unique keys` 报错的问题（分别加 `'group:'` / `'single:'` 分支前缀区分，并保留通话切换销毁重建语义）

## 1.0.2 (2026-12-17)

- 同步升级配套原生插件 `em-agora-rtc-uts` 至 `1.1.1`（加固 Android/iOS 原生事件与权限回调主线程派发、圆角布局重算及内存释放）
- 对齐 DCloud 插件市场 `package.json` 平台兼容矩阵（明确仅面向传统 `uni-app` nvue，避免向 `uni-app x` 误推）
- 补齐单聊接听回传 `calleeInfo` 昵称头像更新，以及来电/群成员资料异步预热后的 `refreshProfiles()` 自动刷新
- 消除 `em-call-video-view` 包装组件对同步绑定错误的重复 `bind-error` 派发

## 1.0.1 (2026-12-08)

- 新增内置 AI 快速接入技能包（`skills/em-callkit-app-integration/`），支持在 Claude Code、Cursor、Antigravity、Codex 等 AI 编程工具中一键完成环境预检、依赖安装、路由注册与原生权限配置
- 提供两套标准接入代码模板：新项目 `createCallKitHost` 一站式托管模板（`host-standalone.ts`）、已有环信 SDK 5 `ChatClient` 实例复用模板（`host-existing-client.ts`）以及带完整跨上下文事件桥的 `call.nvue` 通话页模板
- 完善插件 `README.md` 中的 AI 工具一键接入指引

## 1.0.0 (2026-12-03)

首个发布版本。

- 支持一对一、群聊语音与视频通话：主叫、被叫、接听、拒接、取消、挂断、超时与忙线
- 基于 `easemob-websdk` 5.x 与 `@easemob-community/callkit-core-v5` 0.1.x，信令逻辑与平台无关
- 配套 `em-agora-rtc-uts` 1.0.1，导入插件时由 HBuilderX 自动安装
- `@easemob-community/callkit-core-v5` 与 `easemob-websdk` 为宿主 npm 依赖，需在项目根目录安装
- 内置默认通话 UI：呼叫等待、一对一双窗、群聊网格与来电/回铃声
- 支持本地预览、前后台切换恢复预览、静音、扬声器/听筒切换与切换摄像头
- 需要 HBuilderX 自定义基座或正式安装包，不支持 H5、小程序和 HarmonyOS NEXT
