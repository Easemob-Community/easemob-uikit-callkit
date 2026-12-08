---
title: Vue 3 (Web) 快速开始
description: 5 分钟在 Vue 3 Web 项目中接入 @easemob-community/callkit-vue3-v5 单聊与群聊音视频通话。
---

# Vue 3 (Web) 快速开始

`@easemob-community/callkit-vue3-v5` 是面向 Vue 3 Web 应用的音视频通话 UI 组件库，基于环信 IM SDK（`easemob-websdk@^5.0.0`）与声网 WebRTC SDK（`agora-rtc-sdk-ng`）构建。

## 环境与依赖要求

- **Vue**：`^3.4.0`
- **环信 IM SDK**：`easemob-websdk` `>=5.0.0 <6.0.0`（初始化时必须注册 `ChatManager`）
- **声网 RTC SDK**：`agora-rtc-sdk-ng` `^4.14.0`
- **浏览器环境**：支持 WebRTC 的现代桌面与移动端浏览器（本地调试为 `localhost`，生产环境需开启 `HTTPS` 以获取麦克风与摄像头权限）

## 第 1 步：安装依赖并引入样式

在你的 Vue 3 工程根目录安装组件库及对等依赖：

::: code-group

```bash [pnpm]
pnpm add @easemob-community/callkit-vue3-v5 easemob-websdk agora-rtc-sdk-ng
```

```bash [npm]
npm install @easemob-community/callkit-vue3-v5 easemob-websdk agora-rtc-sdk-ng
```

:::

在应用入口文件（如 `src/main.ts`）中引入组件库样式（**不可遗漏**）：

```ts
import { createApp } from 'vue'
import App from './App.vue'
import '@easemob-community/callkit-vue3-v5/style.css'

createApp(App).mount('#app')
```

> [!TIP]
> 安装完成后，你也可以执行 `npx callkit-v5-skill` 将内置的 AI 接入技能同步到项目中，交由 AI 编程助手自动完成后续装配。详见 [AI 辅助接入（Skills）](/callkit/guide/agent-skills)。

## 第 2 步：使用 `shallowRef` 初始化并登录 IM

创建并登录环信 `ChatClient` 实例。注意以下两条关键约束：

1. **必须注册 `ChatManager`**：通话信令依赖 `ChatManager` 收发消息（若使用环信用户属性查询头像昵称，可同时注册 `UserInfoManager`）。
2. **必须使用 `shallowRef`（或 `markRaw`）持有 `ChatClient`**：`ChatClient` 内部包含只读属性与私有状态，切勿使用深层响应式的 `ref()` 或 `reactive()` 包装。

```ts
// src/im/client.ts
import { shallowRef } from 'vue'
import { ChatClient } from 'easemob-websdk'
import { ChatManager } from 'easemob-websdk/managers/chat'
import { UserInfoManager } from 'easemob-websdk/managers/user-info'
import type { SDK5ChatClient } from '@easemob-community/callkit-vue3-v5'

export const chatClient = shallowRef<SDK5ChatClient | null>(null)

export async function loginIM(appKey: string, userId: string, token: string) {
  const client = ChatClient.init({
    appKey,
    managers: [ChatManager, UserInfoManager],
  }) as unknown as SDK5ChatClient

  await client.login({ userId, token })
  // 登录成功后再赋值给 shallowRef，触发 Provider 自动装配
  chatClient.value = client
}

export async function logoutIM() {
  const current = chatClient.value
  // 1. 先置空 chatClient，触发 Provider 释放 Core、摘除监听并退出 RTC 频道
  chatClient.value = null
  // 2. 再断开 IM 连接
  await current?.logout()
}
```

> [!TIP] 与单群聊 Vue UIKit 共用连接
> 如果你的项目同时接入了环信 [单群聊 Vue UIKit](/guide/quickstart)，直接将单群聊 UIKit 已完成登录的 `ChatClient` 实例通过 `shallowRef` 传给 `<EasemobChatCallKitProvider>` 即可，**切勿为同一个账号初始化两个 `ChatClient` 重复登录**。

## 第 3 步：在根布局挂载 Provider 与通话 UI

在 `App.vue` 顶层挂载一次 `<EasemobChatCallKitProvider>`，并在其内部放置通话窗口与来电通知组件：

```vue
<!-- src/App.vue -->
<template>
  <EasemobChatCallKitProvider
    v-if="chatClient"
    :chat-client="chatClient"
    :get-user-info="getUserInfo"
    :get-group-info="getGroupInfo"
  >
    <!-- 你的业务主界面（子组件内可安全调用 useCallKit） -->
    <MainWorkspace />

    <!-- 通话 UI 组件：按通话状态自动显隐，请勿在外部包裹 v-if -->
    <EasemobChatSingleCall />
    <EasemobChatGroupCall :members="currentGroupMembers" />
    <InvitationNotification />
  </EasemobChatCallKitProvider>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import {
  EasemobChatCallKitProvider,
  EasemobChatSingleCall,
  EasemobChatGroupCall,
  InvitationNotification,
  type GroupMember,
  type UserInfoProvider,
  type GroupInfoProvider,
} from '@easemob-community/callkit-vue3-v5'
import { chatClient } from './im/client'
import MainWorkspace from './components/MainWorkspace.vue'

// 群聊通话中点击「邀请成员」面板时的数据源（仅 1v1 场景可不挂载 EasemobChatGroupCall）
const currentGroupMembers = ref<GroupMember[]>([])

// 批量补全用户昵称与头像（强烈建议接入业务自有用户接口或 UserInfoManager）
const getUserInfo: UserInfoProvider = async (userIds) => {
  return userIds.map(userId => ({
    userId,
    nickname: `用户 ${userId}`,
    avatarUrl: '',
  }))
}

const getGroupInfo: GroupInfoProvider = async (groupIds) => {
  return groupIds.map(groupId => ({
    groupId,
    groupName: `群组 ${groupId}`,
  }))
}
</script>
```

> [!WARNING]
> - `<EasemobChatSingleCall />`、`<EasemobChatGroupCall />` 和 `<InvitationNotification />` 均由内部通话事件**自动控制显示与隐藏**，请勿在外层手写 `v-if="isInCall"`。
> - `agoraAppId` Prop 为可选项：未传时会自动从环信服务端 `getRTCTokenInfo` 接口动态获取。

## 第 4 步：在子组件中发起通话

`<EasemobChatCallKitProvider>` 会在核心状态机与 `WebRtcService` 异步装配就绪后渲染默认插槽。因此在 **Provider 子树内的任意业务组件** 中调用 `useCallKit()` 即可发起通话：

```vue
<!-- src/components/CallToolbar.vue（位于 MainWorkspace 内部） -->
<template>
  <div class="call-toolbar">
    <button type="button" @click="startVideoCall">视频通话</button>
    <button type="button" @click="startAudioCall">语音通话</button>
  </div>
</template>

<script setup lang="ts">
import { useCallKit } from '@easemob-community/callkit-vue3-v5'

const props = defineProps<{ peerUserId: string }>()
const kit = useCallKit()

async function startVideoCall() {
  await kit.call({ targetUser: props.peerUserId, type: 'video' })
}

async function startAudioCall() {
  await kit.call({ targetUser: props.peerUserId, type: 'audio' })
}
</script>
```

## 双窗口联调验证

1. 启动本地开发服务，打开 **两个独立浏览器窗口**（或一个普通窗口 + 一个无痕窗口），分别登录账号 `alice` 和 `bob`。
2. 在 `alice` 窗口向 `bob` 发起视频通话，`alice` 自动弹出呼叫等待大窗，`bob` 右上角自动弹出 `<InvitationNotification />` 来电卡片并播放提示音。
3. `bob` 点击接听后，双方自动加入声网频道并建立实时音视频画面。
4. 若浏览器自动播放策略拦截了远端音频，通话窗口顶部会自动出现 **「恢复声音」** 提示条，点击一次即可恢复播放。

## 下一步

- 接入群聊多人通话、追加邀请、三级用户资料补全与设备切换：[发起与管理通话](/callkit/vue3/calling)
- 查阅所有通话 UI 组件的 Props 与插槽配置：[组件参考](/callkit/vue3/components)
- 查阅 `useCallKit`、`useCallKitEvents` 与状态快照签名：[Composables 与事件](/callkit/vue3/api)
