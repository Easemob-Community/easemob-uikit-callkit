---
title: API、原生约束与排错（uni-app x）
description: em-callkit-app-x 的 Host 配置项、内置舞台组件、原生视频 uid=0 绑定约束、Android/iOS 权限声明与常见故障排查。
---

# API、原生约束与排错（uni-app x）

## `createCallKitHost` 配置与返回 API

### 初始化配置项

| 选项 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `appKey` | `string` | 是 | 环信应用 AppKey（格式 `org#app`） |
| `userId` | `string` | 是 | 当前登录用户 ID |
| `token` | `string` | 是 | 环信 SDK 5 用户登录 Token |
| `nickname` | `string` | 否 | 当前用户在通话中展示的昵称 |
| `defaultRtcAppId` | `string` | 否 | 声网 RTC App ID 兜底值；默认优先通过环信 `getRTCTokenInfo()` 自动获取 |
| `callPageUrl` | `string` | 否 | 通话页路径，默认 `'/pages/call/call'` |
| `onNavigate` | `(url: string) => void` | 否 | 自定义路由跳转函数；不传时默认调用 `uni.navigateTo` |
| `onImConnectionChange` | `(event) => void` | 否 | IM 连接断开、恢复及原因回调 |
| `onEvent` | `(event) => void` | 否 | CallKit 全量通话事件回调，可用于埋点与话单记录 |
| `logger` | `(entry) => void` | 否 | Host 诊断日志回调 |

### `CallKitHost` 实例方法与属性

| 方法 / 属性 | 说明 |
|---|---|
| `host.inviteCall({ calleeUserId, callType })` | 发起一对一语音（`CALL_TYPE.AUDIO_1V1`）或视频（`CALL_TYPE.VIDEO_1V1`）外呼 |
| `host.inviteGroupCall({ groupId, participantIds, callType })` | 发起群语音（`CALL_TYPE.AUDIO_MULTI`）或群视频（`CALL_TYPE.VIDEO_MULTI`）外呼；省略 `participantIds` 时默认邀请群内除自己外的全部成员 |
| `host.fetchGroupMemberIds(groupId)` | 查询指定群内除当前用户外的成员 `userId` 数组，供群呼选人面板使用 |
| `host.primeUserProfiles(userIds)` | 从环信 `UserInfoManager` 批量预热用户昵称与头像到同步缓存 |
| `host.markCallPageClosed()` | 通话页异常退场后手动复位导航占用标记 |
| `host.dispose()` | 移除监听、销毁 CallKit 会话并登出 IM（切换账号前必调） |
| `host.core` / `host.callUi` / `host.imAdapter` | 底层核心状态机、UI 桥接器与 IM 适配器引用 |

> [!TIP] 用户资料同步缓存机制
> UI 桥接层在渲染通话帧时通过同步缓存读取昵称与头像。`host.inviteCall` 与 `host.inviteGroupCall` 内部会自动调用 `primeUserProfiles`；若你的头像昵称存放在自有业务后端，请在发起通话前或收到 `incomingCall` 时提前写入自定义资料缓存（参见 [宿主接入与 IM 复用](/callkit/uniapp-x/host-modes#模式-b复用宿主已有-chatclient含与-uniapp-uikit-共存)）。

---

## 内置组件与主题定制

插件包内置以下 `.uvue` 组件，常规业务只需在通话页使用 `<em-call-stage>`：

- **`em-call-stage`**：统一通话舞台，封装主叫本地预览、来电/去电铃音、接听/拒绝操作条以及单聊与群聊视图切换。
- **`agora-call-one-to-one`**：一对一通话画面与控制栏。
- **`agora-call-group`**：群通话宫格、等待中成员占位与可拖动视频小窗。
- **`em-call-video-view`**：原生 Agora 视频视图包装组件。

### `em-call-stage` Props

| Prop | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `view` | `CallViewProps` | 必填 | 由 `em-callkit:view` 推送的通话状态快照 |
| `theme` | `AgoraCallTheme` | 默认深色主题 | 舞台配色对象（见下方字段示例） |
| `groupColumns` | `number` | `3` | 群通话视频网格列数 |
| `acceptText` / `rejectText` | `string` | `'接听'` / `'拒绝'` | 来电操作条按钮文案 |

```ts
const theme = {
  backgroundColor: '#0b0b0f',
  textColor: '#ffffff',
  mutedTextColor: 'rgba(255, 255, 255, 0.72)',
  accentColor: '#4d7cfe',
  dangerColor: '#ff3b30',
  placeholderBackgroundColor: '#1b1e25',
}
```

---

## 原生视频视图 6 条关键约束

`em-call-stage` 已在内部严格遵循以下原生约束；如果你基于底层 `RtcCallSession` 自建自定义通话 UI，必须同样遵守：

1. **单一本地预览绑定（`uid=0`）**：本地摄像头预览固定使用 `uid=0` 并显式调用 `bindVideo(0)`，**同一时刻全应用只能有一个原生视图绑定 `uid=0`**（使用 `<em-call-stage>` 时切勿在外部额外挂载 `<agora-video-view :uid="0" />`）。
2. **远端数字 UID**：远端画面必须绑定 Core / Session 下发的正整数 `uid`。
3. **保留初始化绑定重试**：原生组件首次挂载尚未就绪时绑定可能返回 `-1`，需保留重试机制。
4. **先解绑视图再销毁引擎**：挂断或离开页面时，必须先解绑本地与远端原生视频视图，再销毁 `RtcCallSession` 或 RTC Engine。
5. **原生层级遮挡**：原生视频层在部分系统上高于普通 DOM 层，自定义悬浮控件请遵循 `.uvue` 同层渲染规范，不能仅靠提高 CSS `z-index` 解决遮挡。
6. **显式 `.uvue` 导入**：在 Vapor 模式下必须通过完整路径显式 `import` `.uvue` 视频组件。

---

## 原生权限与自定义基座

### 1. Android 权限配置（`AndroidManifest.xml`）

请确认宿主工程根目录 `AndroidManifest.xml` 包含音视频采集与蓝牙路由所需权限：

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.ACCESS_WIFI_STATE" />
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />
    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
</manifest>
```

### 2. iOS 隐私用途说明（`Info.plist`）

iOS 真机采集摄像头与麦克风前必须声明隐私描述，缺失会导致真机直接崩溃或上架被拒：

```xml
<key>NSCameraUsageDescription</key>
<string>视频通话需要使用摄像头</string>
<key>NSMicrophoneUsageDescription</key>
<string>语音/视频通话需要使用麦克风</string>
```

### 3. 制作与更新自定义基座

每次**首次安装**或**升级 `em-agora-rtc-uts-x`** 后，都必须执行：
1. 在 HBuilderX 重新制作自定义调试基座；
2. 卸载测试机上已安装的旧基座 App；
3. 重新以自定义基座安装运行并授予摄像头与麦克风运行时权限（仅重新编译前端代码不会更新旧基座内的原生 SDK）。

---

## 常见故障排查

### 报错 `Agora RTC 4.x not found` 或通话页白屏

- **原因**：使用了 HBuilderX 标准基座、手机上残留旧版自定义基座，或 `uni_modules/em-agora-rtc-uts-x` 未完整下载。
- **解决**：确认 `uni_modules/em-agora-rtc-uts-x` 存在且未混装非 `-x` 插件，重新制作自定义调试基座并卸载旧基座重装。

### 通话页一直停留在「正在准备通话…」

- **原因**：宿主尚未初始化 Host / 未调用 `attachCallStageHost`，或 `callPageUrl` 与 `pages.json` 实际路径不一致，或通话页漏写了 `onLoad` 发送 `ready` 事件。
- **解决**：核对 [通话页与事件桥](/callkit/uniapp-x/call-page) 中的 `em-callkit:view` 监听与 `ready` 发送逻辑。

### 本地预览黑屏或触发 `bind-error`

- **原因**：页面上重复绑定了两个 `uid=0` 原生视图，或未授予摄像头运行时权限。
- **解决**：确保页面仅挂载一个 `<em-call-stage>`，并在真机系统设置中开启摄像头权限后重进通话。

### 群成员未收到群呼邀请

- **原因**：被叫不在本次 `participantIds` 列表中，或呼叫时刻被叫处于离线 / App 退后台导致 WebSocket 挂起。
- **解决**：确认传入了目标成员 `userId` 且对方在线（群呼信令不提供离线历史补投）。
