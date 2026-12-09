# AgoraCallOneToOne 单聊视图

App 端插件内置的一对一音视频媒体视图组件（`agora-call-one-to-one`），负责 1v1 通话接通后的本地/远端大小窗渲染、静音、扬声器切换与前后置摄像头翻转。

## 使用边界

在标准接入中，该组件由 [`EmCallStage`](./em-call-stage) 在内部显式导入并按 `view.shouldJoin` 时机驱动 `ref.join()`，**业务页面无需直接挂载本组件**。

- **媒体与信令分离**：本组件仅管理声网 `RtcCallSession` 媒体流与通道内控制栏，不处理环信 IM 呼叫/接听信令（来电振铃与接听遮罩均由上层 `EmCallStage` 统一承载）。
- **单一引擎约束**：同一时刻不能与 `AgoraCallGroup` 或外部手动创建的 `RtcCallSession` 并存。

如需定制单聊通话页配色或操作文案，请直接通过 [`EmCallStage`](./em-call-stage#api) 的 `theme`、`acceptText` 与 `rejectText` 属性透传。
