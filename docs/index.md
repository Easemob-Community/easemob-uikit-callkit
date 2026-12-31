---
layout: home
hero:
  name: Easemob CallKit
  text: 单聊与群聊音视频通话
  tagline: 在 Vue 3 网页或 uni-app 原生应用中接入语音和视频通话。环信 IM 传递邀请与接听消息，声网 RTC 传输音视频。
  actions:
    - theme: brand
      text: Web 快速开始
      link: /callkit/guide/quickstart
    - theme: alt
      text: 选择 App 插件
      link: /callkit/guide/integration
features:
  - title: 单聊通话
    details: 从聊天页发起语音或视频邀请。被叫可直接接听或拒绝，接通后可切换大小画面。
  - title: 群聊通话
    details: 选择群成员发起多人通话。Web 端可在通话中追加邀请，切换宫格和主画面布局。
  - title: 原生通话页
    details: uni-app x 使用 .uvue，传统 uni-app 使用 .nvue。插件提供通话页模板和配套的原生 RTC 模块。
  - title: 通话事件
    details: 订阅来电、接听和结束事件，在聊天页显示通话结果或记录通话时长。
  - title: 复用登录与资料
    details: 沿用单群聊 UIKit 已登录的 IM 5.x 客户端，从业务通讯录读取用户昵称、头像和群名称。
  - title: 界面定制
    details: 为 Web 通话窗口设置背景图，或调整 App 通话页的配色、接听文案和群聊列数。
---

## 选择接入方式

| 项目 | 接入包 | 首次接入 |
| --- | --- | --- |
| Vue 3 Web | `@easemob-community/callkit-vue3-v5` | [登录并拨打第一通电话](./guide/quickstart) |
| uni-app x · Android / iOS | `em-callkit-app-x` | [注册 .uvue 通话页](./guide/quickstart-uniapp-x) |
| 传统 uni-app · Android / iOS | `em-callkit-app` | [注册 .nvue 通话页](./guide/quickstart-uniapp) |

已有聊天功能？先看[如何复用登录连接](./guide/integration)，再按需接入[群聊邀请](./guide/calling#群组多人通话与追加邀请)、[App 来电栏与小窗](./guide/call-window)、[通话事件](./api/composables/use-callkit-events)或[主题定制](./guide/theme)。
