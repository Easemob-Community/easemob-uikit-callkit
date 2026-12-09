# AgoraCallGroup 群聊网格

App 端插件内置的群组多人音视频宫格组件（`agora-call-group`），负责群通话期间的多人视频网格排布、等待入会占位卡片与本地小窗拖动。

## 使用边界

在标准接入中，当 `view.groupMode` 为 `true` 时，[`EmCallStage`](./em-call-stage) 会自动切换并挂载本组件，**业务页面无需直接引入**。

## 平台渲染说明

- **网格列数**：默认每行 3 列，可通过上层 `<em-call-stage :group-columns="3" />` 调整。
- **成员卡片标题**：
  - 在 `em-callkit-app-x`（`.uvue`）中，优先结合 `groupRtcProfiles` 展示预热后的成员昵称头像。
  - 在传统 `em-callkit-app`（`.nvue`）中，受内置卡片结构限制，成员角标默认展示声网数字 UID；若业务需要深度定制群聊成员角标皮肤，建议使用 `rtcOwnership: 'adapter'` 配合 [`EmCallVideoView`](./em-call-video-view) 自绘网格。
