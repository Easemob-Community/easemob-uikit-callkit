---
layout: home

hero:
  name: Easemob CallKit
  text: 跨端单群聊音视频通话 UIKit
  tagline: 基于环信 IM SDK 5 与声网 RTC 打造，共享统一信令核心，开箱提供 Vue 3 Web 组件库、uni-app x 与 uni-app 原生 App 通话插件，支持 Web 与移动端跨端实时互通。
  actions:
    - theme: brand
      text: 方案选型与总览
      link: /callkit/guide/overview
    - theme: alt
      text: Vue 3 快速开始
      link: /callkit/vue3/quickstart
    - theme: alt
      text: uni-app x 快速开始
      link: /callkit/uniapp-x/quickstart

features:
  - title: 统一信令，跨端互通
    details: Web 端与 App 双端插件共享 @easemob-community/callkit-core-v5 状态机与信令协议，支持浏览器与 Android / iOS 真机直接音视频互通。
  - title: 1v1 与多人群通话
    details: 完整覆盖一对一语音/视频、群组多人通话、通话中追加邀请、主叫本地预览、被叫振铃弹窗、静音与摄像头/设备切换。
  - title: 三套端侧交付形态
    details: 提供 Vue 3 Web 组件库（callkit-vue3-v5）、uni-app x 插件（em-callkit-app-x）与传统 uni-app 插件（em-callkit-app），精准适配不同工程栈。
  - title: 内置 AI 接入 Skills
    details: 每个包与插件均内置标准 Agent Skill 与代码模板，支持在 Antigravity、Claude Code、Cursor 等工具中一键完成零踩坑集成。
---

## 按工程类型选择接入包

CallKit 围绕统一信令核心 `@easemob-community/callkit-core-v5` 提供三套端侧 UI 包与插件，请根据宿主项目的技术栈选择对应方案：

| 宿主项目形态 | 推荐包 / 插件 | 运行平台 | RTC 媒体底座 | 快速入口 |
|---|---|---|---|---|
| **Vue 3 Web 应用** | `@easemob-community/callkit-vue3-v5` | 现代桌面与移动端浏览器（WebRTC） | `agora-rtc-sdk-ng` | [Vue 3 快速开始](/callkit/vue3/quickstart) |
| **uni-app x App**（标准模式 / Vapor 蒸汽模式） | `em-callkit-app-x`（`.uvue`） | Android（API 21+）、iOS（16+） | `em-agora-rtc-uts-x` | [uni-app x 快速开始](/callkit/uniapp-x/quickstart) · [DCloud 插件市场](https://ext.dcloud.net.cn/plugin?id=31215) |
| **传统 uni-app App**（Vue 3 + `.nvue`） | `em-callkit-app`（`.nvue`） | Android（API 21+）、iOS（16+） | `em-agora-rtc-uts` | [uni-app 快速开始](/callkit/uniapp-app/quickstart) · [DCloud 插件市场](https://ext.dcloud.net.cn/plugin?id=31217) |

> [!IMPORTANT]
> `em-callkit-app-x` 与 `em-callkit-app` 均为 **Android / iOS 原生 App 插件**，依赖 UTS 原生声网模块，调试与运行必须制作 **HBuilderX 自定义调试基座** 或正式安装包（不支持 H5、小程序与 HarmonyOS NEXT）；且同一 App 工程中只能安装其中一套插件及匹配的 RTC 插件，不可混装。

## 从这里开始

| 目标 | 入口 |
|---|---|
| 对比三端能力范围、限制与工程选型 | [方案总览与端选型](/callkit/guide/overview) |
| 了解信令核心、RTC Token 自动获取与跨端互通原理 | [核心架构与跨端互通](/callkit/guide/architecture) |
| 让 AI 编程助手按内置技能自动完成接入 | [AI 辅助接入（Skills）](/callkit/guide/agent-skills) |
| 在 Vue 3 Web 项目中挂载悬浮通话窗口 | [Vue 3 快速开始](/callkit/vue3/quickstart) · [组件参考](/callkit/vue3/components) |
| 在 uni-app x（含与 `uniApp UIKit` 共存）接入 App 通话 | [uni-app x 快速开始](/callkit/uniapp-x/quickstart) · [宿主接入与 IM 复用](/callkit/uniapp-x/host-modes) |
| 在传统 uni-app（Vue 3 + `.nvue`）接入 App 通话 | [uni-app 快速开始](/callkit/uniapp-app/quickstart) · [.nvue 通话页与通信](/callkit/uniapp-app/call-page) |
