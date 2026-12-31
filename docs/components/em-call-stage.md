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
    @invite-action="sendAction('group-invite', $event)"
    @join-failed="onJoinFailed"
    @rtc-report="onRtcReport"
    @media-command-failed="onMediaCommandFailed"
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
    @invite-action="sendAction('group-invite', $event)"
    @join-failed="onJoinFailed"
    @rtc-report="onRtcReport"
    @media-command-failed="onMediaCommandFailed"
  />
</template>
```

:::

以上片段展示事件绑定。页面生命周期、动作转发和返回键处理见[完整通话页模板](../guide/advanced#app-通话页-json-事件桥协议)。

## 核心行为

- **单聊与群聊自动切换**：当 `view.groupMode` 为 `true` 时自动切换渲染 [`AgoraCallGroup`](./agora-call-group)，否则渲染 [`AgoraCallOneToOne`](./agora-call-one-to-one)。
- **主叫本地预览无缝交接**：1v1 视频外呼时尚未分配房间 Token，组件会先以独立预览所有者启动摄像头展示主叫本地画面；待被叫接听、`view.shouldJoin` 变为 `true` 后无缝将原生引擎交接给正式会话，避免黑屏闪烁。
- **铃音**由舞台播放。启用[来电栏](../guide/call-window)后，宿主负责来电铃音，舞台根据 `view.hostRinging` 避免重复播放。
- **群聊邀请**入口由 `view.canInvite` 控制，`view.invitePicker` 提供当前页成员、已选人数、加载及发送状态。详见[通话中邀请成员](../guide/calling#app-invite)。
- **小窗**启用后，舞台通过 `view.windowSession` 连接宿主的 RTC 会话。收起按钮由通话页根据 `view.canMinimize` 显示。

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
| `invite-action` | `{ callId: string; op: string; userId?: string }` | 转发为 `group-invite`，操作包括 `open`、`close`、`prev`、`next`、`toggle` 和 `send` |
| `join-failed` | `{ callId: string; category: string; error: unknown }` | 入房失败，标准模板按 `callId` 请求挂断对应通话 |
| `rtc-report` | `{ type: string; [key: string]: any }` | 原生 RTC 会话事件上报（如入房成功、远端进退房、超时等） |
| `error` | `error: unknown` | 舞台渲染或原生会话异常回调 |
