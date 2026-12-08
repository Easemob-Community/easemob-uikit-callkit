# Composables

组合式函数封装了 `@easemob-community/callkit-vue3-v5` 在 Vue 3 Web 端的通话控制、事件订阅与硬件设备能力。除 `callKitEventBus` 单例外，所有组合式函数均需在 `EasemobChatCallKitProvider` 组件子树内调用。

## 通话控制与事件

- [useCallKit](/callkit/api/composables/use-callkit)：发起 1v1 / 群聊、接听、拒绝、挂断、媒体开关、注入用户资料与读取状态快照的主入口。
- [useCallKitEvents](/callkit/api/composables/use-callkit-events)：订阅来电、接通、结束（话单）、成员进出等全生命周期事件。

## 硬件设备与底层诊断

- [useMediaDevices](/callkit/api/composables/use-media-devices)：响应式枚举摄像头与麦克风设备列表，监听热插拔并切换活动外设。
- [useCallKitCore](/callkit/api/composables/use-callkit-core)：读取底层输入设备告警、浏览器自动播放受阻状态、网络在线态及手动恢复音频播放。
