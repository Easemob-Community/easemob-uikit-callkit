# EmCallStage 通话舞台

App 端（`em-callkit-app-x` 与 `em-callkit-app`）的一屏通话舞台容器（`em-call-stage`，同时提供市场规范同名组件 `em-callkit-app-x` / `em-callkit-app`），统一封装一对一与群聊画面切换、主叫本地预览交接、来电/去电铃音播放以及控制栏动作回传。

## 使用方式

在宿主工程的独立通话页（`pages/call/call.uvue` 或 `pages/call/call.nvue`）中**显式导入**组件路径，并配合 JSON 事件桥使用：

::: code-group

```vue [uni-app x (call.uvue)]
<script setup lang="ts">
import EmCallStage from '@/uni_modules/em-callkit-app-x/components/em-call-stage/em-call-stage.uvue'
</script>

<template>
  <em-call-stage
    :view="view"
    :theme="theme"
    :group-columns="3"
    @accept="onAccept"
    @refuse="onRefuse"
    @hangup="onHangup"
    @audio-changed="onAudioChanged"
    @video-changed="onVideoChanged"
  />
</template>
```

```vue [传统 uni-app (call.nvue)]
<script>
// .nvue 不支持 TypeScript，必须用纯 JS 显式导入
import EmCallStage from '@/uni_modules/em-callkit-app/components/em-call-stage/em-call-stage.nvue'

export default {
  components: { EmCallStage },
}
</script>

<template>
  <em-call-stage
    :view="view"
    :theme="theme"
    @accept="onAccept"
    @refuse="onRefuse"
    @hangup="onHangup"
    @audio-changed="onAudioChanged"
    @video-changed="onVideoChanged"
  />
</template>
```

:::

## 核心行为

- **单聊与群聊自动切换**：当 `view.groupMode` 为 `true` 时自动切换渲染 [`AgoraCallGroup`](./agora-call-group)，否则渲染 [`AgoraCallOneToOne`](./agora-call-one-to-one)。
- **主叫本地预览无缝交接**：1v1 视频外呼时尚未分配房间 Token，组件会先以独立预览所有者启动摄像头展示主叫本地画面；待被叫接听、`view.shouldJoin` 变为 `true` 后无缝将原生引擎交接给正式会话，避免黑屏闪烁。
- **统一铃音管理**：主叫呼出自动播放 `outgoing.mp3`，被叫来电自动播放 `incoming.mp3`，点击接听或挂断后立即停铃（底层子组件铃音恒关闭以避免双响）。

## 使用建议

| ✅ Do | ❌ Don't |
| --- | --- |
| 使用完整文件路径显式 `import EmCallStage` | 依赖 easycom 扫描 `uni_modules` 下的 `.uvue` / `.nvue`（部分 HBuilderX 版本会漏扫） |
| 搭配完整的 `em-callkit:view` / `em-callkit:action` 事件桥使用 | 只写 `<em-call-stage />` 而不监听 `ready` / `closed` 协议 |
| 保持父级 `.page` 与 `.stage-wrap` 为 `flex: 1; flex-direction: column;` | 父容器未给 flex 高度导致 `.nvue` / `.uvue` 原生子视图高度坍缩为 0 |

## API

### Props

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `view` | `CallViewProps` | — | **必传**。由宿主通过 `em-callkit:view` 推送的纯 JSON 通话状态快照 |
| `theme` | `AgoraCallTheme` | 内置深色主题 | 舞台配色对象（`backgroundColor` / `textColor` / `accentColor` / `dangerColor` 等） |
| `groupColumns` | `number` | `3` | 群通话宫格每行列数 |
| `acceptText` | `string` | `'接听'` | 来电接听按钮文案 |
| `rejectText` | `string` | `'拒绝'` | 来电拒绝按钮文案 |

### Events

| 事件名 | 参数 | 说明 |
| --- | --- | --- |
| `accept` | `payload?: Record<string, any>` | 被叫点击接听按钮时触发，需转发至 `em-callkit:action` |
| `refuse` | `payload?: Record<string, any>` | 被叫点击拒绝按钮时触发 |
| `hangup` | `payload?: Record<string, any>` | 主叫取消或通话中点击挂断时触发 |
| `audio-changed` | `{ muted: boolean; commandId?: number }` | 控制栏切换麦克风静音状态后触发 |
| `video-changed` | `{ muted: boolean; commandId?: number }` | 控制栏切换摄像头开关后触发 |
| `media-command-failed` | `{ kind: 'audio' \| 'video'; commandId?: number; error?: string }` | 底层原生媒体开关执行失败时触发，通知 Host 回滚状态机 |
| `rtc-report` | `{ type: string; [key: string]: any }` | 原生 RTC 会话事件上报（如入房成功、远端进退房、超时等） |
| `error` | `error: unknown` | 舞台渲染或原生会话异常回调 |
