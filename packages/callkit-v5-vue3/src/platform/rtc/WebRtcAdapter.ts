/**
 * WebRtcAdapter — callkit-core-v5 的 RtcAdapter 实现
 *
 * 核心职责：
 * - 把 core 的 RTC 指令翻译成 WebRtcService 的原子操作
 * - 提供通话代际守卫：快速挂断/重呼/账号切换后，旧异步操作抛 CallKitRtcCancelledError
 * - 把 Agora 用户事件通过 RtcReport 回写 core
 */
import type {
  JoinRtcParams,
  RtcAdapter,
  RtcReport,
} from '@easemob-community/callkit-core-v5'
import { logger } from '../../utils/logger'
import { WebRtcService } from './WebRtcService'
import type { WebRtcEventHandlers } from './types'

/** core 将 name === 'CallKitRtcCancelledError' 视为正常取消流程 */
export class CallKitRtcCancelledError extends Error {
  name = 'CallKitRtcCancelledError'

  constructor(message = 'RTC operation cancelled by call generation change') {
    super(message)
  }
}

export interface WebRtcAdapterOptions {
  service: WebRtcService
  onReport: (report: RtcReport) => void
  resolveUserId?: (uid: number | string) => Promise<string | undefined> | string | undefined
}

export class WebRtcAdapter implements RtcAdapter {
  private service: WebRtcService
  private onReport: (report: RtcReport) => void
  private resolveUserId?: (uid: number | string) => Promise<string | undefined> | string | undefined

  private generation = 0
  private joined = false
  private published = new Set<'audio' | 'video'>()
  private uidToUserId = new Map<string, string>()
  private userIdToUid = new Map<string, number>()
  private speakingUids = new Set<string>()

  constructor(options: WebRtcAdapterOptions) {
    if (!options?.service) throw new TypeError('[WebRtcAdapter] service 必传')
    if (typeof options.onReport !== 'function') throw new TypeError('[WebRtcAdapter] onReport 必传')

    this.service = options.service
    this.onReport = options.onReport
    this.resolveUserId = options.resolveUserId

    const handlers: WebRtcEventHandlers = {
      onUserJoined: (user) => {
        void this.reportUserEvent('userJoined', user.uid)
      },
      onUserLeft: (user) => {
        void this.reportUserEvent('userLeft', user.uid)
      },
      onUserPublished: (user, mediaType) => {
        void this.reportUserEvent('userPublished', user.uid, mediaType)
      },
      onUserUnpublished: (user, mediaType) => {
        void this.reportUserEvent('userUnpublished', user.uid, mediaType)
      },
      onNetworkQualityChange: (quality) => {
        this.report({ type: 'networkQuality', payload: { quality } })
      },
      onVolumeIndicator: (volumes) => {
        for (const item of volumes) {
          const key = String(item.uid)
          if (item.level > 0) {
            if (!this.speakingUids.has(key)) {
              this.speakingUids.add(key)
              void this.reportUserEvent('speaking', item.uid, undefined, { volume: item.level })
            }
          } else if (this.speakingUids.has(key)) {
            this.speakingUids.delete(key)
            void this.reportUserEvent('stoppedSpeaking', item.uid)
          }
        }
      },
    }
    this.service.setEventHandlers(handlers)
  }

  async joinChannel(params: JoinRtcParams): Promise<void> {
    if (!params || !params.channel) {
      throw new TypeError('[WebRtcAdapter] joinChannel 缺少 channel')
    }
    if (!params.token) {
      throw new TypeError('[WebRtcAdapter] joinChannel 缺少 token')
    }

    const uid = Number(params.uid)
    if (!Number.isFinite(uid) || uid <= 0) {
      throw new TypeError(`[WebRtcAdapter] joinChannel 需要有效数字 uid，收到: ${params.uid}`)
    }

    const generation = ++this.generation

    await this.service.joinChannel({
      channel: params.channel,
      token: params.token,
      uid,
      appId: params.appId,
    })

    this.assertGeneration(generation)

    this.joined = true
    this.report({ type: 'rtcJoined', payload: { uid } })
  }

  async leaveChannel(): Promise<void> {
    this.generation++
    this.speakingUids.clear()
    try {
      await this.service.leaveChannel()
    } finally {
      this.joined = false
      this.published.clear()
      this.report({ type: 'rtcLeft', payload: {} })
    }
  }

  async publishLocalTracks(types: ('audio' | 'video')[]): Promise<void> {
    const generation = this.generation
    const createTypes = (types || []).filter((t) => !this.published.has(t))
    if (!createTypes.length) return

    const tracks: Array<any> = []
    if (createTypes.includes('audio')) {
      tracks.push(await this.service.createAudioTrack())
      this.assertGeneration(generation)
    }
    if (createTypes.includes('video')) {
      tracks.push(await this.service.createVideoTrack())
      this.assertGeneration(generation)
    }

    const published = await this.service.publishTracks(tracks)
    this.assertGeneration(generation)

    // 服务在未入会/代际已变化时会跳过发布；此时不能标记为已发布，
    // 否则 core 认为媒体已就绪，本次通话永远不会再发布这些轨道
    if (!published) {
      logger.warn('[WebRtcAdapter] 轨道未真正发布，保留待发布状态', { types: createTypes })
      return
    }

    createTypes.forEach((t) => this.published.add(t))
    logger.info('[WebRtcAdapter] 本地轨道已发布', { types: createTypes })
  }

  async unpublishLocalTracks(types: ('audio' | 'video')[]): Promise<void> {
    const tracks: Array<any> = []
    for (const type of types || []) {
      if (type === 'audio' && this.service.getLocalAudioTrack()) {
        tracks.push(this.service.getLocalAudioTrack())
      }
      if (type === 'video' && this.service.getLocalVideoTrack()) {
        tracks.push(this.service.getLocalVideoTrack())
      }
    }

    await this.service.unpublishTracks(tracks)
    for (const type of types || []) this.published.delete(type)
  }

  async subscribeRemoteUser(userId: string, mediaType: 'audio' | 'video'): Promise<void> {
    const uid = this.resolveUidFromUserId(userId)
    if (uid == null) {
      logger.warn('[WebRtcAdapter] subscribeRemoteUser 未找到 uid 映射', { userId, mediaType })
      return
    }

    const client = this.service.getClient()
    const user = client?.remoteUsers.find((u) => String(u.uid) === String(uid))
    if (!client || !user) {
      logger.warn('[WebRtcAdapter] subscribeRemoteUser 远端用户不存在', { userId, uid, mediaType })
      return
    }

    try {
      await client.subscribe(user, mediaType)
    } catch (err) {
      logger.error('[WebRtcAdapter] 订阅远端用户失败', { userId, uid, mediaType, err })
      throw err
    }
  }

  async unsubscribeRemoteUser(userId: string, mediaType: 'audio' | 'video'): Promise<void> {
    const uid = this.resolveUidFromUserId(userId)
    const client = this.service.getClient()
    const user = client?.remoteUsers.find((u) => String(u.uid) === String(uid))
    if (!user) return

    if (mediaType === 'audio') user.audioTrack?.stop()
    else user.videoTrack?.stop()
  }

  async setAudioEnabled(enabled: boolean): Promise<void> {
    const generation = this.generation
    await this.service.setAudioEnabled(enabled)
    this.assertGeneration(generation)
    if (this.service.isAudioEnabled() !== enabled) {
      throw new Error(
        `[WebRtcAdapter] 麦克风目标状态 ${enabled} 与实际 ${this.service.isAudioEnabled()} 不一致`
      )
    }
  }

  async setVideoEnabled(enabled: boolean): Promise<void> {
    const generation = this.generation
    await this.service.setVideoEnabled(enabled)
    this.assertGeneration(generation)
    if (this.service.isVideoEnabled() !== enabled) {
      throw new Error(
        `[WebRtcAdapter] 摄像头目标状态 ${enabled} 与实际 ${this.service.isVideoEnabled()} 不一致`
      )
    }
  }

  async switchCamera(deviceId: string): Promise<void> {
    await this.service.switchCamera(deviceId)
  }

  async switchMicrophone(deviceId: string): Promise<void> {
    await this.service.switchMicrophone(deviceId)
  }

  private assertGeneration(generation: number): void {
    if (generation !== this.generation) {
      throw new CallKitRtcCancelledError()
    }
  }

  private resolveUidFromUserId(userId: string): number | null {
    if (!userId) return null
    const mapped = this.userIdToUid.get(userId)
    if (mapped != null) return mapped
    if (/^\d+$/.test(userId)) return Number(userId)
    return null
  }

  private async reportUserEvent(
    type: RtcReport['type'],
    uid: string | number,
    mediaType?: 'audio' | 'video',
    extra?: Record<string, any>
  ): Promise<void> {
    const generation = this.generation
    const key = String(uid)
    let userId = this.uidToUserId.get(key)
    if (!userId && this.resolveUserId) {
      try {
        userId = (await this.resolveUserId(uid)) || undefined
        if (generation !== this.generation) return
        if (userId) this.uidToUserId.set(key, userId)
      } catch (err) {
        if (generation !== this.generation) return
        logger.debug('[WebRtcAdapter] UID → userId 解析失败', { uid, err })
      }
    }

    if (generation !== this.generation) return
    if (userId) {
      this.userIdToUid.set(userId, Number(uid))
    }

    this.report({
      type,
      payload: {
        uid,
        ...(userId ? { userId } : {}),
        ...(mediaType ? { mediaType } : {}),
        ...(extra || {}),
      },
    })
  }

  private report(report: RtcReport): void {
    try {
      this.onReport(report)
    } catch (err) {
      logger.error('[WebRtcAdapter] onReport 回调异常', { report, err })
    }
  }
}
