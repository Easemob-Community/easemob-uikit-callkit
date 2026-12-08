---
name: callkit-vue3-v5-integration
description: >-
  在 Vue 3 Web 项目中接入 @easemob-community/callkit-vue3-v5（基于环信 IM SDK 5 easemob-websdk@5.x 与声网 RTC 的单聊/群聊音视频通话组件库）。
  当用户需要集成环信音视频通话、挂载 EasemobChatCallKitProvider、使用 useCallKit 发起或控制单聊/群聊、配置通话昵称头像、监听通话结束话单或排查 SDK 5 通话问题时激活此 skill。
---

# `@easemob-community/callkit-vue3-v5` 接入指南

本 Skill 用于指导在 **Vue 3 + 环信 IM SDK 5（`easemob-websdk@5.x`）** 项目中快速、零踩坑地接入单聊与群聊音视频通话能力。

> **版本边界警告**：本包仅支持 `easemob-websdk >=5.0.0 <6.0.0`，与面向 SDK 4 的 `@easemob-community/callkit-vue3` 是两个独立包，API 不通用。

---

## Step 0：接入前环境体检（必做）

修改业务代码前，先读取宿主项目的 `package.json` 与入口文件，核查以下 3 项：

1. **检查 IM SDK 版本**：
   - 若宿主使用的是 `easemob-websdk@4.x`：**立即停止**接入本包，提示用户应使用 SDK 4 版 `@easemob-community/callkit-vue3`，或先将 IM SDK 升级至 `5.x`。
   - 若未安装或已使用 `5.x`：确保满足 `vue@^3.4.0`、`easemob-websdk@>=5.0.0 <6.0.0`、`agora-rtc-sdk-ng@^4.14.0`。
2. **确认通话场景范围**（若用户未说明，简要询问或按现有页面结构判断）：
   - **仅 1v1 单聊**：只需挂载 `<EasemobChatSingleCall />` + `<InvitationNotification />`。
   - **单聊 + 多人群聊**：额外挂载 `<EasemobChatGroupCall :members="groupMembers" />`，并准备群成员列表数据源。
3. **检查用户资料来源**：确认头像昵称来自业务自有接口/Store，还是环信 `UserInfoManager`。

---

## Step 1 ~ 5：标准五步接入工作流

### Step 1：安装依赖并引入全局样式

```bash
pnpm add @easemob-community/callkit-vue3-v5 easemob-websdk agora-rtc-sdk-ng
```

在应用入口（如 `src/main.ts`）引入组件库样式（**不可遗漏**）：

```ts
import '@easemob-community/callkit-vue3-v5/style.css'
```

### Step 2：使用 `shallowRef` 初始化并登录 SDK 5 `ChatClient`

- **必须**在 `ChatClient.init` 的 `managers` 中注册 `ChatManager`（若使用环信用户属性则同时注册 `UserInfoManager`）。
- **必须**用 `shallowRef`（或 `markRaw`）持有 `ChatClient` 实例，**严禁用 `ref()` 或 `reactive()`**（SDK 5 `ChatClient` 含不可配置只读属性与私有状态，深度 Proxy 会报错并破坏 `this` 绑定）。

```ts
import { shallowRef } from 'vue'
import { ChatClient } from 'easemob-websdk'
import { ChatManager } from 'easemob-websdk/managers/chat'
import { UserInfoManager } from 'easemob-websdk/managers/user-info'
import type { SDK5ChatClient } from '@easemob-community/callkit-vue3-v5'

const chatClient = shallowRef<SDK5ChatClient | null>(null)

async function loginIM(appKey: string, userId: string, token: string) {
  const client = ChatClient.init({
    appKey,
    managers: [ChatManager, UserInfoManager],
  }) as unknown as SDK5ChatClient

  await client.login({ userId, token })
  // 登录成功后再赋值给 shallowRef，触发 Provider 装配
  chatClient.value = client
}
```

### Step 3：在根布局挂载 `EasemobChatCallKitProvider` 与自动显隐 UI

- `agoraAppId` 可选：不传时由环信服务端 `getRTCTokenInfo` 动态下发。
- 通话窗口组件按内部状态**自动显隐**，**禁止**在它们外层手写 `v-if="isInCall"`。
- **强烈建议**显式传入 `:get-user-info`（见 Step 5），避免来电弹窗与通话界面只显示裸 `userId`。

```vue
<template>
  <EasemobChatCallKitProvider
    v-if="chatClient"
    :chat-client="chatClient"
    :get-user-info="getUserInfo"
    :get-group-info="getGroupInfo"
  >
    <!-- 业务主界面（内部子组件可安全调用 useCallKit） -->
    <MainWorkspace />

    <!-- 通话 UI：自动显隐，请勿包裹 v-if -->
    <EasemobChatSingleCall />
    <EasemobChatGroupCall :members="currentGroupMembers" />
    <InvitationNotification />
  </EasemobChatCallKitProvider>
</template>
```

### Step 4：在 Provider **子组件**中调用 `useCallKit()` 发起与控制通话

`EasemobChatCallKitProvider` 会在 `core` 与 `WebRtcService` 异步装配完成后才渲染默认插槽。因此调用 `useCallKit()` 的业务代码**必须位于 Provider 子树组件内**，不能在挂载 Provider 的同一层组件立即发起呼叫。

```ts
import { onUnmounted } from 'vue'
import { useCallKit, useCallKitEvents } from '@easemob-community/callkit-vue3-v5'

const kit = useCallKit()
const events = useCallKitEvents()

// 1. 发起 1v1 视频或语音通话
await kit.call({ targetUser: 'bob', type: 'video' })

// 2. 发起群聊通话 & 通话中追加成员
await kit.groupCall({
  groupId: 'group-1001',
  groupName: '产品周会',
  participantIds: ['bob', 'carol'],
  callType: 'video',
})
await kit.inviteMoreParticipants(['dave'])

// 3. 媒体开关（统一走 core 状态机，禁止绕过）与挂断
kit.toggleAudio()
kit.toggleVideo()
await kit.hangup()

// 4. 监听通话结束（例如插入本地聊天话单消息），组件卸载时退订
const offEnded = events.onCallEnded((payload) => {
  console.log('通话结束:', payload)
})
onUnmounted(() => offEnded())
```

### Step 5：配置资料补全与安全登出顺序

1. **配置 `:get-user-info`（SDK 5 必看）**：
   Provider 默认兜底方法兼容旧版签名，在 SDK 5 下**务必**传入自定义 `:get-user-info`（调业务用户接口或 `client.userInfoManager.getUserInfoByAttribute`），或在登录后用 `kit.setUserInfo(myUserId, { nickname, avatarURL })` 注入本人及对端资料。详见 [群聊与资料配置指南](./references/group-and-profile.md)。
2. **安全登出顺序（先置空 `chatClient`，再 `logout`）**：
   ```ts
   async function logoutIM() {
     const current = chatClient.value
     // 1. 先置空或卸载 Provider，触发内部 dispose core、摘除 IM 监听并退出 RTC 频道
     chatClient.value = null
     // 2. 再断开 IM SDK 连接
     await current?.logout()
   }
   ```

---

## 强制红线清单（Anti-Patterns）

生成或审查代码时，必须逐条核对以下禁令：

- **NEVER** 用 `ref()` / `reactive()` 包装 `SDK5ChatClient` → **MUST** 使用 `shallowRef` 或 `markRaw`。
- **NEVER** 漏注册 `ChatManager` → `ChatClient.init({ appKey, managers: [ChatManager] })` 是信令收发前提。
- **NEVER** 在 `EasemobChatCallKitProvider` 外部或同级顶层调用 `useCallKit().call()` → **MUST** 在 Provider 子组件内调用。
- **NEVER** 给 `<EasemobChatSingleCall />`、`<EasemobChatGroupCall />`、`<InvitationNotification />` 外层套 `v-if="inCall"` → 它们由内部事件自动控制显隐。
- **NEVER** 混淆头像字段大小写：
  - `kit.setUserInfo` / `setUserInfoMap` / `callerInfo` 的 `UserInfo` 类型使用 **`avatarURL`**（大写 `URL`）；
  - `:get-user-info` 返回值与群聊 `:members`（`GroupMember[]`）使用 **`avatarUrl`**（驼峰 `Url`）。
- **NEVER** 绕过 `kit.toggleAudio()` / `kit.toggleVideo()` 直接调声网 Client 的 `join` / `leave` / `publish`。
- **NEVER** 在 `chatClient` 仍挂载在 Provider 上时直接销毁底层连接而不置空 `chatClient`。

---

## Step 6：接入验收步骤

完成代码编写后，按以下顺序自检：

1. 执行宿主项目的类型检查（如 `npx vue-tsc --noEmit --skipLibCheck`）或构建命令，确认零类型报错。
2. 核对入口文件是否已引入 `@easemob-community/callkit-vue3-v5/style.css`。
3. 核对群聊场景下 `<EasemobChatGroupCall :members="..." />` 已传入当前群成员列表（否则通话中点击「邀请成员」面板为空）。
4. 提示开发者测试方式：打开**两个独立浏览器窗口**登录不同 `userId` 互拨；若浏览器拦截自动播放导致远端无声，点击通话界面顶部的「恢复声音」提示条即可恢复。

---

## 进阶参考与代码模板（按需读取）

- **完整 Props / Composable / 事件签名速查**：[references/api-reference.md](./references/api-reference.md)
- **群聊成员接入与三级用户/群组资料补全详解**：[references/group-and-profile.md](./references/group-and-profile.md)
- **常见报错与疑难问题排查手册**：[references/troubleshooting.md](./references/troubleshooting.md)
- **最小单聊接入完整代码模板**：[examples/single-call-minimal.md](./examples/single-call-minimal.md)
- **单聊 + 群聊 + 资料 + 话单事件完整代码模板**：[examples/full-integration.md](./examples/full-integration.md)
