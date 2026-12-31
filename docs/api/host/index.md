# App Host API

`em-callkit-app-x`（uni-app x）与 `em-callkit-app`（传统 uni-app）对外导出完全一致的宿主契约接口，用于管理移动端 IM 连接适配、状态机挂载与独立原生通话页通信。

## 一站式托管入口

- [createCallKitHost](/callkit/api/host/create-callkit-host)：自动初始化 `ChatClient`、Token 登录、挂载通话页中继并处理来电自动路由跳转。

## 已有连接复用与事件桥

- [createUniappAppCallKit](/callkit/api/host/create-uniapp-app-callkit)：将 CallKit 挂载到宿主已登录的 `easemob-websdk` `5.x` `ChatClient` 实例上（如与 `uniApp UIKit` 共存）。
- [attachCallWindow](./attach-call-stage-host#window) 管理全屏路由、来电栏和通话小窗，内部已挂载事件桥。
- [attachCallStageHost](/callkit/api/host/attach-call-stage-host)：绑定宿主 `callUi` / `core` 与独立通话页（`.uvue` / `.nvue`）之间的 `em-callkit:view` / `em-callkit:action` JSON 事件桥。
