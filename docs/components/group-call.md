# GroupCall 群聊窗口

多人音视频群聊通话窗口（`EasemobChatGroupCall`，同时导出兼容别名 `EasemobChatMultiCall`），支持多人视频等分宫格（`VideoGrid`）与主讲人放大布局（`MainVideoLayout`）切换、通话中追加邀请成员抽屉以及最小化悬浮计时条。

## 使用方式

以下示例沿用[快速开始](../guide/quickstart#初始化与登录-im)中的登录模块。

组件放置在 `EasemobChatCallKitProvider` 内部，建议绑定当前活跃群组的 `:members` 列表以支持通话中继续邀请未入会成员：

```vue
<script setup lang="ts">
import { ref } from 'vue'
import {
  EasemobChatCallKitProvider,
  EasemobChatGroupCall,
  InvitationNotification,
  type GroupMember,
} from '@easemob-community/callkit-vue3-v5'
import { chatClient } from './im/client'

const activeGroupMembers = ref<GroupMember[]>([
  { userId: 'alice', nickname: 'Alice', avatarUrl: 'https://example.com/a.png' },
  { userId: 'bob', nickname: 'Bob', avatarUrl: 'https://example.com/b.png' },
])
</script>

<template>
  <EasemobChatCallKitProvider v-if="chatClient" :chat-client="chatClient">
    <EasemobChatGroupCall
      :members="activeGroupMembers"
    />
    <InvitationNotification />
  </EasemobChatCallKitProvider>
</template>
```

## 关键交互特性

- **双布局切换**：默认采用自适应人数的等分宫格布局；点击任意成员画面或顶部布局切换按钮可进入「主讲大画面 + 缩略条」模式。
- **通话中追加邀请**：点击顶部「邀请成员」按钮会弹出成员多选面板，自动从 `:members` Prop 中剔除已在通话中或正在振铃的成员，确认后触发 `inviteMoreParticipants`。
- **低开销最小化**：群聊收起为最小化小窗时，仅展示实时通话时长与当前在会人数，不渲染多路缩略视频流以降低浏览器解码负载。

## 使用建议

| ✅ Do | ❌ Don't |
| --- | --- |
| 传入当前群的 `:members`（头像字段名为 `avatarUrl`） | 混淆 `GroupMember.avatarUrl` 与 `UserInfo.avatarURL` 的大小写 |
| 被叫接听群聊时监听 `groupCallAccepted` 动态加载该群 `members` | 只在主叫发起前赋值 `members`，导致被叫入会后邀请面板为空 |
| 交由组件内部群聊事件自动显隐 | 在外层包裹 `v-if` 手动销毁正在推流的群聊容器 |

## API

### Props

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `members` | `GroupMember[]` | `[]` | 群成员数组 `Array<{ userId: string; nickname?: string; avatarUrl?: string }>`，供追加邀请抽屉使用 |
| `groupId` | `string` | `undefined` | 群组 ID；不传时自动从当前群通话状态读取 |
| `groupName` | `string` | `undefined` | 群组展示名称；不传时优先读取 `:get-group-info` 缓存 |
