---
title: ".nvue 通话页与跨上下文通信"
description: 理解传统 uni-app 中 .vue 与 .nvue 的独立 JS 上下文隔离原因，配置标准纯 JS pages/call/call.nvue 通话页。
---

# `.nvue` 通话页与跨上下文通信

在传统 uni-app App 中接入音视频通话，最核心的架构约束来自 **`.vue` 与 `.nvue` 的双 JS 上下文隔离**：

1. **原生视频必须用 `.nvue` 渲染**：普通 `.vue` 页面运行在 WebView 中，无法直接挂载声网原生视频视图，因此通话页必须建成 `pages/call/call.nvue`。
2. **模块单例不共享**：`.nvue` 运行在原生渲染引擎的独立 JS 上下文里——你在 `App.vue` 或 `common/callkit.ts` 中创建的 `host` / `callkit` 模块级变量，在 `call.nvue` 里 `import` 进来读取**永远是 `null`**；`globalData` 或 `vuex` 跨越两套上下文时也只能传递纯 JSON（函数和类实例无法跨过去）。
3. **`.nvue` 不支持 TypeScript**：`call.nvue` 的 `<script>` 标签必须使用标准纯 JavaScript（Options API），**不能写 `lang="ts"`**，也不能 `import` `.ts` 文件。

因此，`em-callkit-app` 采用 **「宿主推快照、页面发动作」** 的纯 JSON 事件桥模式：

```mermaid
flowchart LR
    subgraph VueCtx["WebView / Service JS 上下文"]
      Host["createCallKitHost / attachCallStageHost<br/>持有 ChatClient + CallKitCore"]
    end

    subgraph NvueCtx["Native .nvue JS 上下文"]
      Page["pages/call/call.nvue (纯 JS)"]
      Stage["em-call-stage.nvue<br/>1v1 / 群聊原生视频与铃音"]
      Page --> Stage
    end

    Host -- "uni.$emit('em-callkit:view', jsonSnapshot)" --> Page
    Page -- "uni.$emit('em-callkit:action', { type, callId })" --> Host
```

---

## 1. 注册 `pages.json`

在宿主 `pages.json` 中注册 `/pages/call/call` 并关闭原生导航栏与回弹：

```json
{
  "path": "pages/call/call",
  "style": {
    "navigationBarTitleText": "通话中",
    "navigationStyle": "custom",
    "app-plus": {
      "bounce": "none",
      "titleNView": false
    }
  }
}
```

---

## 2. 完整 `pages/call/call.nvue` 标准模板

请将以下完整代码保存为宿主工程的 `pages/call/call.nvue`。注意保留：
- **显式导入 `.nvue` 组件**（避免部分 HBuilderX 版本对 `uni_modules` 下 `.nvue` 的 easycom 漏扫报错 `Failed to resolve component`）；
- `onLoad` 立即发送 `ready` 主动拉取首帧快照；
- `.page` 与 `.stage-wrap` 保持 `flex: 1; display: flex; flex-direction: column;`，防止 `.nvue` 子视图高度坍缩。

```vue
<template>
  <view class="page">
    <view v-if="view.visible" class="stage-wrap" :style="stageStyle">
      <em-call-stage
        :view="view"
        :theme="theme"
        @accept="onAccept"
        @refuse="onRefuse"
        @hangup="onHangup"
        @audio-changed="onAudioChanged"
        @video-changed="onVideoChanged"
        @media-command-failed="onMediaCommandFailed"
        @rtc-report="onRtcReport"
        @error="onError"
      />
    </view>

    <view v-else class="fallback">
      <text class="fallback-title">{{ failure ? '通话页无法打开' : '正在准备通话…' }}</text>
      <text v-if="failure" class="fallback-tip">{{ failure }}</text>
      <view v-if="failure" class="fallback-btn" @click="goBack">
        <text class="fallback-btn-text">返回</text>
      </view>
    </view>
  </view>
</template>

<script>
// nvue 不支持 TypeScript，此处使用纯 JS 并显式导入 .nvue 组件
import EmCallStage from '@/uni_modules/em-callkit-app/components/em-call-stage/em-call-stage.nvue'

const VIEW_EVENT = 'em-callkit:view'
const ACTION_EVENT = 'em-callkit:action'

function emptyView() {
  return {
    visible: false,
    callId: '',
    appId: '',
    channelName: '',
    token: '',
    uid: 0,
    mediaType: 'audio',
    callDirection: 'outgoing',
    ringing: false,
    shouldJoin: false,
    groupMode: false,
    groupId: '',
    groupName: '',
    remoteName: '',
    remoteAvatar: '',
    groupParticipants: [],
    groupRtcProfiles: {},
    groupWaiting: false,
    initialAudioMuted: false,
    initialVideoMuted: false,
    audioMuted: false,
    videoMuted: false,
    audioCommandId: 0,
    videoCommandId: 0,
  }
}

export default {
  components: { EmCallStage },
  data() {
    return {
      view: emptyView(),
      failure: '',
      safeTop: 0,
      pageCallId: '',
      closing: false,
      ending: false,
      closedReported: false,
      readyTimer: null,
      theme: {
        backgroundColor: '#0b0b0f',
        textColor: '#ffffff',
        mutedTextColor: 'rgba(255, 255, 255, 0.72)',
        accentColor: '#4d7cfe',
        dangerColor: '#ff3b30',
        placeholderBackgroundColor: '#1b1e25',
      },
    }
  },
  computed: {
    stageStyle() {
      return { paddingTop: `${this.safeTop}px` }
    },
  },
  watch: {
    'view.visible': function (next) {
      if (!next) this.finish()
    },
  },
  onLoad() {
    // #ifdef APP-PLUS
    plus.navigator.setStatusBarStyle('light')
    // #endif
    try {
      const info = uni.getSystemInfoSync()
      this.safeTop = Number(info && info.statusBarHeight) || 0
    }
    catch (error) {
      this.safeTop = 0
    }

    uni.$on(VIEW_EVENT, this.handleView)
    this.sendAction('ready')

    this.readyTimer = setTimeout(() => {
      if (!this.view.visible && !this.failure) {
        this.failure = '宿主未推送通话数据，请确认已初始化 CallKit 并挂载 attachCallStageHost'
      }
    }, 3000)
  },
  onBackPress() {
    if (!this.view.visible) return false
    this.endCall('back')
    return true
  },
  onUnload() {
    this.clearReadyTimer()
    uni.$off(VIEW_EVENT, this.handleView)
    this.closing = true
    this.reportClosed()
    // #ifdef APP-PLUS
    plus.navigator.setStatusBarStyle('dark')
    // #endif
  },
  methods: {
    handleView(next) {
      if (this.closing || !next || typeof next !== 'object') return
      if (this.pageCallId) {
        if (next.callId && next.callId !== this.pageCallId) return
        if (next.visible && next.callId !== this.pageCallId) return
      }
      else if (next.visible) {
        if (typeof next.callId !== 'string' || !next.callId) return
        this.pageCallId = next.callId
      }
      this.view = next
      if (next.visible) {
        this.failure = ''
        this.clearReadyTimer()
      }
      else if (this.pageCallId) {
        this.finish()
      }
    },
    sendAction(type, payload = {}) {
      if (type === 'ready') {
        if (!this.closing) uni.$emit(ACTION_EVENT, { type })
        return
      }
      if (!this.pageCallId || (payload.callId && payload.callId !== this.pageCallId)) return
      if (type !== 'closed' && (this.closing || this.ending)) return
      if (type === 'refuse' || type === 'hangup' || type === 'back') this.ending = true
      uni.$emit(ACTION_EVENT, { ...payload, type, callId: this.pageCallId })
    },
    endCall(type, payload = {}) {
      if (this.closing || this.ending || !this.pageCallId
        || (payload.callId && payload.callId !== this.pageCallId)) return
      this.sendAction(type, payload)
    },
    reportClosed() {
      if (this.closedReported) return
      this.closedReported = true
      this.sendAction('closed')
    },
    clearReadyTimer() {
      if (this.readyTimer) {
        clearTimeout(this.readyTimer)
        this.readyTimer = null
      }
    },
    onAccept(payload) { this.sendAction('accept', payload || {}) },
    onRefuse(payload) { this.endCall('refuse', payload || {}) },
    onHangup(payload) { this.endCall('hangup', payload || {}) },
    onAudioChanged(payload) {
      const commandId = Number(payload && payload.commandId) || 0
      this.sendAction('audio-muted', {
        muted: Boolean(payload && payload.muted),
        ...(commandId > 0 ? { commandId } : {}),
      })
    },
    onVideoChanged(payload) {
      const commandId = Number(payload && payload.commandId) || 0
      this.sendAction('video-muted', {
        muted: Boolean(payload && payload.muted),
        ...(commandId > 0 ? { commandId } : {}),
      })
    },
    onMediaCommandFailed(payload) {
      if (!payload || (payload.kind !== 'audio' && payload.kind !== 'video')) return
      this.sendAction('media-command-failed', {
        kind: payload.kind,
        commandId: Number(payload && payload.commandId) || 0,
        error: String(payload.error || '原生媒体命令失败'),
      })
    },
    onRtcReport(report) {
      if (report && typeof report.type === 'string') {
        this.sendAction('rtc-event', { report })
      }
    },
    onError(error) {
      console.error('[CallPage] 通话页错误', error)
    },
    finish() {
      if (this.closing) return
      this.closing = true
      this.clearReadyTimer()
      this.reportClosed()
      uni.navigateBack()
    },
    goBack() {
      this.finish()
    },
  },
}
</script>

<style>
.page {
  flex: 1;
  display: flex;
  flex-direction: column;
  background-color: #0b0b0f;
}

.stage-wrap {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.fallback {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding-left: 32px;
  padding-right: 32px;
}

.fallback-title {
  font-size: 17px;
  color: #ffffff;
  text-align: center;
}

.fallback-tip {
  margin-top: 10px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.6);
  line-height: 20px;
  text-align: center;
}

.fallback-btn {
  margin-top: 26px;
  height: 46px;
  padding-left: 36px;
  padding-right: 36px;
  border-radius: 23px;
  background-color: #4d7cfe;
  display: flex;
  align-items: center;
  justify-content: center;
}

.fallback-btn-text {
  font-size: 15px;
  color: #ffffff;
  line-height: 20px;
  text-align: center;
}
</style>
```

---

## 一屏舞台组件：`em-call-stage`

`components/em-call-stage/em-call-stage.nvue`（及同名入口组件 `em-callkit-app.nvue`）已在内部处理好：

- **单聊与群聊自动切换**：当 `view.groupMode` 为 `true` 时自动切换为群聊宫格 `agora-call-group`，否则渲染一对一组件 `agora-call-one-to-one`；
- **主叫本地预览交接**：一对一外呼阶段自动开启本地预览（微信式“自己画面预览 + 等待对方接听”），对方接听后无缝把原生引擎交接给通话会话；
- **统一铃音控制**：呼出自动播放 `outgoing.mp3`，来电自动播放 `incoming.mp3`，点击接听或挂断后立即停铃；
- **媒体状态同步**：底部控制栏切换静音、摄像头、扬声器/听筒或前后置摄像头后，自动通过事件桥回写 Core 状态机，底层指令失败时自动回滚按钮状态。

| Prop | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `view` | `CallViewProps` | 必填 | `em-callkit:view` 推送的通话快照 |
| `theme` | `AgoraCallTheme` | 默认深色配色 | 自定义背景色、文字色、强调色与挂断按钮色 |
| `groupColumns` | `number` | `3` | 群通话视频网格列数 |
| `acceptText` / `rejectText` | `string` | `'接听'` / `'拒绝'` | 来电操作条按钮文案 |
