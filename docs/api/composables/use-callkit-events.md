# useCallKitEvents

订阅通话全生命周期事件（如生成本地聊天话单、被叫接听群聊时拉取群成员、统计通话时长等）。非组件上下文可直接导入底层单例 `callKitEventBus`。

## 导入与签名

```ts
import { callKitEventBus, useCallKitEvents } from '@easemob-community/callkit-vue3-v5'

const events = useCallKitEvents()
```

## 常用订阅方法与事件名

每个订阅调用均返回解绑函数 `() => void`：

- **快捷方法**：`events.onCallEnded(handler)`、`events.on(eventName, handler)`
- **通用生命周期事件**：`incomingCall`、`callAccepted`、`callEnded`、`callCanceled`、`callRefused`、`callTimeout`、`callBusy`、`callDurationUpdated`、`callError`
- **单聊精确事件**：`singleCallInvited`、`singleCallAccepted`、`singleCallConnected`、`singleCallStarted`、`singleCallEnded`、`singleCallCanceled`、`singleCallRefused`、`singleCallTimeout`、`singleCallBusy`
- **群聊精确事件**：`groupCallInit`、`groupCallInvited`、`groupCallAccepted`、`groupCallConnected`、`groupCallStarted`、`groupCallEnded`、`groupCallCanceled`、`groupCallRefused`、`groupCallTimeout`、`groupCallBusy`、`participantJoined`、`participantLeft`
- **本地媒体变更**：`localAudioChanged`、`localVideoChanged`

## 最小用法

```ts
import { onUnmounted } from 'vue'
import { useCallKitEvents } from '@easemob-community/callkit-vue3-v5'

const events = useCallKitEvents()

const offEnded = events.onCallEnded((payload) => {
  console.log('通话结束，写入话单:', payload.callId, payload.reason, payload.duration)
})

const offIncoming = events.on('incomingCall', (payload) => {
  console.log('收到来电:', payload)
})

onUnmounted(() => {
  offEnded()
  offIncoming()
})
```

## 使用边界

组件销毁时请调用返回的解绑函数避免重复监听；在纯 TypeScript Service 模块（无 Vue 组件实例）中请改用 `callKitEventBus.on(eventName, handler)`。
