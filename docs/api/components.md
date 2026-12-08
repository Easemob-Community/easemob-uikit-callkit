# 组件 API

各组件详情页同时提供最小接入代码、使用建议以及完整的 Props 与 Events 表格。

## Web 根容器与通话窗口（`@easemob-community/callkit-vue3-v5`）

- [EasemobChatCallKitProvider 全局配置](/callkit/components/provider)：装配 `CallKitCore`、`WebRtcService`、铃音与三级资料数据源。
- [EasemobChatSingleCall 单聊窗口](/callkit/components/single-call)：1v1 音视频大窗与最小化小窗，按状态自动显隐。
- [EasemobChatGroupCall 群聊窗口](/callkit/components/group-call)：群组多人宫格/主画面大窗、追加成员邀请抽屉与最小化计时条。
- [InvitationNotification 来电通知](/callkit/components/invitation-notification)：被叫右上角来电卡片，自动展示头像昵称与接听/拒绝操作。
- [DeviceSelector 设备选择](/callkit/components/device-selector)：摄像头与麦克风设备枚举及热插拔切换弹层。
- [EasemobChatMiniWindow 最小化窗口](/callkit/components/mini-window)：通用可拖拽最小化悬浮窗。

## App 原生舞台与视图组件（`em-callkit-app-x` / `em-callkit-app`）

- [EmCallStage 通话舞台](/callkit/components/em-call-stage)：App 通话页唯一业务入口组件，封装本地预览交接、单群聊切换与铃音。
- [AgoraCallOneToOne 单聊视图](/callkit/components/agora-call-one-to-one)：App 内置 1v1 音视频媒体视图与通道控制栏。
- [AgoraCallGroup 群聊网格](/callkit/components/agora-call-group)：App 内置群组多人视频宫格与小窗拖动组件。
- [EmCallVideoView 原生视频](/callkit/components/em-call-video-view)：面向 `rtcOwnership: 'adapter'` 自绘通话皮肤的底层原生视频视图。
