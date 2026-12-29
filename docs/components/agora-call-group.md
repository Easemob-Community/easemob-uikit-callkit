# AgoraCallGroup 群聊网格

App 端插件内置的群组多人音视频宫格组件（`agora-call-group`），负责群通话期间的多人视频网格排布、等待入会占位卡片与本地小窗拖动。

## 使用边界

在标准接入中，当 `view.groupMode` 为 `true` 时，[`EmCallStage`](./em-call-stage) 会自动切换并挂载本组件，**业务页面无需直接引入**。

## 平台渲染说明

- **网格列数**：默认每行 3 列，可通过上层 `<em-call-stage :group-columns="3" />` 调整。
- **成员名称**优先展示昵称，其次展示用户 ID。远端 RTC UID 暂时没有对应资料时，显示数字 UID。
- **追加邀请**由上层舞台提供，详见[群通话中邀请成员](../guide/calling#app-invite)。
- **返回聊天页继续通话**需要配置[业务页小窗](../guide/call-window)。网格内拖动本地预览只改变通话页布局。
