# App 前台来电栏与通话小窗

默认情况下，来电直接打开全屏通话页。开启来电栏后，用户可以留在聊天页接听或拒接，点击来电栏主体可展开全屏。开启小窗后，接通时点击左上角收起按钮即可返回业务页，点击小窗恢复通话画面。

两项功能可独立开启，仅在 App 前台使用。锁屏通知、进程唤醒和系统画中画需要另外接入。升级前先检查插件是否导出 `attachCallWindow`、包含 `em-call-overlay`，并换用配套的[全屏通话页模板](./advanced#app-通话页-json-事件桥协议)。

## 从 1.0.8 升级

从 1.1.0 起，原生小窗由 CallKit 提供。传统 uni-app 从 `@/uni_modules/em-callkit-app/index` 导入业务 API，uni-app x 从 `@/uni_modules/em-callkit-app-x/index` 导入。插件根路径供 UTS 原生接口使用。重新制作包含 CallKit 和 RTC 的自定义基座，并同步更新通话页模板。两个平台均需将对应的 RTC 插件升级至 1.1.3 或更高版本，以免 iOS 编译时找不到 AgoraRtcKit。

`miniWindow.mode` 默认使用 `page`。选择 `auto` 时优先使用原生小窗，无法使用时回退到页面小窗。选择 `native` 时，Android 用户主动收起通话还可进入悬浮窗授权设置。Android 宿主按需声明 `android.permission.SYSTEM_ALERT_WINDOW`，保留页面小窗作为降级方案。

## 配置窗口 {#options}

按平台选择以下配置。在[独立登录](../api/host/create-callkit-host)时把 `...windowOptions` 放进 `createCallKitHost` 的参数对象。已有 IM 连接时，将它放进[复用模板](./advanced#app-端连接复用完整封装)的 `attachCallKitToClient` 参数，或直接传给 `attachCallWindow`。每个连接只挂载一次。

::: code-group

```ts [uni-app x]
import { RtcCallSession } from '@/uni_modules/em-agora-rtc-uts-x/rtc-call-session'
import incomingRingtone from '@/uni_modules/em-callkit-app-x/static/ringtones/incoming.mp3'

const windowOptions = {
  incomingCallMode: 'banner' as const,
  incomingRingtone,
  miniWindow: { enabled: true, createSession: () => new RtcCallSession() },
}
```

```ts [传统 uni-app]
import { RtcCallSession } from '@/uni_modules/em-agora-rtc-uts/session'

const windowOptions = {
  incomingCallMode: 'banner' as const,
  incomingRingtone: plus.io.convertLocalFileSystemURL(
    '_www/uni_modules/em-callkit-app/static/ringtones/incoming.mp3'
  ),
  miniWindow: { enabled: true, createSession: () => new RtcCallSession() },
}
```

:::

只需要来电栏时，去掉 `miniWindow` 和 `RtcCallSession` 导入。只需要小窗时，去掉 `incomingCallMode`、`incomingRingtone` 及铃音导入。uni-app x 启用来电栏时请显式传入铃音，当前默认路径指向传统插件目录。

| `miniWindow` 选项 | 行为 |
| --- | --- |
| `enabled`、`createSession` | 同时提供 `enabled: true` 和会话工厂才能收起已接通的通话。缺少工厂时保留全屏。 |
| `draggable`、`snapToEdge` | 默认允许拖动和松手吸边，可分别设为 `false`。 |
| `defaultPosition` | 默认 `'top-right'`，可改为 `'top-left'`。 |
| `backToMinimize` | 默认按系统返回键收起已接通的通话。设为 `false` 时交给通话页处理返回动作。 |
| `subscribeActiveSpeaker` | 可选回调 `(callId, update) => unsubscribe`。向 `update` 传入发言者的数字 RTC UID，无人发言时传 `0`。 |

## 自定义原生小窗图标

原生小窗可通过 `miniWindow.icons` 分别设置单聊语音 `voice`、群聊语音 `groupVoice` 和视频无画面时的占位图 `video`。每项独立可选，支持项目静态路径（如 `/static/call/voice.png`）、纯 Base64 或带 `data:image/png;base64,` 前缀的图片。建议使用方形 PNG。不请求网络图片。未配置、文件读取超时或图片解码失败时，该项使用插件默认图标。页面小窗及来电横幅保持原样。

```ts
// 放在 miniWindow 内，与 mode 和 createSession 同级
icons: {
  voice: '/static/call/voice.png',
  groupVoice: '/static/call/group.png',
  video: videoIconBase64  // 业务提供的 Base64 字符串
}
```

## 在业务页挂载浮层

需要显示来电栏或小窗的每个业务页和 TabBar 页都要配置。使用自定义导航栏，避免原生导航栏覆盖浮层。全屏通话页继续使用 `EmCallStage`。

### uni-app x

把 `EmCallOverlay` 放在页面根容器末尾、滚动容器外。页面隐藏时停用浮层，避免多个 Tab 同时响应。

```vue
<template>
  <view class="page">
    <!-- 业务内容 -->
    <em-call-overlay :active="active" />
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { onShow, onHide } from '@dcloudio/uni-app'
import EmCallOverlay from '@/uni_modules/em-callkit-app-x/components/em-call-overlay/em-call-overlay.uvue'

const active = ref(false)
onShow(() => { active.value = true })
onHide(() => { active.value = false })
</script>
```

### 传统 uni-app

将 `uni_modules/em-callkit-app/skills/em-callkit-app-integration/templates/overlay.nvue` 复制到 `pages/call/overlay.nvue`。在 `pages.json` 将下面的配置合并到业务页的 `style` 中。

```json
{
  "navigationStyle": "custom",
  "app-plus": {
    "subNVues": [{
      "id": "call-overlay-index",
      "path": "pages/call/overlay",
      "style": { "position": "absolute", "width": "1px", "height": "1px", "background": "transparent" }
    }]
  }
}
```

在业务页的 `<script setup>` 中注册子窗。每个页面使用独立 ID 和模板路径，确保 `subNVues.id`、模板 `setActive` 中的 ID 与注册参数一致。

```ts
import { onShow, onHide, onUnload } from '@dcloudio/uni-app'
import { registerCallSurface } from '@/uni_modules/em-callkit-app/index'

const surface = registerCallSurface('call-overlay-index')
onShow(surface.show)
onHide(surface.hide)
onUnload(surface.dispose)
```

如果恢复全屏后收不到 RTC 事件，检查 `em-agora-rtc-uts/index.js`。当前示例在 `initialize` 内、`native.createRtcEngine` 之前调用 `native.setEventListener(dispatch)`。旧版在模块加载时注册监听，可能覆盖宿主的回调。

## 验证窗口切换

1. 保持被叫在业务页前台，发起一次来电。检查来电栏只响一次铃，拒接后停铃。再次来电，点击主体展开，接听后确认音视频正常。
2. 接通后调用 `host.minimize()`，返回 `true` 表示已请求收起。等 `host.getWindowMode()` 变成 `minimized`，拖动小窗、切换 Tab，再调用 `host.restore()`。检查通话时长连续、静音状态不变。群聊选人面板打开时先关闭面板再收起。
3. 挂断后确认窗口回到 `hidden`，再次拨打。启用小窗时宿主管理 RTC 会话，收起和恢复只切换画布。页面卸载时不要额外退房或销毁引擎。

如果约 800 毫秒内没有浮层响应，宿主会尝试打开全屏页。检查当前页是否激活，传统端另需核对子窗 ID。自定义 `onNavigate` 必须保留 URL 中的 `ckPage`，失败时抛错或返回拒绝的 Promise。可通过 `onNavigationFailed(error, callId)` 记录失败原因。连续导航失败三次后自动回退暂停，页面重新显示时可再次尝试。
