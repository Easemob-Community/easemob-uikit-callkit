---
layout: home

hero:
  name: Easemob CallKit
  text: 跨端单群聊音视频通话 UI 组件库
  tagline: 基于环信 Web IM SDK 与声网 RTC 构建，共享框架无关信令核心，提供 Vue 3 Web 组件库与 uni-app x / uni-app 原生通话插件，开箱即用。
  actions:
    - theme: brand
      text: 快速开始
      link: /callkit/guide/quickstart
    - theme: alt
      text: 组件参考
      link: /callkit/components/provider

features:
  - title: 统一信令核心
    details: Web 与移动端共享 @easemob-community/callkit-core-v5 状态机与信令契约，浏览器与 Android / iOS 真机天然跨端互通。
  - title: 单聊与群聊容器
    details: 内置 1v1 音视频大窗、群组多人宫格/主画面布局、被叫振铃通知与最小化悬浮小窗，按通话状态自动显隐。
  - title: 三套端侧交付
    details: 覆盖 Vue 3 Web（callkit-vue3-v5）、uni-app x 蒸汽/标准模式（em-callkit-app-x）与传统 uni-app（em-callkit-app）。
  - title: TypeScript
    details: 全量 TypeScript 开发，组件 Props、Composables、Host 配置与通话事件负载均具备完整类型推导。
  - title: 连接与资料可接管
    details: 支持直接复用单群聊 UIKit 已登录的 ChatClient，并提供三级用户/群组资料优先级补全与自定义舞台配色。
  - title: AI 集成（Skills）
    details: 每个包与插件均随包内置标准 Agent Skill 与模板，让 AI 编程助手零踩坑完成依赖、事件桥与原生权限配置。
---

## 快速开始

在 Vue 3 Web 项目中安装依赖：

```bash
pnpm add @easemob-community/callkit-vue3-v5 easemob-websdk agora-rtc-sdk-ng
```

引入样式并挂载根上下文 `EasemobChatCallKitProvider`：

```ts
// main.ts
import { createApp } from 'vue'
import '@easemob-community/callkit-vue3-v5/style.css' // 引入组件库独立样式产物
import App from './App.vue'

createApp(App).mount('#app')
```

在模板中挂载自动显隐的通话容器：

```vue
<template>
  <EasemobChatCallKitProvider v-if="chatClient" :chat-client="chatClient">
    <MainWorkspace />
    <EasemobChatSingleCall />
    <EasemobChatGroupCall :members="groupMembers" />
    <InvitationNotification />
  </EasemobChatCallKitProvider>
</template>
```

移动端 App 工程请按宿主架构选择插件：

- **uni-app x（标准模式 / Vapor 蒸汽模式）**：前往 [uni-app x 接入指南](/callkit/guide/quickstart-uniapp-x) 或从 [DCloud 插件市场（em-callkit-app-x）](https://ext.dcloud.net.cn/plugin?id=31215) 导入。
- **传统 uni-app（Vue 3 + `.nvue`）**：前往 [传统 uni-app 接入指南](/callkit/guide/quickstart-uniapp) 或从 [DCloud 插件市场（em-callkit-app）](https://ext.dcloud.net.cn/plugin?id=31217) 导入。

更多用法请查看 [快速开始指南](/callkit/guide/quickstart)、[组件文档](/callkit/components/provider) 与 [API 参考](/callkit/api/)。
