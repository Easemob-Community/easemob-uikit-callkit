---
title: 核心架构与跨端互通
description: 解析 @easemob-community/callkit-core-v5 信令状态机、声网 RTC Token 协同机制以及 Web 与 App 跨端互通原理。
---

# 核心架构与跨端互通

CallKit 将复杂的「呼叫状态机、信令编解码、超时仲裁、多端多设备忙线处理」全部收敛在纯 TypeScript 核心包 `@easemob-community/callkit-core-v5` 中，各端 UI 包只负责视图渲染与平台 RTC SDK 桥接。

## 分层架构图

```mermaid
flowchart TD
    subgraph UI["端侧 UI 与宿主桥接层"]
      VueUI["@easemob-community/callkit-vue3-v5<br/>Provider + 自动显隐悬浮窗 + useCallKit"]
      UniXUI["em-callkit-app-x (.uvue)<br/>createCallKitHost + JSON 事件桥 + em-call-stage"]
      UniUI["em-callkit-app (.nvue)<br/>createCallKitHost + 跨上下文事件桥 + em-call-stage"]
    end

    subgraph Core["统一信令与状态核心"]
      CoreV5["@easemob-community/callkit-core-v5<br/>1v1 状态机 · 群聊会话 · 信令路由 · 超时与忙线仲裁"]
    end

    subgraph Adapter["平台适配契约"]
      ImAdapter["SDK 5 IM 适配层<br/>消息收发 · getRTCTokenInfo · UID 映射"]
      RtcAdapter["RTC 媒体适配层<br/>入房 · 推流 · 远端音视频渲染 · 设备控制"]
    end

    subgraph SDK["底层通讯底座"]
      WebSDK["环信 IM SDK (easemob-websdk 5.x)"]
      AgoraWeb["agora-rtc-sdk-ng (WebRTC)"]
      AgoraUTS["em-agora-rtc-uts / em-agora-rtc-uts-x (UTS Native)"]
    end

    VueUI --> CoreV5
    UniXUI --> CoreV5
    UniUI --> CoreV5

    CoreV5 --> ImAdapter
    CoreV5 --> RtcAdapter

    ImAdapter --> WebSDK
    RtcAdapter --> AgoraWeb
    RtcAdapter --> AgoraUTS
```

## 核心设计机制

### 1. 信令与媒体严格解耦

- **信令通道（环信 IM SDK）**：呼叫邀请（`invite`）、振铃确认、接听/拒绝（`answerCall`）、主叫取消（`cancel`）以及群聊成员邀请均通过环信 IM 消息与透传消息（`ChatManager`）传输。
- **媒体通道（声网 RTC）**：只有在状态机确认需要建立音视频连接（触发 `shouldJoinRtc`）时，媒体层才携带频道名、数字 UID 与 Token 加入声网频道并推拉音视频流。
- **状态单一数据源**：静音（`toggleAudio`）、开关摄像头（`toggleVideo`）、挂断（`hangup`）均经过 Core 状态机驱动，确保信令状态、UI 按钮态与底层硬件采集态始终一致。

### 2. 自动获取声网 RTC Token 与 UID 映射

默认情况下，宿主工程**无需自行搭建 RTC Token 签发接口**，也无需手动维护「环信字符串 `userId` ↔ 声网数字 `uid`」映射表：

1. 在环信控制台开通音视频服务并绑定声网项目后，端侧 IM 适配器会自动调用环信 `easemob-websdk` 的 `getRTCTokenInfo()` 接口获取临时 RTC Token、声网 `appId` 与分配给当前用户的数字 `uid`。
2. 远端数字 `uid` 加入声网频道时，适配器自动调用 `getUserIdsWithRTCUids()` 反查对应的环信 `userId`，再交由资料缓存补全昵称与头像。
3. 若业务环境需要显式指定兜底声网 App ID，Vue 3 可通过 Provider 的 `agoraAppId` Prop 传入，App 插件可通过 `defaultRtcAppId` 选项传入。

### 3. 一对一与群聊入房时序差异

```mermaid
sequenceDiagram
    participant Caller as 主叫端 (Web / App)
    participant IM as 环信 IM 服务
    participant Callee as 被叫端 (Web / App)
    participant RTC as 声网 RTC 频道

    Note over Caller,RTC: 1v1 单聊通话：被叫接听后双方再入房
    Caller->>Caller: 开启本地预览 & 播放去电铃音
    Caller->>IM: 发送呼叫邀请信令 (携带 callerInfo 与 channelName)
    IM-->>Callee: 收到 incomingCall，弹出来电界面 & 振铃
    Callee->>IM: 点击接听 answerCall(accept, calleeInfo)
    IM-->>Caller: 收到接听确认，停止铃音
    par 双方换取 Token 并加入频道
        Caller->>RTC: getRTCTokenInfo -> join & publish
        Callee->>RTC: getRTCTokenInfo -> join & publish
    end

    Note over Caller,RTC: 群聊多人通话：主叫发起后立即入房等待
    Caller->>IM: 向 participantIds 批量发送群呼邀请
    Caller->>RTC: 主叫立即换取 Token 并入房等待成员加入
    IM-->>Callee: 在线被叫收到群呼来电并振铃
    Callee->>IM: 被叫点击接听
    Callee->>RTC: 被叫入房，双方网格自动渲染远端画面
```

### 4. Web 与 App 端 UI 承载模式的差异

由于运行容器不同，Web 端与 App 端采用了最符合各自平台工程习惯的 UI 挂载设计：

- **Vue 3 Web（全局悬浮层模式）**：Web 单页应用没有原生页面栈跳转限制，因此只需在根组件 `App.vue` 挂载一次 `<EasemobChatCallKitProvider>` 及其内部的 `<EasemobChatSingleCall />`、`<EasemobChatGroupCall />`、`<InvitationNotification />`。组件平时不渲染 DOM，收到呼叫事件后自动弹出悬浮大窗或可拖拽最小化小窗，**业务无需手写 `v-if` 或注册路由**。
- **uni-app / uni-app x（独立原生通话页 + JSON 事件桥模式）**：移动 App 的声网原生视频视图必须承载在全屏 `.uvue` 或 `.nvue` 页面上（尤其传统 `.nvue` 与 `.vue` 处于完全隔离的两个 JS 上下文，模块单例与类实例无法共享）。因此 App 插件由宿主服务层（`createCallKitHost` 或 `createUniappAppCallKit`）统一持有连接与状态机，在来电或外呼时自动 `uni.navigateTo` 打开 `/pages/call/call`，并通过 `em-callkit:view` / `em-callkit:action` 纯 JSON 事件桥驱动 `<em-call-stage>` 组件。

## 跨端互通前置检查

当你的业务同时包含 Web 坐席/管理端（`@easemob-community/callkit-vue3-v5`）与移动客户端（`em-callkit-app-x` 或 `em-callkit-app`）时，只需满足以下两点即可直接互通：

1. **同一环信 AppKey**：两端初始化 `ChatClient` 时使用相同的 `org#app` AppKey，并使用有效的 SDK 5 用户 Token 登录。
2. **注册必需的 SDK 5 Managers**：若宿主自行初始化 `ChatClient`，必须在 `ChatClient.init({ appKey, managers: [...] })` 中注册 `ChatManager`（推荐同时注册 `UserInfoManager` 与 `GroupManager`）。
