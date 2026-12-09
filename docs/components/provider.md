# Provider 全局配置（EasemobChatCallKitProvider）

`EasemobChatCallKitProvider` 是 Web 端音视频 CallKit（`@easemob-community/callkit-vue3-v5`）的**顶级上下文组件**：所有通话窗口组件（单聊大窗、群聊大窗、来电弹窗）以及调用 `useCallKit()` 的业务组件都必须在它内部渲染。它负责：

- **信令核心与媒体装配**：初始化 `@easemob-community/callkit-core-v5`、`WebRtcService` 与 IM 消息监听管线
- **连接生命周期热响应**：当 `:chat-client` 置空（登出）时自动释放 Core、摘除监听并离开声网频道；切换新账号实例后自动重建
- **全局行为配置（initConfig）**：统一控制呼叫无应答超时、WebAudio 合成铃音、窗口拖拽与日志级别
- **资料数据源接管**：通过 `:get-user-info` 与 `:get-group-info` 批量补全用户昵称头像与群组信息
- **声网客户端共享**：支持通过 `:agora-client` 注入业务已有的声网实例，与业务共享频道生命周期

## 功能范围总览

| 能力域 | 相关配置 |
| --- | --- |
| IM 连接绑定 | `chatClient`（必传，`shallowRef` 包装的已登录 `SDK5ChatClient`）、`isMiniCore` |
| 声网媒体接入 | `agoraAppId`（可选，默认由 `getRTCTokenInfo` 动态返回）、`agoraClient`（外部实例注入） |
| 窗口与振铃行为 | `initConfig.draggable`、`initConfig.enableRingtone`、`initConfig.inviteTimeout`、`initConfig.resizable` |
| 资料数据源 | `getUserInfo`（批量用户昵称/头像）、`getGroupInfo`（批量群名/群头像） |
| 调试与日志 | `initConfig.debug`、`initConfig.logLevel`（`LogLevel.ERROR` ~ `LogLevel.VERBOSE`） |

## 最小接入

组件从 `@easemob-community/callkit-vue3-v5` 导出，在应用根组件中包裹一次即可：

```vue
<script setup lang="ts">
import {
  EasemobChatCallKitProvider,
  EasemobChatSingleCall,
  InvitationNotification,
} from '@easemob-community/callkit-vue3-v5'
import { chatClient } from './im/client'
</script>

<template>
  <EasemobChatCallKitProvider v-if="chatClient" :chat-client="chatClient">
    <MainWorkspace />
    <EasemobChatSingleCall />
    <InvitationNotification />
  </EasemobChatCallKitProvider>
</template>
```

::: tip 插槽异步就绪机制
`EasemobChatCallKitProvider` 会在内部 `CallKitCore` 与 `WebRtcService` 装配就绪后渲染默认插槽，因此放在默认插槽内的业务子组件挂载时即可安全调用 `useCallKit()`，无需额外判空等待。
:::

## 常见配置

### 资料数据源接管（getUserInfo / getGroupInfo）

当通话缓存中缺失对端或群成员资料时，Provider 会自动合并用户 ID 批量调用 `:get-user-info`（内置账号代际保护，切换账号前的在途响应会被自动丢弃）：

```vue
<script setup lang="ts">
import type { GroupInfoProvider, UserInfoProvider } from '@easemob-community/callkit-vue3-v5'

const getUserInfo: UserInfoProvider = async (userIds) => {
  const res = await fetch('/api/users/batch', {
    method: 'POST',
    body: JSON.stringify({ userIds }),
  })
  return res.json() // Array<{ userId, nickname?, avatarUrl? }>
}

const getGroupInfo: GroupInfoProvider = async (groupIds) => {
  const res = await fetch('/api/groups/batch', {
    method: 'POST',
    body: JSON.stringify({ groupIds }),
  })
  return res.json() // Array<{ groupId, groupName?, groupAvatar? }>
}
</script>

<template>
  <EasemobChatCallKitProvider
    :chat-client="chatClient"
    :get-user-info="getUserInfo"
    :get-group-info="getGroupInfo"
  >
    <EasemobChatSingleCall />
    <InvitationNotification />
  </EasemobChatCallKitProvider>
</template>
```

### 日志级别与超时配置（initConfig）

`initConfig.logLevel` 会同时控制 Vue UI 层与 `callkit-core-v5` 的日志输出：

```vue
<script setup lang="ts">
import { EasemobChatCallKitProvider, LogLevel } from '@easemob-community/callkit-vue3-v5'
</script>

<template>
  <EasemobChatCallKitProvider
    :chat-client="chatClient"
    :init-config="{
      logLevel: LogLevel.INFO,
      inviteTimeout: 30000,
      enableRingtone: true,
      draggable: true,
    }"
  >
    <EasemobChatSingleCall />
    <InvitationNotification />
  </EasemobChatCallKitProvider>
</template>
```

### 外部声网实例注入（agoraClient）

若业务需自行创建并监听自定义 Agora Client 插件，可通过 `:agora-client` 注入。空闲态下变更立即生效；通话进行中替换会暂存至当前通话挂断后切换：

```vue
<EasemobChatCallKitProvider
  :chat-client="chatClient"
  :agora-app-id="agoraAppId"
  :agora-client="customAgoraClient"
>
  <EasemobChatSingleCall />
</EasemobChatCallKitProvider>
```

## 使用建议

| ✅ Do | ❌ Don't |
| --- | --- |
| 使用 `shallowRef` 或 `markRaw` 持有传入的 `chatClient` | 用深层响应式的 `ref()` 或 `reactive()` 包装 `ChatClient` |
| 在 Provider **内部子组件**中调用 `useCallKit()` | 在挂载 Provider 的同一层组件顶层立即调用 `useCallKit().call()` |
| 登出时先将 `chatClient.value = null` 再调 `client.logout()` | 在 Provider 仍挂载活跃会话时直接销毁底层 IM 连接 |
| 配置 `:get-user-info` 或登录时调用 `setUserInfo` 注入本人资料 | 不配置任何资料源导致来电卡片直接展示裸 `userId` |

## API

### Props

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `chatClient` | `SDK5ChatClient` | — | **必传**。已登录且注册了 `ChatManager` 的 `easemob-websdk` `5.x` 实例 |
| `agoraAppId` | `string` | `undefined` | 声网 App ID；不传时由环信服务端 `getRTCTokenInfo` 动态下发 |
| `agoraClient` | `any` | `undefined` | 外部注入的 Agora RTC Client 实例 |
| `initConfig` | `CallKitV5InitConfig` | `{}` | 全局行为配置（`debug` / `logLevel` / `enableRingtone` / `draggable` / `resizable` / `inviteTimeout`） |
| `getUserInfo` | `UserInfoProvider` | `undefined` | 批量异步查询用户昵称与头像（返回项头像字段为 `avatarUrl`） |
| `getGroupInfo` | `GroupInfoProvider` | `undefined` | 批量异步查询群名称与群头像 |
| `isMiniCore` | `boolean` | `false` | 精简 SDK 模式兼容标记 |
