/**
 * useCallKitCore — core 与 Vue 层之间唯一的桥
 *
 * 职责：
 * - 接收 factory 装配好的 CallKitV5Instance，订阅 core 事件
 * - 把 core 快照投影到 singleCall store
 * - 订阅 WebRtcService 的媒体状态
 * - 向业务事件总线广播
 *
 * 不做的事：
 * - 不执行 join / leave / publish（core 已通过 RtcAdapter 驱动）
 * - 不实现信令状态机
 */
import { computed, reactive, ref, type ComputedRef, type Ref } from 'vue'
import {
  CALL_STATUS,
  CALL_TYPE,
  type AnswerCallParams,
  type CallKitCore,
  type CallKitEvent,
  type HangupParams,
  type InviteCallParams,
  type InviteGroupCallParams,
  type RtcReport,
  type SingleCallState,
} from '@easemob-community/callkit-core-v5'
import type { CallKitV5Instance } from '../platform/factory'
import type { WebRtcService } from '../platform/rtc/WebRtcService'
import { DEFAULT_MEDIA_INPUT_STATUS, type MediaInputStatus } from '../platform/rtc/types'
import { useSingleCallStore } from '../store/singleCall'
import { useGlobalCallStore } from '../store/globalCall'
import { useChatClientStore } from '../store/chatClient'
import {
  useGroupCallStore,
  type GroupParticipantView,
  type GroupSessionView,
} from '../store/groupCall'
import {
  startGroupRtcBridge,
  stopGroupRtcBridge,
} from '../modules/groupCall/GroupRtcBridge'
import { resolveGroupProfiles, resolveUserProfiles } from '../services/UserProfileService'
import { callKitEventBus } from '../events/CallKitEventBus'
import { logger } from '../utils/logger'

type CallEventHandler = (event: CallKitEvent) => void

let instance: CallKitV5Instance | null = null
let rtcService: WebRtcService | null = null
let unsubscribeCore: (() => void) | null = null
let mediaUnsubscribers: Array<() => void> = []
let attached = false

const isInitialized = ref(false)
const localStream = ref<MediaStream | null>(null)
const mediaInputStatus = ref<MediaInputStatus>({ ...DEFAULT_MEDIA_INPUT_STATUS })
const lastEvent = ref<CallKitEvent | null>(null)
const autoplayBlocked = ref(false)
const networkOnline = ref(typeof navigator === 'undefined' ? true : navigator.onLine !== false)
const error = ref<{ type: string; error: string; callId?: string; context?: Record<string, any> } | null>(
  null
)

let networkBound = false

function handleNetworkOnline(): void {
  networkOnline.value = true
  logger.info('[useCallKitCore] 网络已恢复')
}

function handleNetworkOffline(): void {
  networkOnline.value = false
  logger.warn('[useCallKitCore] 网络已断开')
}

function bindNetworkWatchers(): void {
  if (networkBound || typeof window === 'undefined') return
  window.addEventListener('online', handleNetworkOnline)
  window.addEventListener('offline', handleNetworkOffline)
  networkOnline.value = navigator.onLine !== false
  networkBound = true
}

function unbindNetworkWatchers(): void {
  if (!networkBound || typeof window === 'undefined') return
  window.removeEventListener('online', handleNetworkOnline)
  window.removeEventListener('offline', handleNetworkOffline)
  networkBound = false
}

const eventLog: CallKitEvent[] = []
const subscribers = new Set<CallEventHandler>()

/** 供组件直接读取的单聊快照（reactive，非 ref） */
interface SingleCallSnapshot {
  status: CALL_STATUS
  callId: string
  channel: string
  type: CALL_TYPE
  callerUserId: string
  calleeUserId: string
  callerDevId: string
  calleeDevId: string
  audioEnabled: boolean
  videoEnabled: boolean
  startTime: number
}

export interface CallKitErrorInfo {
  type: string
  error: string
  callId?: string
  context?: Record<string, any>
}

export interface UseCallKitCoreReturn {
  callState: SingleCallSnapshot
  isInitialized: Ref<boolean>
  localStream: Ref<MediaStream | null>
  mediaInputStatus: Ref<MediaInputStatus>
  autoplayBlocked: Ref<boolean>
  networkOnline: Ref<boolean>
  peerUserId: ComputedRef<string>
  lastEvent: Ref<CallKitEvent | null>
  error: Ref<CallKitErrorInfo | null>
  eventLog: CallKitEvent[]
  groupSession: ComputedRef<GroupSessionView | null>
  groupParticipants: ComputedRef<GroupParticipantView[]>

  attach(nextInstance: CallKitV5Instance, service?: WebRtcService | null): void
  detach(): void
  getCore(): CallKitCore | null
  getRtcService(): WebRtcService | null
  resumeAutoplay(): Promise<void>
  clearError(): void

  inviteCall(params: InviteCallParams): Promise<void>
  answerCall(params: AnswerCallParams): Promise<void>
  hangup(params?: HangupParams): Promise<void>
  inviteGroupCall(params: InviteGroupCallParams): Promise<void>
  inviteMoreParticipants(participantIds: string[]): Promise<void>
  toggleAudio(): void
  toggleVideo(): void
  reportRtcEvent(report: RtcReport): void

  canAccept(): boolean
  canReject(): boolean
  canHangup(): boolean
  isWaitingCalleeAction(): boolean
  isInActiveCall(): boolean
  isInCall(): boolean
  isCalling(): boolean
  isIdle(): boolean

  onCallEvent(handler: CallEventHandler): () => void
}

const callState: SingleCallSnapshot = reactive({
  status: CALL_STATUS.IDLE as CALL_STATUS,
  callId: '',
  channel: '',
  type: CALL_TYPE.VIDEO_1V1 as CALL_TYPE,
  callerUserId: '',
  calleeUserId: '',
  callerDevId: '',
  calleeDevId: '',
  audioEnabled: true,
  videoEnabled: true,
  startTime: 0,
})

function applyCoreState(state: SingleCallState | null | undefined): void {
  if (!state) {
    callState.status = CALL_STATUS.IDLE
    callState.callId = ''
    callState.channel = ''
    callState.callerUserId = ''
    callState.calleeUserId = ''
    callState.callerDevId = ''
    callState.calleeDevId = ''
    callState.audioEnabled = true
    callState.videoEnabled = true
    callState.startTime = 0
    return
  }
  callState.status = state.status
  callState.callId = state.callId || ''
  callState.channel = state.channel || ''
  callState.type = state.type
  callState.callerUserId = state.callerUserId || ''
  callState.calleeUserId = state.calleeUserId || ''
  callState.callerDevId = state.callerDevId || ''
  callState.calleeDevId = state.calleeDevId || ''
  callState.audioEnabled = state.audioEnabled
  callState.videoEnabled = state.videoEnabled
  callState.startTime = state.startTime || 0
}

function applyProfileFromGlobal(userId: string): void {
  const info = useGlobalCallStore().getUserInfo(userId)
  if (!info.nickname && !info.avatarURL) return
  useGroupCallStore().applyProfile(userId, {
    ...(info.nickname ? { nickname: info.nickname } : {}),
    ...(info.avatarURL ? { avatarUrl: info.avatarURL } : {}),
  })
}

function enrichGroupParticipants(userIds: string[]): void {
  const ids = userIds.filter(Boolean)
  if (!ids.length) return
  ids.forEach(applyProfileFromGlobal)
  void resolveUserProfiles(ids).then(() => ids.forEach(applyProfileFromGlobal))
}

/** 已发起过拉取的群组，避免重复请求 */
const requestedGroupProfiles = new Set<string>()

function applyGroupProfileFromCache(groupId?: string): void {
  const id = groupId || useGroupCallStore().session?.groupId
  if (!id) return
  const info = useGlobalCallStore().getGroupInfo(id)
  if (info.groupName) useGroupCallStore().applyGroupName(info.groupName)
  if (info.groupAvatar) useGroupCallStore().setGroupAvatar(info.groupAvatar)
}

/** 群资料兜底：先用缓存补全，缺失时向 Provider 拉一次 */
function ensureGroupProfile(groupId?: string): void {
  const id = groupId || useGroupCallStore().session?.groupId
  if (!id) return
  applyGroupProfileFromCache(id)

  const info = useGlobalCallStore().getGroupInfo(id)
  if (info.groupName || info.groupAvatar || requestedGroupProfiles.has(id)) return

  requestedGroupProfiles.add(id)
  void resolveGroupProfiles([id]).then(() => applyGroupProfileFromCache(id))
}

function syncGroupFromCore(): void {
  if (!instance) return
  const groupStore = useGroupCallStore()
  const session = instance.core.getGroupCallSession()
  if (!session) {
    groupStore.reset()
    return
  }
  groupStore.syncFromCore(session, instance.core.getGroupCallParticipants())
  const callId = instance.core.getSingleCallState()?.callId
  if (callId) groupStore.setCallId(callId)

  const local = groupStore.localParticipant
  if (local) applyProfileFromGlobal(local.userId)

  ensureGroupProfile(session.groupId)
}

function syncFromCore(): void {
  const state = instance?.core.getSingleCallState()
  applyCoreState(state)
  useSingleCallStore().syncFromCore(state)
  syncGroupFromCore()
}

const groupSession = computed<GroupSessionView | null>(() => useGroupCallStore().session)

const groupParticipants = computed<GroupParticipantView[]>(() => {
  const store = useGroupCallStore()
  // 显式读取 mediaRevision，让轨道变化后列表重新求值
  void store.mediaRevision
  return store.participantList
})

const peerUserId = computed(() => {
  const localUserId = (useChatClientStore().getChatClient as any)?.user || ''
  if (localUserId) {
    if (callState.callerUserId === localUserId) return callState.calleeUserId
    if (callState.calleeUserId === localUserId) return callState.callerUserId
  }
  const deviceId = useChatClientStore().getClientDeviceId
  if (deviceId) {
    if (callState.callerDevId === deviceId) return callState.calleeUserId
    if (callState.calleeDevId === deviceId) return callState.callerUserId
  }
  return callState.calleeUserId || callState.callerUserId || ''
})

function buildLegacyPayload(event: CallKitEvent): Record<string, any> {
  const payload = (event as any).payload || {}
  let isLocal = false
  if (typeof payload.isRemote === 'boolean') {
    isLocal = !payload.isRemote
  } else if (typeof payload.isCaller === 'boolean') {
    isLocal = payload.isCaller
  }
  return { ...payload, isLocal }
}

function isGroupActive(): boolean {
  try {
    const session = instance?.core.getGroupCallSession() as any
    if (!session || !(session.groupId || session.callId)) return false
    // core 结束时只把 status 置为 ended、不清 groupId；必须显式排除，
    // 否则首次群通话后单聊的 RTC 离场自动挂断与媒体回写会永久失效
    return session.status !== 'ended'
  } catch {
    return false
  }
}

function handleRtcReport(report: RtcReport): void {
  if (report.type !== 'userLeft') return
  if (isGroupActive()) return
  if (callState.status !== CALL_STATUS.IN_CALL) return

  const uid = (report.payload as any)?.uid
  const userId = (report.payload as any)?.userId
  if (!userId || userId !== peerUserId.value) return

  logger.info('[useCallKitCore] 对端 RTC 离场，主动结束单聊', { uid, userId })
  void instance?.core.hangup({ reason: 'normal' })
}

function handleCoreEvent(event: CallKitEvent): void {
  syncFromCore()

  lastEvent.value = event
  eventLog.push(event)
  if (eventLog.length > 100) eventLog.shift()

  const payload = (event as any).payload || {}
  const globalCallStore = useGlobalCallStore()
  const singleCallStore = useSingleCallStore()
  const groupCallStore = useGroupCallStore()

  switch (event.type) {
    case 'incomingCall': {
      error.value = null
      if (payload.callerUserId && payload.callerInfo) {
        globalCallStore.setUserInfo(payload.callerUserId, payload.callerInfo, 'signal')
      }
      break
    }
    case 'singleCallInvited': {
      error.value = null
      break
    }
    case 'callAccepted':
    case 'singleCallAccepted': {
      if (payload.calleeUserId && payload.calleeInfo) {
        globalCallStore.setUserInfo(payload.calleeUserId, payload.calleeInfo, 'signal')
      }
      break
    }
    case 'groupCallInit': {
      // core 已把本地与被邀请成员写入 GroupCallSession，syncFromCore 已完成投影
      error.value = null
      if (rtcService) startGroupRtcBridge(rtcService)
      ensureGroupProfile(payload.groupId)
      const invitedIds =
        instance?.core
          .getGroupCallParticipants()
          .filter((p) => !p.isLocal)
          .map((p) => p.userId) || []
      enrichGroupParticipants(invitedIds)
      break
    }
    case 'groupCallInvited':
    case 'groupCallStarted':
    case 'groupCallAccepted':
    case 'groupCallConnected': {
      if (rtcService) startGroupRtcBridge(rtcService)
      break
    }
    case 'groupCallEnded':
    case 'groupCallTimeout':
    case 'groupCallRefused':
    case 'groupCallBusy':
    case 'groupCallCanceled': {
      stopGroupRtcBridge()
      groupCallStore.reset()
      globalCallStore.setMinimized(false)
      localStream.value = null
      break
    }
    case 'participantJoined': {
      const userId = payload.userId
      if (userId) enrichGroupParticipants([userId])
      break
    }
    case 'participantLeft': {
      const userId = payload.userId
      if (userId) {
        groupCallStore.markLeft(userId)
        groupCallStore.scheduleRemove(userId, 2000)
      }
      break
    }
    case 'callEnded':
    case 'singleCallEnded': {
      if (groupCallStore.session) {
        stopGroupRtcBridge()
        groupCallStore.reset()
      }
      singleCallStore.reset()
      globalCallStore.setMinimized(false)
      localStream.value = null
      break
    }
    case 'callDurationUpdated': {
      const seconds = Math.floor((payload.duration || 0) / 1000)
      singleCallStore.setDuration(seconds)
      if (groupCallStore.session) groupCallStore.setDuration(seconds)
      break
    }
    case 'localAudioChanged': {
      if (isGroupActive()) groupCallStore.setLocalMedia('audio', !!payload.enabled)
      else singleCallStore.setMediaEnabled('audio', !!payload.enabled)
      break
    }
    case 'localVideoChanged': {
      if (isGroupActive()) groupCallStore.setLocalMedia('video', !!payload.enabled)
      else singleCallStore.setMediaEnabled('video', !!payload.enabled)
      break
    }
    case 'callError': {
      error.value = {
        type: payload.type || 'unknown',
        error: payload.error || '',
        ...(payload.callId ? { callId: payload.callId } : {}),
        ...(payload.context ? { context: payload.context } : {}),
      }
      logger.error('[useCallKitCore] callError', error.value)
      break
    }
    case 'shouldJoinRtc':
    case 'shouldLeaveRtc':
    case 'shouldPublishTracks': {
      // core 已配置 rtcAdapter，这些 RTC 指令由 core 自动执行；Vue 层只保留可诊断日志，不重复调用
      logger.debug(`[useCallKitCore] RTC 指令 ${event.type}（由 core adapter 执行）`, payload)
      break
    }
    case 'rtcReport': {
      handleRtcReport(payload as RtcReport)
      break
    }
    default:
      break
  }

  const legacyPayload = buildLegacyPayload(event)
  callKitEventBus.emit(event.type, legacyPayload)

  for (const handler of Array.from(subscribers)) {
    try {
      handler(event)
    } catch (err) {
      logger.error('[useCallKitCore] subscriber error', err)
    }
  }
}

function subscribeRtcService(service: WebRtcService): void {
  mediaUnsubscribers.push(
    service.subscribeAudioEnabledChange((enabled) => {
      if (!isGroupActive()) useSingleCallStore().setMediaEnabled('audio', enabled)
    })
  )
  mediaUnsubscribers.push(
    service.subscribeVideoEnabledChange((enabled) => {
      if (!isGroupActive()) useSingleCallStore().setMediaEnabled('video', enabled)
    })
  )
  mediaUnsubscribers.push(
    service.subscribeLocalStreamChange((stream) => {
      localStream.value = stream
      // 群聊本地预览直接读 RTC 轨，轨道新建/重建后需要触发一次刷新，
      // 否则本地宫格会停留在“等待画面”或黑屏
      if (isGroupActive()) useGroupCallStore().touchMedia()
    })
  )
  mediaUnsubscribers.push(
    service.subscribeMediaInputStatus((status) => {
      mediaInputStatus.value = status
    })
  )
  mediaUnsubscribers.push(
    service.subscribeAutoplayStatus((status) => {
      autoplayBlocked.value = status.blocked
    })
  )
  // 初始值
  autoplayBlocked.value = service.getAutoplayStatus().blocked
  localStream.value = service.getLocalVideoStream()
  if (service.isAudioEnabled() !== undefined) {
    // 以 core 快照为准，这里只同步真实轨道状态到 store
    useSingleCallStore().setMediaEnabled('audio', service.isAudioEnabled())
  }
  if (service.isVideoEnabled() !== undefined) {
    useSingleCallStore().setMediaEnabled('video', service.isVideoEnabled())
  }
}

function attachInstance(nextInstance: CallKitV5Instance, service?: WebRtcService | null): void {
  if (attached && instance === nextInstance && rtcService === (service || null)) return

  if (attached) detachInstance()

  instance = nextInstance
  rtcService = service || null

  unsubscribeCore = instance.core.onEvent(handleCoreEvent)
  if (rtcService) {
    subscribeRtcService(rtcService)
  }
  bindNetworkWatchers()

  syncFromCore()
  attached = true
  isInitialized.value = true
  logger.info('[useCallKitCore] 已挂载 core')
}

function detachInstance(): void {
  unsubscribeCore?.()
  unsubscribeCore = null
  for (const unsub of mediaUnsubscribers) unsub()
  mediaUnsubscribers = []

  unbindNetworkWatchers()
  requestedGroupProfiles.clear()

  stopGroupRtcBridge()

  instance = null
  rtcService = null
  attached = false
  isInitialized.value = false

  applyCoreState(null)
  useSingleCallStore().reset()
  useGroupCallStore().reset()
  // 资料缓存属于上一次会话（可能已切换账号），必须一并清空，避免串号显示
  useGlobalCallStore().reset()
  localStream.value = null
  mediaInputStatus.value = { ...DEFAULT_MEDIA_INPUT_STATUS }
  autoplayBlocked.value = false
  error.value = null
  logger.info('[useCallKitCore] 已卸载 core')
}

export function useCallKitCore(): UseCallKitCoreReturn {
  return {
    callState,
    isInitialized,
    localStream,
    mediaInputStatus,
    autoplayBlocked,
    networkOnline,
    peerUserId,
    lastEvent,
    error,
    eventLog,
    groupSession,
    groupParticipants,

    attach(nextInstance: CallKitV5Instance, service?: WebRtcService | null): void {
      attachInstance(nextInstance, service)
    },

    detach(): void {
      detachInstance()
    },

    getCore(): CallKitCore | null {
      return instance?.core || null
    },

    getRtcService(): WebRtcService | null {
      return rtcService
    },

    async resumeAutoplay(): Promise<void> {
      if (!rtcService) return
      await rtcService.resumeRemoteAudio()
    },

    clearError(): void {
      error.value = null
    },

    // ── core 控制 API 薄封装 ──
    async inviteCall(params: InviteCallParams): Promise<void> {
      if (!instance) throw new Error('[useCallKitCore] core 未初始化')
      await instance.core.inviteCall(params)
    },

    async answerCall(params: AnswerCallParams): Promise<void> {
      if (!instance) throw new Error('[useCallKitCore] core 未初始化')
      await instance.core.answerCall(params)
    },

    async hangup(params: HangupParams = {}): Promise<void> {
      if (!instance) return
      await instance.core.hangup(params)
    },

    async inviteGroupCall(params: InviteGroupCallParams): Promise<void> {
      if (!instance) throw new Error('[useCallKitCore] core 未初始化')
      await instance.core.inviteGroupCall(params)
    },

    async inviteMoreParticipants(participantIds: string[]): Promise<void> {
      if (!instance) return
      await instance.core.inviteMoreParticipants(participantIds)
    },

    toggleAudio(): void {
      instance?.core.toggleAudio()
    },

    toggleVideo(): void {
      instance?.core.toggleVideo()
    },

    reportRtcEvent(report: RtcReport): void {
      instance?.core.reportRtcEvent(report)
    },

    // ── 谓词 ──
    canAccept(): boolean {
      return instance?.core.canAccept() ?? false
    },
    canReject(): boolean {
      return instance?.core.canReject() ?? false
    },
    canHangup(): boolean {
      return instance?.core.canHangup() ?? false
    },
    isWaitingCalleeAction(): boolean {
      return instance?.core.isWaitingCalleeAction() ?? false
    },
    isInActiveCall(): boolean {
      return instance?.core.isInActiveCall() ?? false
    },
    isInCall(): boolean {
      return instance?.core.isInCall() ?? false
    },
    isCalling(): boolean {
      return instance?.core.isCalling() ?? false
    },
    isIdle(): boolean {
      return instance?.core.isIdle() ?? true
    },

    /** 订阅原始 core 事件（组件卸载时务必退订） */
    onCallEvent(handler: CallEventHandler): () => void {
      subscribers.add(handler)
      return () => subscribers.delete(handler)
    },
  }
}
