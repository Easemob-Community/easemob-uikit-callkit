# 连接复用与事件桥（进阶指南）

如果聊天功能已经登录环信 IM，可以把同一个 ChatClient 交给 CallKit。下面分别说明 Web 和 App 的接法，并给出 App 如何把通话数据交给独立通话页的示例。

## 复用应用当前的 IM 连接 {#复用宿主已有-chatclient}

当宿主项目已经通过环信 IM（如 [单群聊 UIKit](/guide/quickstart)、[uniApp UIKit](/uniapp/guide/quickstart) 或自研聊天模块）初始化并登录了 `easemob-websdk` `5.x` 的 `ChatClient` 时：

- **Web 端（Vue 3）**：直接将该 `ChatClient` 实例放入 `shallowRef` 传给 `<EasemobChatCallKitProvider :chat-client="chatClient" />`。
- **App 端（`em-callkit-app-x` / `em-callkit-app`）**用 `createUniappAppCallKit` 和 `attachCallStageHost` 接入现有 `client`。同一账号在同一端再登录一个连接，可能导致原连接被踢下线，或让两个连接分别收到不同的通话信令。

### 让 App 的 CallKit 使用同一个连接 {#app-端连接复用完整封装}

确保宿主原有的 `ChatClient.init` 已注册 `[ChatManager, UserInfoManager, GroupManager]`，然后在宿主登录成功后调用 `attachCallKitToClient`，在宿主登出前调用 `detachCallKit`：

```ts
// common/callkit-existing-im.ts
// 注：uni-app x 从 '@/uni_modules/em-callkit-app-x' 导入；传统 uni-app 从 '@/uni_modules/em-callkit-app' 导入
import { CALL_TYPE, type CallKitEvent } from '@easemob-community/callkit-core-v5'
import {
  attachCallStageHost,
  createUniappAppCallKit,
  type SDK5ChatClient,
  type UniappAppCallKit,
  type UserProfile,
} from '@/uni_modules/em-callkit-app-x'

let callkit: UniappAppCallKit | null = null
let detachStage: (() => void) | null = null
let detachView: (() => void) | null = null
let onCallPage = false
const profileCache: Record<string, { nickname?: string, avatarURL?: string }> = {}

export async function primeCallUserProfiles(userIds: string[]): Promise<void> {
  if (!callkit || !userIds.length) return
  const list: UserProfile[] = await callkit.imAdapter.fetchUserInfoById(userIds).catch(() => [])
  list.forEach((item) => {
    profileCache[item.userId] = { nickname: item.nickname, avatarURL: item.avatarURL }
  })
}

export async function attachCallKitToClient(options: {
  client: SDK5ChatClient
  currentUser: { userId: string, nickname?: string, avatarURL?: string }
  callPageUrl?: string
  getCustomProfile?: (userId: string) => { nickname?: string, avatarURL?: string } | undefined
  onEvent?: (event: CallKitEvent) => void
}) {
  await detachCallKit()

  const callPageUrl = options.callPageUrl || '/pages/call/call'
  profileCache[options.currentUser.userId] = {
    nickname: options.currentUser.nickname || options.currentUser.userId,
    avatarURL: options.currentUser.avatarURL,
  }

  const instance = createUniappAppCallKit({
    client: options.client,
    rtcOwnership: 'component', // 使用内置 em-call-stage 时必须固定为 'component'
    userProfile: {
      userId: options.currentUser.userId,
      nickname: options.currentUser.nickname || options.currentUser.userId,
      avatarURL: options.currentUser.avatarURL,
    },
    resolveProfile: userId => options.getCustomProfile?.(userId) || profileCache[userId],
    onEvent: (event) => {
      const payload = event.payload as {
        callerUserId?: string
        callerInfo?: { nickname?: string, avatarURL?: string }
      }
      if (event.type === 'incomingCall' && payload.callerUserId && payload.callerInfo) {
        profileCache[payload.callerUserId] = payload.callerInfo
      }
      options.onEvent?.(event)
    },
  })

  onCallPage = false
  detachStage = attachCallStageHost({
    callUi: instance.callUi!,
    core: instance.core,
    onClosed: () => {
      onCallPage = false
    },
  })

  detachView = instance.callUi!.onChange((view) => {
    if (!view.visible || onCallPage) return
    onCallPage = true
    uni.navigateTo({
      url: callPageUrl,
      fail: () => {
        onCallPage = false
      },
    })
  })

  callkit = instance
  return instance
}

export async function inviteSingleCall(calleeUserId: string, callType: CALL_TYPE) {
  if (!callkit) throw new Error('CallKit 未挂载')
  await primeCallUserProfiles([calleeUserId])
  await callkit.core.inviteCall({ calleeUserId, callType })
}

export async function detachCallKit() {
  detachView?.()
  detachStage?.()
  detachView = null
  detachStage = null
  onCallPage = false

  const current = callkit
  callkit = null
  await current?.dispose()
}
```

## 应用和 App 通话页如何交换数据 {#app-通话页-json-事件桥协议}

移动 App 的原生视频画面运行在独立全屏路由 `/pages/call/call` 上（尤其传统 uni-app 中 `.nvue` 与 `.vue` 处于**两个独立 JS 上下文**，模块变量不共享）。因此宿主与通话页固定通过两条全局事件传递纯 JSON 数据：

```mermaid
sequenceDiagram
    participant Host as 宿主服务层 (attachCallStageHost)
    participant Page as pages/call/call (.uvue / .nvue)
    participant Stage as EmCallStage

    Host->>Page: 来电或外呼 (view.visible = true) 自动 uni.navigateTo
    Page->>Host: onLoad 发送 em-callkit:action { type: 'ready' }
    Host-->>Page: 推送 em-callkit:view (CallViewProps 快照)
    Page->>Stage: 锁定 pageCallId 并渲染音视频舞台
    Stage->>Page: 用户操作 (接听 / 静音 / 挂断)
    Page->>Host: 发送 em-callkit:action { type, callId }
    Host-->>Page: 通话结束推送 view.visible = false
    Page->>Host: 发送 em-callkit:action { type: 'closed', callId } 并 navigateBack
```

- **宿主 → 通话页（`em-callkit:view`）**：推送 `CallViewProps` 纯 JSON 快照。
- **通话页 → 宿主（`em-callkit:action`）**：上报 `ready`、`accept`、`refuse`、`hangup`、`back`、`audio-muted`、`video-muted`、`media-command-failed`、`rtc-event`、`closed`。

## `.uvue` 通话页完整模板（uni-app x）

将以下代码保存为 `em-callkit-app-x` 宿主的 `pages/call/call.uvue`：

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
    visible: false, callId: '', appId: '', channelName: '', token: '', uid: 0,
    mediaType: 'audio', callDirection: 'outgoing', ringing: false, shouldJoin: false,
    groupMode: false, groupId: '', groupName: '', remoteName: '', remoteAvatar: '',
    groupParticipants: [], groupRtcProfiles: {}, groupWaiting: false,
    initialAudioMuted: false, initialVideoMuted: false,
    audioMuted: false, videoMuted: false, audioCommandId: 0, videoCommandId: 0,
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

function clearReadyTimer() {
  if (!readyTimer) return
  clearTimeout(readyTimer)
  readyTimer = null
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

function finish() {
  if (closing.value) return
  closing.value = true
  clearReadyTimer()
  reportClosed()
  ;(uni as any).navigateBack()
}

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

function onAccept(payload: any) { sendAction('accept', payload || {}) }
function onRefuse(payload: any) { endCall('refuse', payload || {}) }
function onHangup(payload: any) { endCall('hangup', payload || {}) }
function onAudioChanged(payload: any) {
  const commandId = Number(payload && payload.commandId) || 0
  sendAction('audio-muted', { muted: Boolean(payload && payload.muted), ...(commandId > 0 ? { commandId } : {}) })
}
function onVideoChanged(payload: any) {
  const commandId = Number(payload && payload.commandId) || 0
  sendAction('video-muted', { muted: Boolean(payload && payload.muted), ...(commandId > 0 ? { commandId } : {}) })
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
function onError(error: any) { console.error('[CallPage] 通话页错误', error) }
function goBack() { finish() }

watch(() => view.value.visible, (next) => { if (!next) finish() })

onLoad(() => {
  try {
    const info = (uni as any).getSystemInfoSync()
    safeTop.value = Number(info && info.statusBarHeight) || 0
  }
  catch { safeTop.value = 0 }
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
.page { flex: 1; flex-direction: column; background-color: #0b0b0f; }
.stage-wrap { flex: 1; flex-direction: column; }
.fallback { flex: 1; flex-direction: column; align-items: center; justify-content: center; padding-left: 32px; padding-right: 32px; }
.fallback-title { font-size: 17px; color: #ffffff; text-align: center; }
.fallback-tip { margin-top: 10px; font-size: 13px; color: rgba(255, 255, 255, 0.6); line-height: 20px; text-align: center; }
.fallback-btn { margin-top: 26px; height: 46px; padding-left: 36px; padding-right: 36px; border-radius: 23px; background-color: #4d7cfe; align-items: center; justify-content: center; }
.fallback-btn-text { font-size: 15px; color: #ffffff; line-height: 20px; text-align: center; }
</style>
```

## `.nvue` 通话页完整模板（传统 uni-app）

传统 `.nvue` 不支持 `lang="ts"`，请将以下纯 JS Options API 代码保存为 `em-callkit-app` 宿主的 `pages/call/call.nvue`：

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
import EmCallStage from '@/uni_modules/em-callkit-app/components/em-call-stage/em-call-stage.nvue'

const VIEW_EVENT = 'em-callkit:view'
const ACTION_EVENT = 'em-callkit:action'

function emptyView() {
  return {
    visible: false, callId: '', appId: '', channelName: '', token: '', uid: 0,
    mediaType: 'audio', callDirection: 'outgoing', ringing: false, shouldJoin: false,
    groupMode: false, groupId: '', groupName: '', remoteName: '', remoteAvatar: '',
    groupParticipants: [], groupRtcProfiles: {}, groupWaiting: false,
    initialAudioMuted: false, initialVideoMuted: false,
    audioMuted: false, videoMuted: false, audioCommandId: 0, videoCommandId: 0,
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
    catch (e) { this.safeTop = 0 }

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
      this.sendAction('audio-muted', { muted: Boolean(payload && payload.muted), ...(commandId > 0 ? { commandId } : {}) })
    },
    onVideoChanged(payload) {
      const commandId = Number(payload && payload.commandId) || 0
      this.sendAction('video-muted', { muted: Boolean(payload && payload.muted), ...(commandId > 0 ? { commandId } : {}) })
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
      if (report && typeof report.type === 'string') this.sendAction('rtc-event', { report })
    },
    onError(error) { console.error('[CallPage] 通话页错误', error) },
    finish() {
      if (this.closing) return
      this.closing = true
      this.clearReadyTimer()
      this.reportClosed()
      uni.navigateBack()
    },
    goBack() { this.finish() },
  },
}
</script>

<style>
.page { flex: 1; display: flex; flex-direction: column; background-color: #0b0b0f; }
.stage-wrap { flex: 1; display: flex; flex-direction: column; }
.fallback { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; padding-left: 32px; padding-right: 32px; }
.fallback-title { font-size: 17px; color: #ffffff; text-align: center; }
.fallback-tip { margin-top: 10px; font-size: 13px; color: rgba(255, 255, 255, 0.6); line-height: 20px; text-align: center; }
.fallback-btn { margin-top: 26px; height: 46px; padding-left: 36px; padding-right: 36px; border-radius: 23px; background-color: #4d7cfe; display: flex; align-items: center; justify-content: center; }
.fallback-btn-text { font-size: 15px; color: #ffffff; line-height: 20px; text-align: center; }
</style>
```
