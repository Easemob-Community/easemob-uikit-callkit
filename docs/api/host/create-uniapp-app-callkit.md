# createUniappAppCallKit

将 CallKit 挂载到宿主已登录的 `easemob-websdk` `5.x` `ChatClient` 实例上，并按需选择声网引擎归属模式（`rtcOwnership`）。

## 导入与签名

::: code-group

```ts [uni-app x]
import { createUniappAppCallKit } from '@/uni_modules/em-callkit-app-x'
```

```ts [传统 uni-app]
import { createUniappAppCallKit } from '@/uni_modules/em-callkit-app'
```

:::

## 配置参数

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `client` | `SDK5ChatClient` | 是 | 已完成登录、且注册了 `ChatManager`（推荐同时注册 `UserInfoManager`、`GroupManager`）的 `ChatClient` 实例 |
| `rtcOwnership` | `'component' \| 'adapter'` | 否 | 使用内置 `<em-call-stage>` UI 时**必须显式传 `'component'`**；完全自绘 UI 时使用默认 `'adapter'` 并传 `createRtcSession` |
| `userProfile` | `{ userId: string; nickname?: string; avatarURL?: string }` | 否 | 当前登录用户资料 |
| `resolveProfile` | `(userId: string) => { nickname?: string; avatarURL?: string } \| undefined` | 否 | 同步读取用户昵称与头像的缓存函数 |
| `defaultRtcAppId` | `string` | 否 | 声网 App ID 兜底值 |
| `createRtcSession` | `() => RtcCallSession` | 否 | 仅在 `rtcOwnership: 'adapter'` 模式下传入 |
| `onEvent` | `(event: CallKitEvent) => void` | 否 | 通话全量事件回调 |

## 返回值（`UniappAppCallKit`）

返回 `{ core, callUi, imAdapter, updateClient(nextClient), dispose() }`。其中 `dispose()` 仅清理 CallKit 监听与媒体资源，**不会调用外部 `client.logout()`**，IM 登录生命周期仍由宿主自主掌控。

## 使用边界

`rtcOwnership: 'component'` 时需要自行配合 [`attachCallStageHost`](./attach-call-stage-host) 与 `callUi.onChange` 实现通话页状态同步与路由跳转，完整代码封装参见 [连接复用与事件桥](/callkit/guide/advanced#复用宿主已有-chatclient)。
