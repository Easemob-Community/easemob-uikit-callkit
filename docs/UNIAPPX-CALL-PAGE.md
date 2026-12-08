---
title: 通话页与事件桥（uni-app x）
description: 注册 pages/call/call.uvue 通话页面，理解 em-callkit:view 与 em-callkit:action 纯 JSON 事件桥协议。
---

# 通话页与事件桥（uni-app x）

`em-callkit-app-x` 的核心连接与状态机运行在宿主服务层，而音视频画面与操作界面运行在独立的 `pages/call/call.uvue` 页面中。两者通过 UniApp 全局事件总线传递**纯 JSON 可序列化快照与动作**，不跨页面传递任何类实例。

## 事件桥工作时序

```mermaid
sequenceDiagram
    participant Host as 宿主服务层 (Host / attachCallStageHost)
    participant Router as uni.navigateTo
    participant Page as pages/call/call.uvue
    participant Stage as EmCallStage (.uvue)

    Host->>Router: 外呼或收到来电 (view.visible = true)，打开 /pages/call/call
    Router->>Page: 页面 onLoad 挂载
    Page->>Host: uni.$emit('em-callkit:action', { type: 'ready' })
    Host-->>Page: uni.$emit('em-callkit:view', viewSnapshot)
    Page->>Stage: 锁定 pageCallId，传入 :view 与 :theme 渲染音视频舞台
    Stage->>Page: 用户点击接听 / 静音 / 挂断
    Page->>Host: uni.$emit('em-callkit:action', { type: 'accept' | 'hangup' | ..., callId })
    Host-->>Page: 通话结束推送 view.visible = false
    Page->>Host: uni.$emit('em-callkit:action', { type: 'closed', callId })
    Page->>Router: uni.navigateBack() 关闭通话页并释放导航锁
```

### 为什么必须保留完整事件桥？

1. **防白屏补取（`ready`）**：`uni.navigateTo` 打开页面的时机晚于第一帧来电事件，页面 `onLoad` 必须主动发送 `{ type: 'ready' }` 拉取当前快照。
2. **防串号隔离（`pageCallId`）**：连续多通通话快速切换时，通过锁定本页首帧 `callId` 阻止上一通残余事件污染下一通通话。
3. **返回键与异常退出兜底（`back` / `closed`）**：拦截系统物理返回键交由 Host 决策拒接或挂断，并在页面卸载时发送 `closed` 复位宿主导航占用标记。

> [!WARNING]
> - 必须**显式导入** `.uvue` 路径：`import EmCallStage from '@/uni_modules/em-callkit-app-x/components/em-call-stage/em-call-stage.uvue'`，切勿依赖 easycom 自动猜测，也不要引用 `utssdk/app-android` 或 `utssdk/app-ios` 下的底层兼容文件。
> - 严禁通过页面 URL 参数、`globalData` 或 `uni.$emit` 传递 `host`、`core` 或 `RtcCallSession` 实例。

---

## 1. 注册 `pages.json` 路由

在宿主根目录 `pages.json` 的 `pages` 数组中加入：

```json
{
  "path": "pages/call/call",
  "style": {
    "navigationBarTitleText": "通话",
    "navigationStyle": "custom",
    "disableScroll": true
  }
}
```

---

## 2. 完整 `pages/call/call.uvue` 标准代码

建议直接将以下完整代码保存为宿主工程的 `pages/call/call.uvue`：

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

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { onBackPress, onLoad, onUnload } from '@dcloudio/uni-app'
import EmCallStage from '@/uni_modules/em-callkit-app-x/components/em-call-stage/em-call-stage.uvue'

const VIEW_EVENT = 'em-callkit:view'
const ACTION_EVENT = 'em-callkit:action'

function emptyView(): Record<string, any> {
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

const view = ref<Record<string, any>>(emptyView())
const failure = ref('')
const safeTop = ref(0)
const pageCallId = ref('')
const closing = ref(false)
const ending = ref(false)
const closedReported = ref(false)
let readyTimer: ReturnType<typeof setTimeout> | null = null

const theme = {
  backgroundColor: '#0b0b0f',
  textColor: '#ffffff',
  mutedTextColor: 'rgba(255, 255, 255, 0.72)',
  accentColor: '#4d7cfe',
  dangerColor: '#ff3b30',
  placeholderBackgroundColor: '#1b1e25',
}
const stageStyle = computed(() => ({ paddingTop: `${safeTop.value}px` }))

function handleView(next: any) {
  if (closing.value || !next || typeof next !== 'object') return
  if (pageCallId.value) {
    if (next.callId && next.callId !== pageCallId.value) return
    if (next.visible && next.callId !== pageCallId.value) return
  }
  else if (next.visible) {
    if (typeof next.callId !== 'string' || !next.callId) return
    pageCallId.value = next.callId
  }
  view.value = next
  if (next.visible) {
    failure.value = ''
    clearReadyTimer()
  }
  else if (pageCallId.value) {
    finish()
  }
}

function sendAction(type: string, payload: Record<string, any> = {}) {
  if (type === 'ready') {
    if (!closing.value) (uni as any).$emit(ACTION_EVENT, { type })
    return
  }
  if (!pageCallId.value || (payload.callId && payload.callId !== pageCallId.value)) return
  if (type !== 'closed' && (closing.value || ending.value)) return
  if (type === 'refuse' || type === 'hangup' || type === 'back') ending.value = true
  ;(uni as any).$emit(ACTION_EVENT, { ...payload, type, callId: pageCallId.value })
}

function endCall(type: string, payload: Record<string, any> = {}) {
  if (closing.value || ending.value || !pageCallId.value
    || (payload.callId && payload.callId !== pageCallId.value)) return
  sendAction(type, payload)
}

function reportClosed() {
  if (closedReported.value) return
  closedReported.value = true
  sendAction('closed')
}

function clearReadyTimer() {
  if (!readyTimer) return
  clearTimeout(readyTimer)
  readyTimer = null
}

function onAccept(payload: any) { sendAction('accept', payload || {}) }
function onRefuse(payload: any) { endCall('refuse', payload || {}) }
function onHangup(payload: any) { endCall('hangup', payload || {}) }
function onAudioChanged(payload: any) {
  const commandId = Number(payload && payload.commandId) || 0
  sendAction('audio-muted', {
    muted: Boolean(payload && payload.muted),
    ...(commandId > 0 ? { commandId } : {}),
  })
}
function onVideoChanged(payload: any) {
  const commandId = Number(payload && payload.commandId) || 0
  sendAction('video-muted', {
    muted: Boolean(payload && payload.muted),
    ...(commandId > 0 ? { commandId } : {}),
  })
}
function onMediaCommandFailed(payload: any) {
  if (!payload || (payload.kind !== 'audio' && payload.kind !== 'video')) return
  sendAction('media-command-failed', {
    kind: payload.kind,
    commandId: Number(payload && payload.commandId) || 0,
    error: String(payload.error || '原生媒体命令失败'),
  })
}
function onRtcReport(report: any) {
  if (report && typeof report.type === 'string') sendAction('rtc-event', { report })
}
function onError(error: any) {
  console.error('[CallPage] 通话页错误', error)
}
function finish() {
  if (closing.value) return
  closing.value = true
  clearReadyTimer()
  reportClosed()
  ;(uni as any).navigateBack()
}
function goBack() { finish() }

watch(() => view.value.visible, (next) => {
  if (!next) finish()
})

onLoad(() => {
  try {
    const info = (uni as any).getSystemInfoSync()
    safeTop.value = Number(info && info.statusBarHeight) || 0
  }
  catch {
    safeTop.value = 0
  }
  ;(uni as any).$on(VIEW_EVENT, handleView)
  sendAction('ready')
  readyTimer = setTimeout(() => {
    if (!view.value.visible && !failure.value) {
      failure.value = '宿主未推送通话数据，请确认已初始化 CallKit 并挂载 attachCallStageHost'
    }
  }, 3000)
})

onBackPress(() => {
  if (!view.value.visible) return false
  endCall('back')
  return true
})

onUnload(() => {
  clearReadyTimer()
  ;(uni as any).$off(VIEW_EVENT, handleView)
  closing.value = true
  reportClosed()
})
</script>

<style>
.page {
  flex: 1;
  flex-direction: column;
  background-color: #0b0b0f;
}

.stage-wrap {
  flex: 1;
  flex-direction: column;
}

.fallback {
  flex: 1;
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
