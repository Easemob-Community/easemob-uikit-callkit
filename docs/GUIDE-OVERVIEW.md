---
title: 方案总览与端选型
description: 对比环信 CallKit 在 Vue 3 Web、uni-app x 与传统 uni-app 下的插件选型、能力范围与运行边界。
---

# 方案总览与端选型

环信音视频 CallKit 基于 **环信 IM SDK（`easemob-websdk@^5.0.0`）** 与 **声网 Agora RTC** 构建，采用「框架无关信令核心 + 端侧原生/Web UI 适配层」的分层架构，为 Web 与跨平台移动 App 提供开箱即用的一对一与群组音视频通话能力。

## 端侧组件库与插件选型矩阵

请先根据宿主工程的框架与渲染模式确认要接入的包：

| 对比维度 | Vue 3 (Web) | uni-app x (App) | 传统 uni-app (App) |
|---|---|---|---|
| **包名 / 插件 ID** | `@easemob-community/callkit-vue3-v5` | `em-callkit-app-x` | `em-callkit-app` |
| **分发渠道** | npm | [DCloud 插件市场 (id=31215)](https://ext.dcloud.net.cn/plugin?id=31215) / GitHub | [DCloud 插件市场 (id=31217)](https://ext.dcloud.net.cn/plugin?id=31217) / GitHub |
| **关联信令核心** | `@easemob-community/callkit-core-v5`（自动依赖） | `@easemob-community/callkit-core-v5`（宿主安装） | `@easemob-community/callkit-core-v5`（宿主安装） |
| **关联 IM SDK** | `easemob-websdk@^5.0.0` | `easemob-websdk@^5.0.0` | `easemob-websdk@^5.0.0` |
| **关联 RTC 模块** | `agora-rtc-sdk-ng@^4.14.0` | `em-agora-rtc-uts-x`（市场自动关联） | `em-agora-rtc-uts`（市场自动关联） |
| **UI 与页面技术** | Vue 3 SFC + `useCallKit` Composable | `.uvue` + `useCallUi`（支持标准模式与 Vapor 蒸汽模式） | `.nvue` + Options API Mixin |
| **运行平台** | 桌面及移动端现代浏览器（WebRTC） | Android（API 21+）、iOS（16+） | Android（API 21+）、iOS（16+） |
| **开发工具要求** | Node.js 18+、Vite / Webpack | HBuilderX / uni-app x 5.34+、自定义基座 | HBuilderX 4.0+、自定义基座 |
| **内置 AI Skill** | `callkit-vue3-v5-integration` | `em-callkit-app-x-integration` | `em-callkit-app-integration` |

> [!WARNING]
> **切勿在同一 App 中混装两套 RTC 插件**
> `em-callkit-app-x` 固定依赖 `em-agora-rtc-uts-x`，`em-callkit-app` 固定依赖 `em-agora-rtc-uts`。两个 UTS 原生插件均打包了 Agora 原生 SDK，若同时存在于 `uni_modules/` 下会导致原生依赖重复打包与编译冲突。

## 如何选择 uni-app 端插件？

- **新立项移动 App，或已使用 `uniApp UIKit`（蒸汽模式 Vapor）的项目**：直接选择 **`em-callkit-app-x`**。它原生采用 `.uvue` 页面与 TypeScript Composable，支持 `uni-app x` 标准模式与蒸汽模式（`vapor: true`），可与 `uniApp UIKit` 共用同一个已登录的 `ChatClient`。
- **存量传统 uni-app Vue 3 项目（页面为 `.vue` + `.nvue`）**：选择 **`em-callkit-app`**。它在普通 `.vue` / TS 业务层维护信令与 Host，在 `.nvue` 原生渲染页承载声网视频视图，通过 JSON 事件桥完成跨上下文同步。

## 能力范围与平台边界

### 已提供的核心能力

- **一对一音视频通话**：1v1 语音/视频外呼、主叫本地画面预览、被叫来电振铃与接听/拒绝交互、主叫取消、通话中挂断、忙线拒绝与无应答超时自动结束。
- **群组多人音视频通话**：按勾选成员发起群语音/群视频、群视频网格布局（Web 端额外支持网格/主视频切换及最小化悬浮窗，App 端支持视频小窗拖动）、通话中追加邀请（Web 端内置成员邀请面板）。
- **媒体与设备控制**：麦克风静音开关、摄像头开关、App 端扬声器/听筒及前后置摄像头切换、Web 端摄像头/麦克风设备枚举与热插拔切换。
- **资料与生命周期管理**：用户昵称头像多级缓存与信令随包携带、IM 断线重连感知、账号登出自动销毁会话与释放原生视图、通话结束事件与话单数据回调。
- **跨端实时互通**：只要接入同一环信 AppKey，Vue 3 Web 端、`em-callkit-app-x` 与 `em-callkit-app` 之间可直接发起单聊与群聊音视频通话。

### 当前不包含的能力边界

在评估业务方案时，请注意以下暂未内置的边界：

1. **App 插件平台范围**：`em-callkit-app-x` 与 `em-callkit-app` 仅面向 **Android 与 iOS 原生 App**，不支持 H5、微信小程序、HarmonyOS NEXT 或 Vue 2。Web 端浏览器场景请使用 `@easemob-community/callkit-vue3-v5`。
2. **系统级来电与离线唤醒**：App 插件不包含 Android 后台保活前台服务、iOS 系统级 PushKit / CallKit 来电界面，也不包含 App 进程被系统杀死后的离线推送来电唤醒（需结合宿主厂商离线推送自行扩展唤醒引导）。
3. **长通话 RTC Token 自动续期**：默认由环信 IM SDK `getRTCTokenInfo` 在入会前动态换取单次通话 Token，未内置超长通话期间的 Token 自动续期逻辑。
4. **群呼离线补投**：群通话邀请仅向呼叫时刻在线且能接收实时消息的被邀请成员投递，离线成员重新上线后不会收到历史群呼补投。

## 下一步

- 了解三端共享的状态机与事件桥设计：[核心架构与跨端互通](/callkit/guide/architecture)
- 使用 AI 编程助手一键完成工程接入：[AI 辅助接入（Skills）](/callkit/guide/agent-skills)
- 直接进入各端快速开始：
  - [Vue 3 (Web) 快速开始](/callkit/vue3/quickstart)
  - [uni-app x (App) 快速开始](/callkit/uniapp-x/quickstart)
  - [uni-app (App) 快速开始](/callkit/uniapp-app/quickstart)
