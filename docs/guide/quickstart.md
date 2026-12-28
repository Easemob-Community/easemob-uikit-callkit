# 快速开始（Vue 3 Web）

在 Vue 3 网页里安装 CallKit，登录环信 IM 后挂载通话窗口。完成后，就可以在页面按钮里发起通话，并在同一页面接听来电。

::: tip 移动端 App 接入入口
- 若宿主工程为 **uni-app x（`.uvue` / Vapor 蒸汽模式）**，请阅读 [uni-app x 接入](./quickstart-uniapp-x)。
- 若宿主工程为 **传统 uni-app（Vue 3 + `.nvue`）**，请阅读 [传统 uni-app 接入](./quickstart-uniapp)。
:::

如果应用已经登录环信 IM，可以[复用当前 ChatClient](./advanced#复用宿主已有-chatclient)。从新的 Web 项目开始时，按下面的步骤安装、登录和打开通话窗口。

## 环境要求

- Vue `^3.4.0`
- 环信 IM SDK `easemob-websdk` `>=5.0.0 <6.0.0`
- 声网 WebRTC SDK `agora-rtc-sdk-ng` `^4.14.0`
- 使用 HTTPS 或 localhost，允许浏览器访问麦克风和摄像头。
- 准备同一 AppKey 下的两个用户 ID 和各自的登录 Token。已有 IM 连接时，请先看[选择接入方式](./integration)。

## 安装

::: code-group

```bash [pnpm]
pnpm add @easemob-community/callkit-vue3-v5 easemob-websdk@5 agora-rtc-sdk-ng@4
```

```bash [npm]
npm install @easemob-community/callkit-vue3-v5 easemob-websdk@5 agora-rtc-sdk-ng@4
```

:::

::: info 依赖说明
- **基础依赖**：`vue`、`easemob-websdk` 与 `agora-rtc-sdk-ng` 由宿主提供。声网 SDK 在包声明中为可选依赖，本例使用默认 Web RTC 实现，需要安装。
- **内部核心**：`@easemob-community/callkit-core-v5` 是 `callkit-vue3-v5` 的普通依赖，会随包自动安装，业务代码无需单独安装，常用组件、Composables 与常量一律从 `@easemob-community/callkit-vue3-v5` 导入。
:::

> [!IMPORTANT]
> **组件样式需要单独引入**：构建产物将 CSS 提取为独立文件（子路径 `@easemob-community/callkit-vue3-v5/style.css`），入口 JS 不会自动注入样式，请在应用入口处加一行 `import '@easemob-community/callkit-vue3-v5/style.css'`。

## 引入样式

在应用入口文件中引入全局样式：

```ts
// main.ts
import { createApp } from 'vue'
import '@easemob-community/callkit-vue3-v5/style.css'
import App from './App.vue'

createApp(App).mount('#app')
```

## 初始化与登录 IM

`EasemobChatCallKitProvider` 接收一个已完成登录的 `SDK5ChatClient` 实例。初始化时需遵守两条规则：

1. **必须注册 `ChatManager`**：通话信令依赖 `ChatManager` 收发消息（若使用环信用户属性查询昵称头像，可同时注册 `UserInfoManager`）。
2. **必须用 `shallowRef`（或 `markRaw`）持有实例**：`ChatClient` 含只读属性与内部私有状态，严禁使用深层响应式的 `ref()` 或 `reactive()` 包装。

```ts
// src/im/client.ts
import { nextTick, shallowRef } from 'vue'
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
  chatClient.value = client
}

export async function logoutIM() {
  const current = chatClient.value
  // 先置空 chatClient 触发 Provider 销毁状态机并离开 RTC 频道，再调用 logout
  chatClient.value = null
  await nextTick()
  await current?.logout()
}
```

> 若项目已接入 [单群聊 UIKit](/guide/quickstart)，直接将单群聊 UIKit 已登录的 `ChatClient` 通过 `shallowRef` 传给 `EasemobChatCallKitProvider` 即可，切勿为同一账号重复初始化第二个客户端。

## 挂载 Provider 与通话容器

在根组件 `App.vue` 中放置一次 `EasemobChatCallKitProvider`，并将通话窗口和来电通知放在里面。这样在应用内切换路由时，仍可接听来电。

下面两个文件放在 `src/` 下。分别在两个浏览器窗口输入各自的测试账号和 Token。示例只在内存中使用 Token，正式项目请接入自己的登录流程。

```vue
<!-- App.vue -->
<script setup lang="ts">
import { ref } from 'vue'
import {
  EasemobChatCallKitProvider,
  EasemobChatSingleCall,
  InvitationNotification,
} from '@easemob-community/callkit-vue3-v5'
import { chatClient, loginIM, logoutIM } from './im/client'
import CallButtons from './CallButtons.vue'

const appKey = ref('')
const userId = ref('')
const token = ref('')
const pending = ref(false)
const error = ref('')

async function login() {
  pending.value = true
  error.value = ''
  try {
    await loginIM(appKey.value, userId.value, token.value)
    token.value = ''
  } catch (err) {
    error.value = err instanceof Error ? err.message : '登录失败'
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <form v-if="!chatClient" @submit.prevent="login">
    <input v-model.trim="appKey" required placeholder="AppKey" />
    <input v-model.trim="userId" required placeholder="我的用户 ID" />
    <input v-model.trim="token" required type="password" placeholder="用户 Token" />
    <button :disabled="pending">登录</button>
    <p role="alert">{{ error }}</p>
  </form>
  <EasemobChatCallKitProvider v-else :chat-client="chatClient">
    <CallButtons />
    <EasemobChatSingleCall />
    <InvitationNotification />
    <button @click="logoutIM">退出 {{ userId }}</button>
  </EasemobChatCallKitProvider>
</template>
```

## 发起通话

在 Provider 的子组件内调用 `useCallKit()`。填写另一个窗口的用户 ID，点击语音或视频按钮。拨号请求完成后，等待对方接听。

```vue
<!-- CallButtons.vue -->
<script setup lang="ts">
import { ref } from 'vue'
import { useCallKit } from '@easemob-community/callkit-vue3-v5'

const kit = useCallKit()
const peer = ref('')
const error = ref('')

async function dial(type: 'audio' | 'video') {
  error.value = ''
  try {
    await kit.call({ targetUser: peer.value, type })
  } catch (err) {
    error.value = err instanceof Error ? err.message : '呼叫失败'
  }
}
</script>

<template>
  <input v-model.trim="peer" placeholder="对方的用户 ID" />
  <button :disabled="!peer" @click="dial('audio')">语音通话</button>
  <button :disabled="!peer" @click="dial('video')">视频通话</button>
  <p role="alert">{{ error }}</p>
</template>
```

被叫窗口应显示[来电通知](../components/invitation-notification)。接听后双方都能看到通话窗口，挂断后可以反向拨打。若来电或媒体异常，请参考[双端联调与排错](./integration#常见问题)。

本例只挂载单聊窗口。接入群聊时，在同一 Provider 内增加 [EasemobChatGroupCall](../components/group-call)，共用已有来电通知。

## 下一步

- 阅读 [单聊与群聊通话](./calling) 了解群成员邀请、三级资料补全与聊天话单落库
- 浏览 [Provider 全局配置](../components/provider) 查看初始化参数与日志级别
- 查阅 [`useCallKit`](../api/composables/use-callkit) 与 [`useCallKitEvents`](../api/composables/use-callkit-events) API 明细
