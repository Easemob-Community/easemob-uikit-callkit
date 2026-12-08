# MiniWindow 最小化窗口

通用可拖拽最小化悬浮小窗（`EasemobChatMiniWindow`），用于在用户收起通话大窗继续浏览聊天页面时保持通话状态可见并提供快速还原与挂断入口。

## 使用方式

`EasemobChatSingleCall` 与 `EasemobChatGroupCall` 已在内部集成了最小化窗口切换，常规接入无需单独引入。在业务自建通话容器时可独立复用：

```vue
<script setup lang="ts">
import { EasemobChatMiniWindow, useCallKit } from '@easemob-community/callkit-vue3-v5'

const kit = useCallKit()

function handleExpand() {
  // 还原自定义大窗
}

async function handleClose() {
  await kit.hangup()
}
</script>

<template>
  <EasemobChatMiniWindow @expand="handleExpand" @close="handleClose" />
</template>
```

## API

### Events

| 事件名 | 参数 | 说明 |
| --- | --- | --- |
| `expand` | `()` | 用户点击展开/还原大窗按钮时触发 |
| `close` | `()` | 用户点击小窗上的挂断关闭按钮时触发 |
