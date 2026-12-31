# 术语与架构模型

CallKit 将跨平台的呼叫信令状态机收敛在 `@easemob-community/callkit-core-v5`，并分别面向 Vue 3 Web、uni-app x 与传统 uni-app 提供视图与媒体桥接。本文梳理核心术语边界、三端选型对照以及资料与状态展示规则，避免接入时概念混淆。

## 三端包选型矩阵

| 工程形态 | 包 / 插件名 | 关联 RTC 模块 | 页面与组件形态 | 支持平台 | 获取方式 |
| --- | --- | --- | --- | --- | --- |
| **Vue 3 Web** | `@easemob-community/callkit-vue3-v5` | `agora-rtc-sdk-ng` | Vue 3 SFC + `useCallKit` | 现代桌面 / 移动端浏览器 | npm |
| **uni-app x App** | `em-callkit-app-x` | `em-agora-rtc-uts-x` | `.uvue` + `useCallUi`（标准 / Vapor） | Android 5.0+ / iOS 16+ | [DCloud 插件市场 (id=31215)](https://ext.dcloud.net.cn/plugin?id=31215) |
| **传统 uni-app App** | `em-callkit-app` | `em-agora-rtc-uts` | `.nvue` + Options Mixin | Android 5.0+ / iOS 16+ | [DCloud 插件市场 (id=31217)](https://ext.dcloud.net.cn/plugin?id=31217) |

## 核心术语对照

| 概念 | 定义 | 易混淆点 | 数据来源 | UIKit 表现 |
| --- | --- | --- | --- | --- |
| **CallKitCore** 信令核心 | 框架无关的通话状态机，管理 1v1 与群聊信令编解码、超时与忙线仲裁 | 不直接持有 DOM 或原生视频视图，也不直接收发原始 SDK 消息 | `@easemob-community/callkit-core-v5` | 由 Web `Provider` 或 App `Host` 在内部创建 |
| **callId** 通话标识 | 单次 1v1 或群聊呼叫的全局唯一 ID | 不是环信会话 ID（`conversationId`），也不是声网频道名 | 主叫发起时生成并随信令广播 | App 事件桥用于锁定 `pageCallId` 防串号 |
| **channelName** 频道名 | 声网 RTC 房间名称，同一通呼叫的参与方加入同一频道 | 频道名在呼叫信令中下发，但未触发 `shouldJoinRtc` 前禁止提前入房 | 信令载荷 | 媒体层自动 join / leave |
| **RTC UID** 媒体数字 ID | 声网频道内的 32 位非负整数身份；本地预览固定使用 `0` | 不是环信字符串 `userId`；两者映射由环信服务端维护 | `getRTCTokenInfo` / `getUserIdsWithRTCUids` | 视频视图按数字 `uid` 绑定画面 |
| **rtcOwnership** 引擎所有权 | App 插件中控制谁负责驱动 `RtcCallSession` 的模式开关（`'component'` 或 `'adapter'`） | 两种模式严格互斥；使用内置 `<em-call-stage>` 时必须为 `'component'` | `createUniappAppCallKit` 参数 | `createCallKitHost` 固定为 `'component'`。启用[小窗](./call-window)时由宿主持有跨页面 RTC 会话 |
| **JSON 事件桥** | App 宿主服务层与独立通话页（`.uvue` / `.nvue`）之间的纯 JSON 快照/动作通道 | 严禁通过事件桥或路由参数传递 `host` / `core` 等类实例 | `em-callkit:view` / `em-callkit:action` | 驱动 `<em-call-stage>` 状态同步 |

## 分层架构与入房时序

![Vue 3 Web 和两种 uni-app 宿主共用 CallKitCore，通过 IM 适配收发信令、获取凭证，通过 RTC 适配加入频道并传输音视频。](./assets/callkit-architecture.webp)

::: details 查看完整 Mermaid 源码
```text
flowchart TD
    subgraph View["视图与宿主交互层"]
      Web["Vue 3 Web: Provider + 自动显隐悬浮窗"]
      App["uni-app / uni-app x: Host + JSON 事件桥 + EmCallStage"]
    end

    subgraph Core["信令状态核心"]
      StateMachine["@easemob-community/callkit-core-v5<br/>1v1 状态机 · 群聊会话 · 信令路由 · 超时仲裁"]
    end

    subgraph Bridge["平台适配层"]
      IM["IM 适配器: 消息收发 · getRTCTokenInfo · UID 反查"]
      RTC["RTC 适配器: WebRtcService / RtcCallSession"]
    end

    Web --> StateMachine
    App --> StateMachine
    StateMachine --> IM
    StateMachine --> RTC
```
:::

### 一对一与群聊入房规则差异

- **1v1 单聊通话**：主叫外呼时先开启本地摄像头预览并播放去电铃音，**暂不加入声网频道**；待被叫点击接听（发送 `answerCall(accept)`）后，主被叫双方再同时通过 `getRTCTokenInfo` 换取 Token 加入频道推流。
- **群组多人通话**：主叫调用群呼后批量向 `participantIds` 发送实时邀请，并**立即换取 Token 入房等待**；在线被叫点击接听后各自换取 Token 入房，视频宫格自动增加对应成员画面。

## 用户与群组资料展示规则

### Web 端三级资料优先级（`GlobalCallStore`）

Web 端按单个字段（`nickname`、`avatarURL`、`groupName`、`groupAvatar`）维护来源优先级，低优先级仅补全空字段，不会覆盖高优先级已有值：

| 优先级 | 来源层级 | 写入入口 | 适用场景 |
| --- | --- | --- | --- |
| **Level 3（最高）** | `explicit` 业务显式注入 | `useCallKit().setUserInfo` / `setUserInfoMap` | 登录成功后注入当前用户资料，或从聊天缓存直接同步 |
| **Level 2** | `signal` 信令随包携带 | `call({ callerInfo })` / `accept()` 自动回传 | 主叫外呼与被叫接听时随信令携带，对端无需异步请求即可秒级显示 |
| **Level 1** | `provider` 异步批量补全 | `EasemobChatCallKitProvider` 的 `:get-user-info` / `:get-group-info` | 缓存缺失时自动触发批量拉取（内置账号切换代际保护） |

> [!IMPORTANT]
> **注意两处头像字段名的大小写差异**：
> - `setUserInfo` / `setUserInfoMap` / `callerInfo`（`UserInfo` 类型）使用 **`avatarURL`**（大写 `URL`）；
> - Provider `:get-user-info` 返回数组项与群聊 `:members`（`GroupMember[]`）使用 **`avatarUrl`**（驼峰 `Url`）。

### App 端同步资料缓存（`CallUiBridge`）

App 端 `CallUiBridge` 在生成每帧 `CallViewProps` 时**同步读取**资料缓存：

- 使用 `createCallKitHost` 时，`inviteCall` 与 `inviteGroupCall` 会自动调用 `host.primeUserProfiles(userIds)` 从环信 `UserInfoManager` 预热缓存。
- 若业务头像昵称存放在自有后端接口而非环信用户属性中，请在呼叫前或收到 `incomingCall` 事件时提前写入自定义 `resolveProfile` 缓存（详见 [连接复用与事件桥](./advanced)）。
