# 连接复用与事件桥（进阶指南）

如果聊天功能已经登录环信 IM，可以把同一个 ChatClient 交给 CallKit。下面分别说明 Web 和 App 的接法，并给出 App 如何把通话数据交给独立通话页的示例。

## 复用应用当前的 IM 连接 {#复用宿主已有-chatclient}

当宿主项目已经通过环信 IM（如 [单群聊 UIKit](/guide/quickstart)、[uniApp UIKit](/uniapp/guide/quickstart) 或自研聊天模块）初始化并登录了 `easemob-websdk` `5.x` 的 `ChatClient` 时：

- **Web 端（Vue 3）**：直接将该 `ChatClient` 实例放入 `shallowRef` 传给 `<EasemobChatCallKitProvider :chat-client="chatClient" />`。
- **App 端（`em-callkit-app-x` / `em-callkit-app`）**用 `createUniappAppCallKit` 和 `attachCallWindow` 接入现有 `client`。同一账号在同一端再登录一个连接，可能导致原连接被踢下线，或让两个连接分别收到不同的通话信令。

### 让 App 的 CallKit 使用同一个连接 {#app-端连接复用完整封装}

确保宿主原有的 `ChatClient.init` 已注册 `[ChatManager, UserInfoManager, GroupManager]`，登录成功后调用 `attachCallKitToClient`，登出前调用 `detachCallKit`。下面是 uni-app x 的 `host-existing-client.ts`。传统 uni-app 将导入路径换成 `@/uni_modules/em-callkit-app/index`。

`attachCallWindow` 已包含 `attachCallStageHost` 和页面导航。升级时移除旧的事件桥和 `callUi.onChange` 跳转逻辑，避免打开两个通话页。可将[窗口配置](./call-window)直接传给此模板的 `attachCallKitToClient`。

```ts
/**
 * 模式 B 模板：宿主已有 easemob-websdk 5.x ChatClient 登录实例，复用现有 IM 连接挂载 CallKit
 *
 * 前置要求：宿主的 ChatClient.init 必须注册 ChatManager。群成员选择需要 GroupManager，资料预热需要 UserInfoManager。
 */
import { CALL_TYPE, type CallKitEvent } from '@easemob-community/callkit-core-v5'
import {
  attachCallWindow, type CallWindowOptions,
  createUniappAppCallKit,
  type SDK5ChatClient,
  type UniappAppCallKit,
  type UserProfile
} from '@/uni_modules/em-callkit-app-x/index'

export { CALL_TYPE }

export interface AttachExistingImOptions extends CallWindowOptions {
  /** 已完成 login 的 easemob-websdk 5.x ChatClient */
  client: SDK5ChatClient
  /** 当前登录用户信息 */
  currentUser: {
    userId: string
    nickname?: string
    avatarURL?: string
  }
  /** 通话页路由，默认 /pages/call/call */
  callPageUrl?: string
  /** 可选兜底 RTC App ID（默认自动从 SDK getRTCTokenInfo 获取） */
  defaultRtcAppId?: string
  /** 自定义资料读取（如从业务自己的用户 store 同步读取昵称头像） */
  getCustomProfile?: (userId: string) => { nickname?: string; avatarURL?: string } | undefined
  onEvent?: (event: CallKitEvent) => void
}

let callkit: UniappAppCallKit | null = null
let windows: ReturnType<typeof attachCallWindow> | null = null
const profileCache: Record<string, { nickname?: string; avatarURL?: string }> = {}

export function getCallKitInstance(): UniappAppCallKit | null {
  return callkit
}

/** 手动向缓存写入用户昵称头像（用于业务自有资料源预热） */
export function setCallUserProfile(userId: string, profile: { nickname?: string; avatarURL?: string }): void {
  if (!userId) return
  profileCache[userId] = { ...profileCache[userId], ...profile }
  callkit?.callUi?.refreshProfiles?.()
}

/** 从环信 UserInfoManager 批量预热用户昵称头像 */
export async function primeCallUserProfiles(userIds: string[]): Promise<void> {
  if (!callkit || !userIds.length) return
  const target = callkit
  try {
    const list: UserProfile[] = await target.imAdapter.fetchUserInfoById(userIds)
    if (callkit !== target) return
    list.forEach((item) => {
      profileCache[item.userId] = {
        ...profileCache[item.userId],
        ...(item.nickname ? { nickname: item.nickname } : {}),
        ...(item.avatarURL ? { avatarURL: item.avatarURL } : {})
      }
    })
    target.callUi?.refreshProfiles?.()
  } catch (error) {
    console.warn('[CallKit] 预热用户资料失败', error)
  }
}

/** 在宿主 ChatClient 登录成功后调用一次 */
export async function attachCallKitToClient(options: AttachExistingImOptions): Promise<UniappAppCallKit> {
  await detachCallKit()

  const callPageUrl = options.callPageUrl || '/pages/call/call'
  profileCache[options.currentUser.userId] = {
    nickname: options.currentUser.nickname || options.currentUser.userId,
    avatarURL: options.currentUser.avatarURL
  }

  const instance = createUniappAppCallKit({
    client: options.client,
    // 使用内置 em-call-stage 通话页时必须固定为 'component'
    rtcOwnership: 'component',
    defaultRtcAppId: options.defaultRtcAppId,
    userProfile: {
      userId: options.currentUser.userId,
      nickname: options.currentUser.nickname || options.currentUser.userId,
      avatarURL: options.currentUser.avatarURL
    },
    resolveProfile: (userId) => options.getCustomProfile?.(userId) || profileCache[userId],
    onEvent: (event) => {
      const payload = event.payload as {
        callerUserId?: string
        calleeUserId?: string
        userId?: string
        invitedMembers?: string[]
        callerInfo?: { nickname?: string; avatarURL?: string }
        calleeInfo?: { nickname?: string; avatarURL?: string }
      }
      if (event.type === 'incomingCall' && payload.callerUserId) {
        if (payload.callerInfo && (payload.callerInfo.nickname || payload.callerInfo.avatarURL)) {
          profileCache[payload.callerUserId] = { ...profileCache[payload.callerUserId], ...payload.callerInfo }
          instance.callUi?.refreshProfiles?.()
        } else if (!profileCache[payload.callerUserId]) {
          void primeCallUserProfiles([payload.callerUserId])
        }
      } else if (
        (event.type === 'callAccepted' || event.type === 'singleCallAccepted') &&
        payload.calleeUserId &&
        payload.calleeInfo &&
        (payload.calleeInfo.nickname || payload.calleeInfo.avatarURL)
      ) {
        profileCache[payload.calleeUserId] = { ...profileCache[payload.calleeUserId], ...payload.calleeInfo }
        instance.callUi?.refreshProfiles?.()
      } else if (event.type === 'groupCallInit') {
        const candidates = Array.from(
          new Set([payload.callerUserId, ...(payload.invitedMembers || [])])
        ).filter((id): id is string => Boolean(id && id !== options.currentUser.userId && !profileCache[id]))
        if (candidates.length > 0) void primeCallUserProfiles(candidates)
      } else if (event.type === 'participantJoined' && payload.userId && !profileCache[payload.userId]) {
        void primeCallUserProfiles([payload.userId])
      }
      options.onEvent?.(event)
    }
  })

  const callUi = instance.callUi!
  windows = attachCallWindow({ ...options, callPageUrl, callUi, core: instance.core })

  callkit = instance
  return instance
}

/** 一对一外呼 */
export async function inviteSingleCall(calleeUserId: string, callType: CALL_TYPE): Promise<void> {
  if (!callkit) throw new Error('[CallKit] 尚未挂载到 ChatClient')
  await primeCallUserProfiles([calleeUserId])
  await callkit.core.inviteCall({ calleeUserId, callType })
}

/** 群音视频外呼（请显式传入要邀请的群成员 userId 数组） */
export async function inviteGroupCall(params: {
  groupId: string
  participantIds: string[]
  callType: CALL_TYPE
}): Promise<void> {
  if (!callkit) throw new Error('[CallKit] 尚未挂载到 ChatClient')
  await primeCallUserProfiles(params.participantIds)
  await callkit.core.inviteGroupCall(params)
}

/** 宿主退出登录前调用（不会主动调用 client.logout，登出生命周期归宿主自己控制） */
export async function detachCallKit(): Promise<void> {
  await windows?.dispose()
  windows = null
  const current = callkit
  callkit = null
  if (current) {
    await current.dispose()
  }
}
```

## 应用和 App 通话页如何交换数据 {#app-通话页-json-事件桥协议}

移动 App 的原生视频画面运行在独立全屏路由 `/pages/call/call` 上（尤其传统 uni-app 中 `.nvue` 与 `.vue` 处于**两个独立 JS 上下文**，模块变量不共享）。下面展示默认全屏模式的消息流。仅通过事件传递可序列化的数据，Host、Core 和 RTC 实例留在各自的上下文中。

![宿主打开通话页，页面用 ready 请求状态。宿主下发 view 快照，页面用 action 上报操作。通话结束时宿主隐藏页面，页面回报 closed。](./assets/call-page-events.webp)

::: details 查看完整 Mermaid 源码
```text
sequenceDiagram
    participant Host as 宿主服务层 (attachCallWindow)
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
:::

- **宿主 → 通话页（`em-callkit:view`）**：推送 `CallViewProps` 纯 JSON 快照。
- **通话页 → 宿主（`em-callkit:action`）**：上报 `ready`、`accept`、`refuse`、`hangup`、`back`、`audio-muted`、`video-muted`、`media-command-failed`、`rtc-event`、`group-invite`、`closed`。
- **窗口切换**时，保留路由参数 `ckPage`，作为 `pageId` 随动作回传。同一通话可能多次打开全屏页，`callId` 标识通话，`pageId` 区分页面。模板通过 `em-callkit:window` 请求收起，收到 `collapse` 后卸载舞台并返回。返回失败时由 `cancel-collapse` 恢复。直接关闭活动页可能触发挂断。
- **操作失败**时，模板根据 `acceptResetId` 和 `endResetId` 恢复按钮。入房阶段无法取得凭证或 UID 时，宿主提示并挂断当前通话。仅预取失败时，Core 会在入房前重试。

## `.uvue` 通话页完整模板（uni-app x）

将以下代码保存为 `em-callkit-app-x` 宿主的 `pages/call/call.uvue`：

```vue
<template>
	<view class="page">
		<view v-if="view.visible && !shrinking" class="stage-wrap" :style="stageStyle">
			<em-call-stage :view="view" :theme="theme" @accept="onAccept" @refuse="onRefuse" @hangup="onHangup"
				@audio-changed="onAudioChanged" @video-changed="onVideoChanged" @media-command-failed="onMediaCommandFailed"
				@invite-action="sendAction('group-invite', $event)" @rtc-report="onRtcReport" @join-failed="onJoinFailed" @error="onError" />
			<view v-if="view.canMinimize" class="minimize" :style="minimizeStyle"
				accessibility-label="收起通话" @click.stop="minimize">
				<view class="minimize-disc">
					<agora-call-icon name="collapse" :size="20" />
				</view>
			</view>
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
import { computed, ref, watch, provide, nextTick } from 'vue'
import { onBackPress, onLoad, onUnload } from '@dcloudio/uni-app'
import EmCallStage from '@/uni_modules/em-callkit-app-x/components/em-call-stage/em-call-stage.uvue'
import AgoraCallIcon from '@/uni_modules/em-callkit-app-x/components/agora-call-icon/agora-call-icon.uvue'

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
		videoCommandId: 0
	}
}

const view = ref<Record<string, any>>(emptyView())
let pageId = ''
const shrinking = ref(false)
provide('windowInfo', () => view.value.windowSession)
function minimize() {
	if (view.value.canMinimize && !ending.value && !shrinking.value)
		uni.$emit('em-callkit:window', { type: 'minimize', pageId, callId: pageCallId.value })
}
const failure = ref('')
const safeTop = ref(0)
const topInset = ref(0)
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
	placeholderBackgroundColor: '#1b1e25'
}
// 顶栏已包含安全区，仅在单聊缺少安全区时由页面补状态栏高度。
const stageStyle = computed(() => ({ paddingTop: (!view.value.groupMode && !topInset.value ? safeTop.value : 0) + 'px' }))
const minimizeStyle = computed(() => ({
	top: (view.value.groupMode ? topInset.value + 4 : (topInset.value || safeTop.value) + 6) + 'px'
}))

function handleView(next: any) {
	if (closing.value || !next || typeof next !== 'object') return
	if (pageId && next.pageId !== pageId) return
	if (next.expired) { finish(); return }
	if (shrinking.value) return
	if (next.collapse && pageId && next.callId === pageCallId.value) {
		shrinking.value = true
		nextTick(() => uni.navigateBack({ fail: () => {
			shrinking.value = false
			uni.$emit('em-callkit:window', { type: 'cancel-collapse', pageId, callId: pageCallId.value })
		} }))
		return
	}
	if (pageCallId.value) {
		if (next.callId && next.callId !== pageCallId.value) return
		if (next.visible && next.callId !== pageCallId.value) return
	} else if (next.visible) {
		if (typeof next.callId !== 'string' || !next.callId) return
		pageCallId.value = next.callId
	}
	if (next.endResetId && next.endResetId !== view.value.endResetId) ending.value = false
	view.value = next
	if (next.visible) {
		failure.value = ''
		clearReadyTimer()
	} else if (pageCallId.value) {
		finish()
	}
}

function sendAction(type: string, payload: Record<string, any> = {}) {
	if (type === 'ready') {
		if (!closing.value) (uni as any).$emit(ACTION_EVENT, { type, pageId })
		return
	}
	if (!pageCallId.value || (payload.callId && payload.callId !== pageCallId.value)) return
	if (type !== 'closed' && (closing.value || ending.value)) return
	if (type === 'refuse' || type === 'hangup' || type === 'back') ending.value = true
	;(uni as any).$emit(ACTION_EVENT, { ...payload, type, pageId, callId: pageCallId.value })
}

function endCall(type: string, payload: Record<string, any> = {}) {
	if (closing.value || ending.value || !pageCallId.value ||
		(payload.callId && payload.callId !== pageCallId.value)) return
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

function onAccept(payload: any) {
	sendAction('accept', payload || {})
}
function onRefuse(payload: any) {
	endCall('refuse', payload || {})
}
function onHangup(payload: any) {
	endCall('hangup', payload || {})
}
function onAudioChanged(payload: any) {
	const commandId = Number(payload && payload.commandId) || 0
	sendAction('audio-muted', {
		muted: Boolean(payload && payload.muted),
		...(commandId > 0 ? { commandId } : {})
	})
}
function onVideoChanged(payload: any) {
	const commandId = Number(payload && payload.commandId) || 0
	sendAction('video-muted', {
		muted: Boolean(payload && payload.muted),
		...(commandId > 0 ? { commandId } : {})
	})
}
function onMediaCommandFailed(payload: any) {
	if (!payload || (payload.kind !== 'audio' && payload.kind !== 'video')) return
	sendAction('media-command-failed', {
		kind: payload.kind,
		commandId: Number(payload.commandId) || 0,
		error: String(payload.error || '原生媒体命令失败')
	})
}
function onRtcReport(report: any) {
	if (report && typeof report.type === 'string') sendAction('rtc-event', { report })
}
function onJoinFailed(payload: any) {
	endCall('hangup', { callId: payload.callId })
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
function goBack() {
	finish()
}

watch(() => view.value.visible, (next) => {
	if (!next) finish()
})

onLoad((query: any) => {
	pageId = query?.ckPage || ''
	try {
		const info = (uni as any).getSystemInfoSync()
		safeTop.value = Number(info && info.statusBarHeight) || 0
		topInset.value = Number(info?.safeAreaInsets?.top) || 0
	} catch (error) {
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
	if (closing.value || shrinking.value || !view.value.visible) return false
	if (view.value.accepting) return true
	if (view.value.invitePicker) {
		sendAction('group-invite', { op: 'close' })
		return true
	}
	if (view.value.canMinimize && view.value.backToMinimize) minimize()
	else endCall('back')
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
.minimize {
	z-index: 50;
	position: absolute;
	left: 12px;
	width: 44px;
	height: 44px;
	align-items: center;
	justify-content: center;
}
.minimize-disc {
	width: 36px;
	height: 36px;
	border-radius: 18px;
	background-color: rgba(48, 51, 60, 0.85);
	align-items: center;
	justify-content: center;
}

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

## `.nvue` 通话页完整模板（传统 uni-app）

传统 `.nvue` 不支持 `lang="ts"`，请将以下纯 JS Options API 代码保存为 `em-callkit-app` 宿主的 `pages/call/call.nvue`：

```vue
<template>
	<view class="page">
		<!--
			通话页只接收纯 JSON 快照并回传动作，不接触任何 SDK/Host 实例。
			nvue 页面与 vue 页面处于两个独立 JS 上下文，模块级单例不共享，
			必须由宿主通过 uni.$emit('em-callkit:view') 推送状态、uni.$emit('em-callkit:action') 回传动作。
		-->
		<view v-if="view.visible && !shrinking" class="stage-wrap" :style="stageStyle">
			<em-call-stage :view="view" :theme="theme" @accept="onAccept" @refuse="onRefuse" @hangup="onHangup"
				@audio-changed="onAudioChanged" @video-changed="onVideoChanged" @media-command-failed="onMediaCommandFailed"
				@invite-action="sendAction('group-invite', $event)" @rtc-report="onRtcReport" @join-failed="onJoinFailed" @error="onError" />
			<view v-if="view.canMinimize" class="minimize" :style="minimizeStyle"
				accessibility-label="收起通话" @click.stop="minimize">
				<view class="minimize-disc">
					<agora-call-icon name="collapse" :size="20" />
				</view>
			</view>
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
// nvue 不支持 TypeScript，此处使用纯 JS 并显式导入 .nvue 组件，避免 easycom 漏扫
import EmCallStage from '@/uni_modules/em-callkit-app/components/em-call-stage/em-call-stage.nvue'
import AgoraCallIcon from '@/uni_modules/em-callkit-app/components/agora-call-icon/agora-call-icon.nvue'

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
		videoCommandId: 0
	}
}

export default {
	components: { EmCallStage, AgoraCallIcon },
	provide() { return { windowInfo: () => this.view.windowSession } },
	data() {
		return {
			view: emptyView(),
			failure: '',
			safeTop: 0,
			groupInset: 0,
			pageCallId: '',
			pageId: '',
			shrinking: false,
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
				placeholderBackgroundColor: '#1b1e25'
			}
		}
	},
	computed: {
		stageStyle() {
			// 群聊顶栏已包含安全区。44px 缩小按钮在 52px 顶栏内垂直居中。
			return { paddingTop: (this.view.groupMode ? 0 : this.safeTop) + 'px' }
		},
		minimizeStyle() {
			return { top: (this.view.groupMode ? this.groupInset + 4 : this.safeTop + 6) + 'px' }
		}
	},
	watch: {
		'view.visible'(next) {
			if (!next) this.finish()
		}
	},
	onLoad(query) {
		this.pageId = (query && query.ckPage) || ''
		// #ifdef APP-PLUS
		plus.navigator.setStatusBarStyle('light')
		// #endif
		try {
			const info = uni.getSystemInfoSync()
			this.safeTop = Number(info && info.statusBarHeight) || 0
			this.groupInset = Number(info && info.safeAreaInsets && info.safeAreaInsets.top) || 0
		} catch (error) {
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
		if (this.closing || this.shrinking || !this.view.visible) return false
		if (this.view.accepting) return true
		if (this.view.invitePicker) {
			this.sendAction('group-invite', { op: 'close' })
			return true
		}
		if (this.view.canMinimize && this.view.backToMinimize) this.minimize()
		else this.endCall('back')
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
		minimize() {
			if (!this.view.canMinimize || this.ending || this.shrinking) return
			uni.$emit('em-callkit:window', { type: 'minimize', pageId: this.pageId, callId: this.pageCallId })
		},
		handleView(next) {
			if (this.closing || !next || typeof next !== 'object') return
			if (this.pageId && next.pageId !== this.pageId) return
			if (next.expired) { this.finish(); return }
			if (this.shrinking) return
			if (next.collapse && this.pageId && next.callId === this.pageCallId) {
				this.shrinking = true
				this.$nextTick(() => uni.navigateBack({ fail: () => {
					this.shrinking = false
					uni.$emit('em-callkit:window', { type: 'cancel-collapse', pageId: this.pageId, callId: this.pageCallId })
				} }))
				return
			}
			if (this.pageCallId) {
				if (next.callId && next.callId !== this.pageCallId) return
				if (next.visible && next.callId !== this.pageCallId) return
			} else if (next.visible) {
				if (typeof next.callId !== 'string' || !next.callId) return
				this.pageCallId = next.callId
			}
			if (next.endResetId && next.endResetId !== this.view.endResetId) this.ending = false
			this.view = next
			if (next.visible) {
				this.failure = ''
				this.clearReadyTimer()
			} else if (this.pageCallId) {
				this.finish()
			}
		},
		sendAction(type, payload = {}) {
			if (type === 'ready') {
				if (!this.closing) uni.$emit(ACTION_EVENT, { type, pageId: this.pageId })
				return
			}
			if (!this.pageCallId || (payload.callId && payload.callId !== this.pageCallId)) return
			if (type !== 'closed' && (this.closing || this.ending)) return
			if (type === 'refuse' || type === 'hangup' || type === 'back') this.ending = true
			uni.$emit(ACTION_EVENT, { ...payload, type, pageId: this.pageId, callId: this.pageCallId })
		},
		endCall(type, payload = {}) {
			if (this.closing || this.ending || !this.pageCallId || (payload.callId && payload.callId !== this.pageCallId)) return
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
		onAccept(payload) {
			this.sendAction('accept', payload || {})
		},
		onRefuse(payload) {
			this.endCall('refuse', payload || {})
		},
		onHangup(payload) {
			this.endCall('hangup', payload || {})
		},
		onAudioChanged(payload) {
			const commandId = Number(payload && payload.commandId) || 0
			this.sendAction('audio-muted', {
				muted: Boolean(payload && payload.muted),
				...(commandId > 0 ? { commandId } : {})
			})
		},
		onVideoChanged(payload) {
			const commandId = Number(payload && payload.commandId) || 0
			this.sendAction('video-muted', {
				muted: Boolean(payload && payload.muted),
				...(commandId > 0 ? { commandId } : {})
			})
		},
		onMediaCommandFailed(payload) {
			if (!payload || (payload.kind !== 'audio' && payload.kind !== 'video')) return
			this.sendAction('media-command-failed', {
				kind: payload.kind,
				commandId: Number(payload.commandId) || 0,
				error: String(payload.error || '原生媒体命令失败')
			})
		},
		onRtcReport(report) {
			if (report && typeof report.type === 'string') {
				this.sendAction('rtc-event', { report })
			}
		},
		onJoinFailed(payload) {
			this.endCall('hangup', { callId: payload.callId })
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
		}
	}
}
</script>

<style>
.minimize {
	z-index: 50;
	position: absolute;
	left: 12px;
	width: 44px;
	height: 44px;
	align-items: center;
	justify-content: center;
}
.minimize-disc {
	width: 36px;
	height: 36px;
	border-radius: 18px;
	background-color: rgba(48, 51, 60, 0.85);
	align-items: center;
	justify-content: center;
}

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
