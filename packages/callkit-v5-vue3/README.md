# @easemob-community/callkit-vue3-v5

基于 **环信 IM SDK 5（Web）+ 声网 RTC** 的 Vue 3 音视频通话组件库。

- 信令、状态机与群会话由框架无关的 `@easemob-community/callkit-core-v5` 负责；
- 本包提供 Vue 3 组件、composables 与 RTC 适配层（`WebRtcService` / `WebRtcAdapter`）；
- UI 组件按通话状态自动显隐，业务无需手写 `v-if`。

> 与 SDK 4 版本的 `@easemob-community/callkit-vue3` 是两个独立包，API 不通用。

---

## 前置条件

- Vue 3.4+
- 已登录的 `easemob-websdk@5.x` ChatClient（且已注册 `ChatManager`）
- `agora-rtc-sdk-ng@^4.14`

```bash
pnpm add @easemob-community/callkit-vue3-v5 agora-rtc-sdk-ng
```

本地调试可用 tgz：

```bash
pnpm pack            # 在 packages/callkit-v5-vue3 下执行
pnpm add ./easemob-community-callkit-vue3-v5-0.3.1.tgz
```

### AI 辅助接入（Agent Skill）

本包内置了标准 Agent Skill（`callkit-vue3-v5-integration`），安装依赖后可在业务项目根目录一键同步到 AI 编程助手（Antigravity / Claude Code / Cursor / Codex / Qoder）：

```bash
# 默认安装到 .agents/skills/callkit-vue3-v5-integration
npx callkit-v5-skill

# 或指定目标目录（支持 --claude / --cursor / --qoder / --all / --target <dir>）
npx callkit-v5-skill --all
```

也可以在安装 npm 包前直接从仓库拉取该 Skill：

```bash
npx skills add Easemob-Community/easemob-uikit-callkit --skill callkit-vue3-v5-integration
```

---

## 快速开始

`main.ts` 引入样式：

```ts
import { createApp } from 'vue'
import App from './App.vue'
import '@easemob-community/callkit-vue3-v5/style.css'

createApp(App).mount('#app')
```

`App.vue` 挂载 Provider 与 UI：

```vue
<template>
  <EasemobChatCallKitProvider :chat-client="chatClient" :agora-app-id="agoraAppId">
    <!-- 单聊大窗 + 最小化小窗 -->
    <EasemobChatSingleCall />
    <!-- 群聊大窗（含最小化小窗） -->
    <EasemobChatGroupCall :members="groupMembers" />
    <!-- 被叫邀请弹窗 -->
    <InvitationNotification />
  </EasemobChatCallKitProvider>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import type { SDK5ChatClient } from '@easemob-community/callkit-vue3-v5'
import {
  EasemobChatCallKitProvider,
  EasemobChatSingleCall,
  EasemobChatGroupCall,
  InvitationNotification,
} from '@easemob-community/callkit-vue3-v5'

// 已登录、且注册了 ChatManager 的 SDK5 ChatClient
const chatClient = shallowRef<SDK5ChatClient | null>(/* client */ null)
const agoraAppId = '' // 不传则由 IM 服务端 getRTCToken 返回
// 可选：SDK5 未提供群成员查询接口，邀请面板依赖业务传入
const groupMembers = [{ userId: 'bob', nickname: 'Bob' }]
</script>
```

Provider 只负责装配 core / RTC / 铃声 / IM 监听；`chatClient` 置空（登出）时会自动销毁并停止 RTC，重新登录后自动重建。

---

## 发起与处理通话

`useCallKit` 必须在 Provider 子树内使用：

```ts
import { useCallKit } from '@easemob-community/callkit-vue3-v5'

const kit = useCallKit()

// 单聊
await kit.call({ targetUser: 'bob', type: 'video' })
await kit.accept()
await kit.reject()

// 群聊
await kit.groupCall({
  groupId: 'group-1',
  groupName: '产品讨论',
  participantIds: ['bob', 'carol'],
  callType: 'video',
})
await kit.inviteMoreParticipants(['dave'])

// 通用
kit.toggleAudio()
kit.toggleVideo()
await kit.hangup()
kit.getState() // { isGroup, isInCall, status, callId, callType, ... }
```

### useCallKit API

| 方法 | 说明 |
|---|---|
| `call(params)` | 发起单聊通话 |
| `groupCall(params)` | 发起群聊通话 |
| `inviteMoreParticipants(ids)` | 群通话中追加邀请 |
| `accept()` / `reject()` / `rejectBusy()` | 接听 / 拒绝 / 忙线拒绝 |
| `hangup(reason?)` | 挂断（群聊与单聊统一） |
| `cancel()` | 主叫取消 |
| `toggleAudio()` / `toggleVideo()` | 开关麦克风 / 摄像头（统一走 core 状态机） |
| `getDevices()` | 枚举摄像头/麦克风 |
| `switchCamera(deviceId)` / `switchMicrophone(deviceId)` | 切换设备 |
| `setUserInfo` / `setUserInfoMap` | 注入用户资料（昵称、头像） |
| `getState()` | 当前通话状态快照 |

### 设备切换

内置 `DeviceSelector` 已接入单聊与群聊控制栏（齿轮按钮）。也可以基于 `useMediaDevices()` 或上面三个设备 API 自建 UI。

---

## 组件

| 组件 | 说明 |
|---|---|
| `EasemobChatCallKitProvider` | 装配 core、RTC、铃声、IM 监听 |
| `EasemobChatSingleCall` | 单聊大窗 + 最小化小窗 |
| `EasemobChatGroupCall` | 群聊大窗（网格/主视频）与最小化小窗 |
| `InvitationNotification` | 被叫邀请弹窗（接听/拒绝） |
| `DeviceSelector` | 摄像头/麦克风选择弹层 |
| `EasemobChatMiniWindow` | 通用最小化窗口（可单独使用） |

### Provider props

| prop | 类型 | 说明 |
|---|---|---|
| `chatClient` | `SDK5ChatClient` | 必传，已登录且注册 ChatManager |
| `agoraAppId` | `string` | 可选，运行期变更会同步到 RTC 服务 |
| `agoraClient` | `any` | 可选，注入已有 Agora Client；运行期替换会在空闲时生效、通话中挂断后生效 |
| `initConfig` | `CallKitV5InitConfig` | 超时、铃声等初始化配置 |
| `getUserInfo` / `getGroupInfo` | 函数 | 覆盖默认资料查询 |
| `isMiniCore` | `boolean` | miniCore 兼容模式 |

---

## 事件

- `useCallKitEvents()`：订阅通话开始/结束等业务事件，返回退订函数，组件卸载时调用即可；
- `callKitEventBus`：底层事件总线，适合非组件上下文。

```ts
import { useCallKitEvents } from '@easemob-community/callkit-vue3-v5'

const events = useCallKitEvents()
const off = events.onCallEnded((payload) => console.log('通话结束', payload))

// 组件卸载时
off()
```

---

## 本地调试

```bash
pnpm dev        # playground（源码模式）
pnpm dev:dist   # playground（dist 模式，验证打包产物）
pnpm test       # vitest
pnpm build      # 构建 dist 与声明文件
```

`playground/` 提供双账号登录、单聊/群聊信令面板与真实 RTC 通话入口。

---

## 本地诊断日志

Playground 默认开启记录。复现问题后，在同一浏览器、同一站点点击「导出日志」下载 .log 文件，退出登录或刷新后仍可导出。排查完成后可点击「清空日志」。

业务项目默认关闭持久化。在挂载 Provider 前开启，导出和清空可绑定到业务按钮。

```ts
import { callKitLogs } from '@easemob-community/callkit-vue3-v5'

callKitLogs.setEnabled(true)

async function downloadLogs() {
  try {
    if (!(await callKitLogs.download())) console.info('暂无日志')
  } catch (error) {
    console.warn('无法导出本地日志', error)
  }
}
```

- `await callKitLogs.exportText()` 返回按写入顺序排列的文本，时间为 UTC。`setEnabled(false)` 停止新增记录，`await callKitLogs.clear()` 删除同源所有账号的历史记录。
- 记录经 CallKit 日志器输出的内容，默认 INFO 及以上。排查信令收发时可在复现前给 Provider 设置 `:init-config="{ debug: true }"`，调试模式也会增加控制台输出。直接使用 `createCallKitV5` 时需传入包导出的 `logger` 以收集 core 日志。
- IndexedDB 保留最近 3000 条，不自动上传。写入失败会暂停本地记录，控制台仍可用。日志仅保留选定的对象字段，并遮盖常见凭据格式。自由文本、用户 ID 和通话 ID 仍可能包含敏感信息，分享前请检查。

## 已知限制

- IM SDK 5 的 ChatClient 未提供群成员查询接口，`EasemobChatGroupCall` 的成员列表需通过 `members` prop 传入（邀请面板依赖它）。
- 浏览器 autoplay 策略可能拦截远端音频，UI 会展示「恢复声音」提示，需要一次用户手势。
- 群聊最小化窗口只展示时长与人数，不渲染视频预览。
- 页面切后台、弱网重连依赖声网 SDK 默认行为，本包未做额外媒体降级策略。
