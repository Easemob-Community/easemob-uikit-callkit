# InvitationNotification 来电通知

被叫来电振铃通知卡片（`InvitationNotification`），浮动于浏览器视口右上角，自动识别单聊语音、单聊视频与群聊多人邀请，展示主叫（或群组）头像昵称并提供一键接听与拒绝操作。

## 使用方式

无需传入任何 Props，直接放置在 `EasemobChatCallKitProvider` 内部即可自动监听 `incomingCall` 事件工作：

```vue
<script setup lang="ts">
import {
  EasemobChatCallKitProvider,
  EasemobChatGroupCall,
  EasemobChatSingleCall,
  InvitationNotification,
} from '@easemob-community/callkit-vue3-v5'
</script>

<template>
  <EasemobChatCallKitProvider :chat-client="chatClient" :get-user-info="getUserInfo">
    <EasemobChatSingleCall />
    <EasemobChatGroupCall :members="groupMembers" />
    <InvitationNotification />
  </EasemobChatCallKitProvider>
</template>
```

## 交互行为

- **资料即时渲染**：优先展示主叫信令随包携带的 `callerInfo` 昵称与头像；若主叫未携带，则自动触发 Provider 的 `:get-user-info` / `:get-group-info` 异步补全并无感刷新卡片。
- **状态联动关闭**：当用户点击「接听」（转入 `EasemobChatSingleCall` 或 `EasemobChatGroupCall` 大窗）、点击「拒绝」、主叫主动取消或达到 `inviteTimeout` 超时后，通知卡片自动关闭并停止来电铃音。

## 使用建议

| ✅ Do | ❌ Don't |
| --- | --- |
| 全局只挂载一个 `<InvitationNotification />` 实例 | 在多个路由子页面重复挂载导致来电弹出多张重叠卡片 |
| 如需完全自绘来电横幅，可不挂载本组件并改用 `useCallKitEvents` + `useCallKit().accept()` | 同时挂载本组件与自绘弹窗且两边重复触发 `accept()` |

## API

该组件为纯上下文驱动的零配置组件，无外部 Props 与 Events。
