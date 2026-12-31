# App 窗口与事件桥

## attachCallWindow {#window}

复用已有 IM 连接时，从对应的 CallKit 插件导入 `attachCallWindow`，在 `rtcOwnership: 'component'` 下挂载一次。参数包含下方的事件桥选项及 [CallWindowOptions](../../guide/call-window#options)。

```ts
const windows = attachCallWindow({ callUi: callkit.callUi!, core: callkit.core })

// 退出账号前依次释放，IM 连接由业务层登出
await windows.dispose()
await callkit.dispose()
```

返回对象提供与 [Host](./create-callkit-host) 一致的 `minimize()`、`restore()`、`getWindowMode()` 和 `markCallPageClosed()`。独立接入时 `createCallKitHost` 已完成挂载。

## attachCallStageHost

仅在自行管理导航且不使用内置窗口管理时单独调用。
在宿主服务层挂载 `em-callkit:view` 与 `em-callkit:action` 全局事件桥中继，连接 `callkit.callUi` / `callkit.core` 与独立原生通话页（`pages/call/call.uvue` 或 `pages/call/call.nvue`）。

### 导入与签名

::: code-group

```ts [uni-app x]
import { attachCallStageHost } from '@/uni_modules/em-callkit-app-x/index'
```

```ts [传统 uni-app]
import { attachCallStageHost } from '@/uni_modules/em-callkit-app/index'
```

:::

### 参数与返回值

```ts
const detach = attachCallStageHost({
  callUi: callkit.callUi!,
  core: callkit.core,
  onClosed: () => {
    onCallPage = false
  },
})
```

- **参数**：
  - `callUi`：`createUniappAppCallKit` 在 `rtcOwnership: 'component'` 下生成的 `CallUiBridge` 实例。
  - `core`：`CallKitCore` 实例。
  - `onClosed`：收到通话页上报 `{ type: 'closed' }` 时的回调，用于复位宿主维护的「当前已打开通话页」导航锁。
- **返回值**：`() => void` 卸载函数，在账号退出或卸载 CallKit 前调用以移除 `uni.$on('em-callkit:action')` 监听。

### 使用边界

使用 [`createCallKitHost`](./create-callkit-host) 时已在内部自动挂载本中继，请勿重复调用 `attachCallStageHost`（重复挂载会导致一次用户点击被执行两遍）。
