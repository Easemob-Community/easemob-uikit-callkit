# SingleCall 单聊窗口

1v1 一对一音视频通话悬浮窗口（`EasemobChatSingleCall`），内置呼叫等待态、大小视频画面切换、麦克风/摄像头开关、外设选择弹层、可拖拽最小化小窗以及浏览器自动播放受阻时的「恢复声音」提示条。

## 使用方式

以下示例沿用[快速开始](../guide/quickstart#初始化与登录-im)中的登录模块。

组件以 `EasemobChatSingleCall` 为名从 `@easemob-community/callkit-vue3-v5` 导出，直接放置在 `EasemobChatCallKitProvider` 内部即可：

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
    <EasemobChatSingleCall background-image="/images/call-backdrop.png" />
    <InvitationNotification />
  </EasemobChatCallKitProvider>
</template>
```

## 自动显隐机制

`EasemobChatSingleCall` 根据 `SingleCallStore` 的会话阶段自动控制挂载与隐藏：

- **主叫外呼时**：调用 `useCallKit().call()` 后立即弹出大窗，展示被叫头像昵称与本地视频预览。
- **被叫振铃时**：大窗**保持隐藏**，由右上角 [`InvitationNotification`](./invitation-notification) 展示轻量接听/拒绝卡片，不打断用户当前页面操作。
- **双方接通后**：自动展开通话大窗并开始计时；点击最小化按钮后自动切换为悬浮小窗。
- **挂断或超时后**：自动卸载窗口 DOM 并停止提示音。

## 使用建议

| ✅ Do | ❌ Don't |
| --- | --- |
| 将 `<EasemobChatSingleCall />` 常驻放置在 `Provider` 内部 | 在组件外层手写 `v-if="isInCall"` 破坏自动显隐与退出清理 |
| 与 `<InvitationNotification />` 成对挂载以完整覆盖主被叫交互 | 漏挂载 `InvitationNotification` 导致被叫收不到接听入口 |
| 语音通话需要品牌背景时传入 `background-image` | 通过强行覆盖内部 `.video-container` 定位样式修改窗口尺寸 |

## API

### Props

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `targetUser` | `string` | `undefined` | 对端用户 ID；默认自动从 Core 当前会话状态推断 |
| `type` | `'audio' \| 'video'` | `undefined` | 通话媒体类型；默认自动从 Core 当前会话状态读取 |
| `backgroundImage` | `string` | `undefined` | 语音通话或视频等待接通阶段的自定义背景图 URL |
| `enableRingtone` | `boolean` | `true` | 是否允许该窗口在主叫呼叫阶段播放等待提示音 |

### Events

| 事件名 | 参数 | 说明 |
| --- | --- | --- |
| `callStarted` | `()` | 双端成功建立连接并开始通话计时时触发 |
| `callEnded` | `()` | 通话正常或异常结束时触发 |
| `callCanceled` | `()` | 通话在接通前由主叫取消时触发 |
