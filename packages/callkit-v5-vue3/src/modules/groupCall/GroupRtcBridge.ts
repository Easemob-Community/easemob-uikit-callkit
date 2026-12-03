/**
 * GroupRtcBridge — 群聊远端媒体投影桥（非响应式）
 *
 * 职责：
 * - 附加订阅 WebRtcService 的远端用户事件（不覆盖 WebRtcAdapter 的 handlers）
 * - 把 uid 解析为 userId，写入群聊 store 的媒体标志
 * - 在非响应式 Map 中持有远端视频 track，供 UI 读取并渲染
 *
 * 不做的事：
 * - 不调用 core.reportRtcEvent（RTC 上报由 WebRtcAdapter 单一路径完成）
 * - 不 join / leave / publish
 * - 不把 track 放进响应式 store
 */
import type { ICameraVideoTrack, IRemoteVideoTrack } from 'agora-rtc-sdk-ng'
import type { WebRtcService } from '../../platform/rtc/WebRtcService'
import type { RemoteUserEvent } from '../../platform/rtc/types'
import { useGroupCallStore } from '../../store/groupCall'
import { useChatClientStore } from '../../store/chatClient'
import { useGlobalCallStore } from '../../store/globalCall'
import { resolveUserProfiles } from '../../services/UserProfileService'
import { logger } from '../../utils/logger'

interface BridgeState {
  service: WebRtcService | null
  unsubscribe: (() => void) | null
  uidToUserId: Map<string, string>
  pendingResolution: Map<string, Promise<string | null>>
  remoteVideoTracks: Map<string, IRemoteVideoTrack>
}

const bridge: BridgeState = {
  service: null,
  unsubscribe: null,
  uidToUserId: new Map(),
  pendingResolution: new Map(),
  remoteVideoTracks: new Map(),
}

/** 聊天客户端上的 SDK5 RTC uid 映射能力（运行时可选） */
type ClientWithRtcUidMapping = {
  getUserIdsWithRTCUids?: (uids: Array<number | string>) => Promise<Record<string, string>>
}

function getClient(): ClientWithRtcUidMapping | null {
  const client = useChatClientStore().getChatClient as ClientWithRtcUidMapping | null
  return client || null
}

function lookupLocalUserId(): string {
  return (useChatClientStore().getChatClient as any)?.user || ''
}

function normalizeUid(uid: number | string): string {
  return String(uid)
}

async function resolveUserId(uid: number | string): Promise<string | null> {
  const key = normalizeUid(uid)
  const cached = bridge.uidToUserId.get(key)
  if (cached) return cached

  const pending = bridge.pendingResolution.get(key)
  if (pending) return pending

  const client = getClient()
  if (!client?.getUserIdsWithRTCUids) {
    logger.warn('[GroupRtcBridge] 当前 SDK5 client 不支持 getUserIdsWithRTCUids', { uid: key })
    return null
  }

  // SDK 要求传合法数字 UID，字符串会被判为非法参数
  const numericUid = Number(key)
  if (!Number.isFinite(numericUid)) {
    logger.warn('[GroupRtcBridge] 非法 RTC uid，无法解析 userId', { uid: key })
    return null
  }

  const task = (async () => {
    try {
      const result = await client.getUserIdsWithRTCUids!([numericUid])
      const userId = result?.[numericUid] ? String(result[numericUid]) : ''
      if (!userId) return null
      bridge.uidToUserId.set(key, userId)
      return userId
    } catch (err) {
      logger.warn('[GroupRtcBridge] uid 解析失败', { uid: key, err })
      return null
    } finally {
      bridge.pendingResolution.delete(key)
    }
  })()

  bridge.pendingResolution.set(key, task)
  return task
}

function enrichProfile(userId: string): void {
  const store = useGroupCallStore()
  const info = useGlobalCallStore().getUserInfo(userId)
  if (info.nickname || info.avatarURL) {
    store.applyProfile(userId, {
      ...(info.nickname ? { nickname: info.nickname } : {}),
      ...(info.avatarURL ? { avatarUrl: info.avatarURL } : {}),
    })
  }
  void resolveUserProfiles([userId]).then(() => {
    const profile = useGlobalCallStore().getUserInfo(userId)
    if (!profile.nickname && !profile.avatarURL) return
    useGroupCallStore().applyProfile(userId, {
      ...(profile.nickname ? { nickname: profile.nickname } : {}),
      ...(profile.avatarURL ? { avatarUrl: profile.avatarURL } : {}),
    })
  })
}

function currentSessionId(): string {
  return useGroupCallStore().session?.sessionId || ''
}

/** 异步 uid 解析返回后，确认仍处于发起解析时的同一场群通话 */
function isSameSession(sessionId: string): boolean {
  const store = useGroupCallStore()
  return !!store.session && (store.session.sessionId || '') === sessionId
}

function handleUserJoined(uid: number | string): void {
  const sessionId = currentSessionId()
  void resolveUserId(uid).then((userId) => {
    if (!userId || !isSameSession(sessionId)) return
    const store = useGroupCallStore()
    store.setRemoteUid(userId, uid)
    // 视频可能先于参与者事件到达，这里补一次相机状态，避免 tile 一直显示占位
    if (bridge.remoteVideoTracks.has(userId)) {
      store.setRemoteMedia(userId, { isCameraOn: true })
    }
    store.touchMedia()
    enrichProfile(userId)
  })
}

function handleUserLeft(uid: number | string): void {
  bridge.service?.stopRemoteAudio?.(uid)
  const sessionId = currentSessionId()
  void resolveUserId(uid).then((userId) => {
    if (!userId || !isSameSession(sessionId)) return
    const store = useGroupCallStore()
    const participant = store.getParticipant(userId)
    if (!participant) return
    bridge.remoteVideoTracks.delete(userId)
    store.markLeft(userId)
    store.scheduleRemove(userId, 2000)
  })
}

function handleVideoPublished(uid: number | string): void {
  const sessionId = currentSessionId()
  void resolveUserId(uid).then((userId) => {
    if (!userId || !bridge.service || !isSameSession(sessionId)) return
    const store = useGroupCallStore()
    store.setRemoteUid(userId, uid)
    const track = bridge.service.getRemoteVideoTrack(uid)
    if (track) bridge.remoteVideoTracks.set(userId, track)
    // 不能因为 participants 里暂时没有这个人就丢弃轨道：
    // RTC 的 user-published 常常早于 IM 的 participantJoined，晚到的参与者需要能直接读到已缓存的轨道
    store.setRemoteMedia(userId, { isCameraOn: !!track })
    store.touchMedia()
  })
}

function handleRemoteEvent(event: RemoteUserEvent): void {
  switch (event.type) {
    case 'userJoined':
      handleUserJoined(event.uid)
      break
    case 'userLeft':
      handleUserLeft(event.uid)
      break
    case 'userPublished':
      if (event.mediaType === 'video') {
        handleVideoPublished(event.uid)
      } else {
        const sessionId = currentSessionId()
        void resolveUserId(event.uid).then((userId) => {
          if (userId && isSameSession(sessionId)) {
            useGroupCallStore().setRemoteMedia(userId, { isMuted: false })
          }
          void bridge.service?.playRemoteAudio?.(event.uid)
        })
      }
      break
    case 'userUnpublished':
      if (event.mediaType === 'video') {
        const sessionId = currentSessionId()
        void resolveUserId(event.uid).then((userId) => {
          if (!userId || !isSameSession(sessionId)) return
          bridge.remoteVideoTracks.delete(userId)
          const store = useGroupCallStore()
          store.setRemoteMedia(userId, { isCameraOn: false })
          store.touchMedia()
        })
      } else {
        bridge.service?.stopRemoteAudio?.(event.uid)
        const sessionId = currentSessionId()
        void resolveUserId(event.uid).then((userId) => {
          if (userId && isSameSession(sessionId)) {
            useGroupCallStore().setRemoteMedia(userId, { isMuted: true })
          }
        })
      }
      break
    case 'volumeIndicator': {
      const store = useGroupCallStore()
      for (const item of event.volumes || []) {
        const key = normalizeUid(item.uid)
        const userId = bridge.uidToUserId.get(key)
        if (!userId || userId === lookupLocalUserId()) continue
        store.setRemoteMedia(userId, { isSpeaking: item.level > 0 })
      }
      break
    }
    default:
      break
  }
}

export function startGroupRtcBridge(service: WebRtcService): void {
  if (bridge.service === service && bridge.unsubscribe) return
  stopGroupRtcBridge()
  bridge.service = service
  bridge.unsubscribe = service.subscribeRemoteEvents(handleRemoteEvent)
  logger.info('[GroupRtcBridge] 已启动')
}

export function stopGroupRtcBridge(): void {
  bridge.unsubscribe?.()
  bridge.unsubscribe = null
  bridge.service = null
  bridge.uidToUserId.clear()
  bridge.pendingResolution.clear()
  bridge.remoteVideoTracks.clear()
}

export function isGroupRtcBridgeStarted(): boolean {
  return !!bridge.service
}

export function getRemoteVideoTrack(userId: string): IRemoteVideoTrack | null {
  return bridge.remoteVideoTracks.get(userId) || null
}

export function getLocalVideoTrack(): ICameraVideoTrack | null {
  return bridge.service?.getLocalVideoTrack() || null
}

/** 供 UI 在 track 替换后主动刷新（例如重新订阅导致的同一 uid 新 track） */
export function refreshRemoteVideoTrack(userId: string, uid: number | string): IRemoteVideoTrack | null {
  if (!bridge.service) return null
  const track = bridge.service.getRemoteVideoTrack(uid)
  if (track) bridge.remoteVideoTracks.set(userId, track)
  else bridge.remoteVideoTracks.delete(userId)
  return track
}
