# 配置 API

## Web 初始化选项

将 `CallKitV5InitConfig` 传给 [Provider](../components/provider#api) 的 `initConfig`。登录连接、声网实例和资料查询函数直接传给 Provider。

```ts
import { LogLevel, type CallKitV5InitConfig } from '@easemob-community/callkit-vue3-v5'

const initConfig: CallKitV5InitConfig = {
  inviteTimeout: 45_000,
  enableRingtone: true,
  logLevel: LogLevel.WARN,
}
```

| 字段 | 类型 | 默认值 | 用途 |
| --- | --- | --- | --- |
| `inviteTimeout` | `number` | `30000` | 邀请等待时间，单位为毫秒。示例中为 45 秒 |
| `enableRingtone` | `boolean` | `true` | 播放内置来电和去电提示音 |
| `debug` | `boolean` | `false` | 开启调试日志 |
| `logLevel` | `LogLevel` | 未指定 | 显式设置时优先于 `debug` |

当前版本保留了 `draggable` 和 `resizable` 字段，窗口组件尚未根据这两个值切换拖拽或缩放行为。背景图和布局见[主题与窗口定制](../guide/theme)。

## App 配置入口

| 目标 | 接口或文件 |
| --- | --- |
| 登录 IM、设置通话页路径、监听断线 | [createCallKitHost](./host/create-callkit-host) |
| 复用已登录连接、指定 RTC 引擎由谁管理 | [createUniappAppCallKit](./host/create-uniapp-app-callkit) |
| 管理 App 来电栏、全屏页与小窗 | [attachCallWindow](./host/attach-call-stage-host#window) |
| 连接业务逻辑与独立通话页 | [attachCallStageHost](./host/attach-call-stage-host) |
| 调整配色、接听文案和群聊列数 | [EmCallStage](../components/em-call-stage#api) |
| 声明设备权限和打包原生插件 | [原生权限与自定义基座](../guide/native-adaptation) |
