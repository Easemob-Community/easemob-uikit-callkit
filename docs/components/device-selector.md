# DeviceSelector 设备选择

音视频输入设备选择弹层（`DeviceSelector`），用于枚举并切换当前浏览器可用的摄像头与麦克风设备，支持热插拔实时刷新。

## 使用方式

`EasemobChatSingleCall` 与 `EasemobChatGroupCall` 的底部控制栏「设置（齿轮）」按钮**已内置集成**该组件，常规接入无需手动挂载。当业务自绘控制栏时可独立引入使用：

```vue
<script setup lang="ts">
import { DeviceSelector } from '@easemob-community/callkit-vue3-v5'
</script>

<template>
  <EasemobChatCallKitProvider :chat-client="chatClient">
    <DeviceSelector />
  </EasemobChatCallKitProvider>
</template>
```

## 使用建议

| ✅ Do | ❌ Don't |
| --- | --- |
| 使用内置单聊/群聊窗口时直接利用底部控制栏自带的设备切换入口 | 在未获得浏览器媒体权限前期望拿到完整的设备硬件名称（浏览器安全策略会隐藏未授权设备 label） |
| 需要无 UI 编程式切换外设时使用 [`useMediaDevices()`](/callkit/api/composables/use-media-devices) | 在本地视频轨关闭状态下强行调用摄像头切换而不做异常捕获 |

## API

组件内部直接消费 `useMediaDevices()` 上下文完成设备列表渲染与切换。完整响应式设备列表与方法签名见 [`useMediaDevices`](/callkit/api/composables/use-media-devices)。
