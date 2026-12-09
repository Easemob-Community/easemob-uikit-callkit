# 主题与窗口定制

CallKit 在 Web 端与移动端分别提供针对性的外观、窗口交互与布局定制能力，帮助业务在不重写通话状态机的前提下融入自身品牌视觉。

## Web 端窗口与视觉定制

### 1. 窗口拖拽、铃声与超时配置

通过 `EasemobChatCallKitProvider` 的 `initConfig` 统一控制悬浮窗口行为与合成铃音：

```vue
<template>
  <EasemobChatCallKitProvider
    :chat-client="chatClient"
    :init-config="{
      draggable: true,
      enableRingtone: true,
      inviteTimeout: 30000,
    }"
  >
    <EasemobChatSingleCall background-image="/assets/call-bg.jpg" />
    <EasemobChatGroupCall :members="groupMembers" />
    <InvitationNotification />
  </EasemobChatCallKitProvider>
</template>
```

- **`draggable`**：默认 `true`，允许用户在视口内拖拽大窗与最小化悬浮小窗。
- **`backgroundImage`**：为 `<EasemobChatSingleCall>` 指定语音通话或视频接通前的自定义背景图 URL。
- **`enableRingtone`**：控制是否使用内置 WebAudio 合成来电/去电提示音（浏览器标签页切到后台隐藏时会自动停铃，避免干扰）。

### 2. 群聊布局与最小化状态

- **宫格 / 主讲画面切换**：`<EasemobChatGroupCall>` 内置多人等分宫格（`VideoGrid`）与主讲放大视图（`MainVideoLayout`）切换控件。
- **最小化悬浮窗**：用户点击窗口右上角最小化按钮后，大窗收起为悬浮小窗；业务侧也可通过 [`useGlobalCallStore()`](../api/stores/use-global-call-store) 读取 `isMinimized` 状态或复用 [`EasemobChatMiniWindow`](../components/mini-window) 自绘最小化条。

## App 端舞台配色与网格定制

`em-callkit-app-x` 与 `em-callkit-app` 的 `<em-call-stage>` 组件支持通过 `theme`、`groupColumns` 与文案属性定制通话页视觉：

```vue
<template>
  <em-call-stage
    :view="view"
    :theme="callTheme"
    :group-columns="3"
    accept-text="接听"
    reject-text="挂断"
  />
</template>
```

### `AgoraCallTheme` 主题字段

| 字段 | 默认值 | 用途 |
| --- | --- | --- |
| `backgroundColor` | `'#0b0b0f'` | 通话舞台整体深色底色 |
| `textColor` | `'#ffffff'` | 昵称、计时与主操作文字颜色 |
| `mutedTextColor` | `'rgba(255, 255, 255, 0.72)'` | 呼叫状态提示、次要辅助文案颜色 |
| `accentColor` | `'#4d7cfe'` | 强调色（激活态控件、返回按钮等） |
| `dangerColor` | `'#ff3b30'` | 挂断与拒绝按钮危险语义色 |
| `placeholderBackgroundColor` | `'#1b1e25'` | 未开启摄像头或等待入房成员的卡片占位底色 |

### 完全自绘 App 通话皮肤

如果内置 `<em-call-stage>` 的布局无法满足高度定制化的业务皮肤需求，可在调用 [`createUniappAppCallKit`](../api/host/create-uniapp-app-callkit) 时切换为 `rtcOwnership: 'adapter'` 模式，由 Core 自动驱动音视频入房与推流，业务页面直接使用底层 [`EmCallVideoView`](../components/em-call-video-view) 组合自定义控制栏。
