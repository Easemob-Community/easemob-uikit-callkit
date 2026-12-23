/**
 * WebRtcService — Agora Web SDK 原子能力封装
 *
 * 设计约束：
 * - 不读写任何 store、不 import Vue、不决定通话生命周期。
 * - 单聊/群聊的进入、离开、发布由 callkit-core-v5 通过 RtcAdapter 驱动。
 * - 本地轨道、发布状态、媒体输入监控都收敛在这里，UI 只读取非响应式 track。
 */
import AgoraRTC, {
  type IAgoraRTCClient,
  type IAgoraRTCRemoteUser,
  type ICameraVideoTrack,
  type IMicrophoneAudioTrack,
  type IRemoteAudioTrack,
  type IRemoteVideoTrack,
  type ILocalAudioTrack,
  type ILocalVideoTrack,
} from 'agora-rtc-sdk-ng'
import { logger } from '../../utils/logger'
import {
  DEFAULT_AUTOPLAY_STATUS,
  DEFAULT_ENCODER_CONFIG,
  DEFAULT_MEDIA_INPUT_STATUS,
  type AutoplayStatus,
  type MediaDeviceOption,
  type MediaInputStatus,
  type RemoteUserEvent,
  type VideoEncoderConfig,
  type WebRtcEventHandlers,
  type WebRtcServiceConfig,
} from './types'

/** 连续无输入检测次数达到该阈值才上报（安静/静止画面避免误报） */
const MEDIA_INPUT_INACTIVE_THRESHOLD = 3
const MONITOR_INTERVAL_MS = 1000
const DEVICE_CHECK_EVERY_TICKS = 5

export interface JoinChannelParams {
  channel: string
  token: string
  uid: string | number
  appId?: string
}

export class WebRtcService {
  private client: IAgoraRTCClient | null = null
  private appId = ''
  private config: WebRtcServiceConfig
  private encoderConfig: VideoEncoderConfig
  private handlers: WebRtcEventHandlers = {}

  private localAudioTrack: IMicrophoneAudioTrack | null = null
  private localVideoTrack: ICameraVideoTrack | null = null
  private localVideoStream: MediaStream | null = null

  private audioEnabled = true
  private videoEnabled = true
  private joined = false

  private publishedTracks = new Set<ILocalAudioTrack | ILocalVideoTrack>()

  private audioQueue: Promise<unknown> = Promise.resolve()
  private videoQueue: Promise<unknown> = Promise.resolve()
  private leavePromise: Promise<void> | null = null
  /** 在途 join：core 的 shouldJoinRtc / shouldPublishTracks 并发触发，发布必须等待 join 完成 */
  private joinTask: Promise<void> | null = null
  /** join 串行队列与请求序号，保证同一 Agora Client 上不会并发 join/leave */
  private joinMutex: Promise<unknown> = Promise.resolve()
  private joinRequestSeq = 0

  /** 加入/离开代际：旧异步结果不得回写新通话 */
  private joinGeneration = 0
  /** 通话中请求替换的 Agora Client，挂断后再生效 */
  private pendingClient: IAgoraRTCClient | null = null
  private monitorGeneration = 0
  private monitorTimer: ReturnType<typeof setInterval> | null = null
  private monitorTick = 0
  private audioInactiveCount = 0
  private videoInactiveCount = 0
  private lastVideoFrameHash = -1
  private lastMediaInputStatus: MediaInputStatus = { ...DEFAULT_MEDIA_INPUT_STATUS }

  private audioEnabledListeners = new Set<(enabled: boolean) => void>()
  private videoEnabledListeners = new Set<(enabled: boolean) => void>()
  private localStreamListeners = new Set<(stream: MediaStream | null) => void>()
  private mediaInputListeners = new Set<(status: MediaInputStatus) => void>()
  private remoteEventListeners = new Set<(event: RemoteUserEvent) => void>()

  /** 远端音频播放元素（非响应式，按 uid 缓存） */
  private remoteAudioElements = new Map<
    string,
    { element: HTMLAudioElement; track: IRemoteAudioTrack }
  >()
  private autoplayStatus: AutoplayStatus = { ...DEFAULT_AUTOPLAY_STATUS }
  private autoplayListeners = new Set<(status: AutoplayStatus) => void>()

  constructor(config: WebRtcServiceConfig) {
    this.config = config || {}
    this.appId = this.config.appId || ''
    this.encoderConfig = { ...DEFAULT_ENCODER_CONFIG, ...(this.config.encoderConfig || {}) }
    this.handlers = this.toHandlers(this.config)
  }

  // ──────────────────────────────
  // 初始化与事件
  // ──────────────────────────────

  async initialize(): Promise<void> {
    if (this.client) return

    if (this.config.client) {
      this.client = this.config.client as IAgoraRTCClient
    } else {
      this.client = AgoraRTC.createClient({ mode: 'live', codec: 'h264' })
    }

    try {
      await this.client.setClientRole('host')
    } catch (err) {
      logger.warn('[WebRtcService] setClientRole 失败', err)
    }
    this.bindClientEvents()
    logger.info('[WebRtcService] 初始化完成', { appId: this.appId ? '已设置' : '待服务端下发' })
  }

  setAppId(appId: string): void {
    if (appId) this.appId = appId
  }

  /**
   * 运行期替换 Agora Client（业务自行注入 client 后热更新）。
   * 通话中不立即替换，挂断后自动生效，避免打断正在进行的通话。
   */
  async replaceClient(next: IAgoraRTCClient | null | undefined): Promise<void> {
    if (!next) return
    if (next === this.client) return
    if (this.joined) {
      this.pendingClient = next
      logger.warn('[WebRtcService] 通话中请求替换 Agora Client，将在挂断后生效')
      return
    }
    await this.applyClient(next)
  }

  private async applyClient(next: IAgoraRTCClient): Promise<void> {
    const previous = this.client
    this.client = next
    this.config.client = next
    if (previous && previous !== next) {
      try {
        previous.removeAllListeners()
      } catch (err) {
        logger.warn('[WebRtcService] 解绑旧 Agora Client 监听失败', err)
      }
    }
    try {
      await next.setClientRole('host')
    } catch (err) {
      logger.warn('[WebRtcService] 替换后 setClientRole 失败', err)
    }
    this.bindClientEvents()
    logger.info('[WebRtcService] Agora Client 已替换')
  }

  /** 由 WebRtcAdapter 注入用户事件回调（避免构造期循环依赖） */
  setEventHandlers(handlers: WebRtcEventHandlers): void {
    this.handlers = { ...this.handlers, ...handlers }
  }

  getClient(): IAgoraRTCClient | null {
    return this.client
  }

  getIsJoined(): boolean {
    return this.joined
  }

  isAudioEnabled(): boolean {
    return this.audioEnabled
  }

  isVideoEnabled(): boolean {
    return this.videoEnabled
  }

  private toHandlers(config: WebRtcServiceConfig): WebRtcEventHandlers {
    return {
      onUserJoined: config.onUserJoined,
      onUserLeft: config.onUserLeft,
      onUserPublished: config.onUserPublished,
      onUserUnpublished: config.onUserUnpublished,
      onNetworkQualityChange: config.onNetworkQualityChange,
      onVolumeIndicator: config.onVolumeIndicator,
    }
  }

  private bindClientEvents(): void {
    const client = this.client
    if (!client) return

    client.on('user-joined', (user) => {
      logger.info('[WebRtcService] user-joined', { uid: user.uid })
      this.handlers.onUserJoined?.(user)
      this.notifyRemoteEvent({ type: 'userJoined', uid: user.uid })
    })

    client.on('user-left', (user, reason) => {
      logger.info('[WebRtcService] user-left', { uid: user.uid, reason })
      this.handlers.onUserLeft?.(user, reason)
      this.stopRemoteAudio(user.uid)
      this.notifyRemoteEvent({ type: 'userLeft', uid: user.uid, reason })
    })

    client.on('user-published', async (user, mediaType) => {
      if (mediaType !== 'audio' && mediaType !== 'video') return
      logger.info('[WebRtcService] user-published', { uid: user.uid, mediaType })
      // 订阅所有权：只由本服务自动订阅。core 不会调用 adapter.subscribeRemoteUser，
      // 因此不存在第二订阅者；若未来改为 adapter 手动订阅，必须同时关闭这里，避免重复订阅。
      try {
        await client.subscribe(user, mediaType)
      } catch (err) {
        logger.error('[WebRtcService] 自动订阅失败', { uid: user.uid, mediaType, err })
      }
      // 音频必须由服务在订阅完成后立即播放：UI 侧监听 user-published 时 subscribe 尚未 resolve，
      // getRemoteAudioTrack 取不到轨道，会导致整通通话听不到远端声音。
      if (mediaType === 'audio' && user.audioTrack) {
        await this.playRemoteAudio(user.uid)
      }
      this.handlers.onUserPublished?.(user, mediaType)
      // 订阅完成后再通知，保证监听方读取 remote track 时已可取
      this.notifyRemoteEvent({ type: 'userPublished', uid: user.uid, mediaType })
    })

    client.on('user-unpublished', (user, mediaType) => {
      if (mediaType !== 'audio' && mediaType !== 'video') return
      logger.info('[WebRtcService] user-unpublished', { uid: user.uid, mediaType })
      if (mediaType === 'audio') this.stopRemoteAudio(user.uid)
      this.handlers.onUserUnpublished?.(user, mediaType)
      this.notifyRemoteEvent({ type: 'userUnpublished', uid: user.uid, mediaType })
    })

    // 远端只是关闭摄像头/麦克风（setEnabled(false)）时不会触发 unpublish，
    // 视频会停在最后一帧、群聊静音图标也不会变化；映射为 unpublished/published。
    // 注意：音频只上报状态，不停止已播放的远端音频元素——unmute 会复用同一条轨道。
    client.on('user-info-updated', (uid, message) => {
      if (message === 'mute-video' || message === 'unmute-video') {
        logger.info('[WebRtcService] 远端视频开关', { uid, message })
        this.notifyRemoteEvent({
          type: message === 'mute-video' ? 'userUnpublished' : 'userPublished',
          uid,
          mediaType: 'video',
        })
        return
      }
      if (message === 'mute-audio' || message === 'unmute-audio') {
        logger.info('[WebRtcService] 远端音频开关', { uid, message })
        this.notifyRemoteEvent({
          type: message === 'mute-audio' ? 'userUnpublished' : 'userPublished',
          uid,
          mediaType: 'audio',
        })
      }
    })

    client.on('network-quality', (stats) => {
      this.handlers.onNetworkQualityChange?.(stats.downlinkNetworkQuality ?? 0)
    })

    client.on('volume-indicator', (volumes) => {
      const normalized = (volumes || []).map((v: any) => ({ uid: v.uid, level: v.level }))
      this.handlers.onVolumeIndicator?.(normalized)
      this.notifyRemoteEvent({ type: 'volumeIndicator', volumes: normalized })
    })

    try {
      client.enableAudioVolumeIndicator()
    } catch (err) {
      logger.debug('[WebRtcService] enableAudioVolumeIndicator 失败', err)
    }
  }

  // ──────────────────────────────
  // 频道
  // ──────────────────────────────

  joinChannel(params: JoinChannelParams): Promise<void> {
    // core 的 join/publish 并发触发；所有 join 串行执行，避免同一个 Agora Client
    // 上并发 join/leave 互相把对方踢出频道（快速挂断重呼场景）
    const seq = ++this.joinRequestSeq
    const run = this.joinMutex.then(() => {
      if (seq !== this.joinRequestSeq) {
        logger.warn('[WebRtcService] join 请求已被更新的请求取代，跳过')
        return
      }
      return this.doJoinChannel(params, seq)
    })
    this.joinMutex = run.catch(() => {})
    this.joinTask = run
    return run.finally(() => {
      if (this.joinTask === run) this.joinTask = null
    })
  }

  /** 等待在途 join 完成；返回最终是否已加入频道 */
  private async waitForJoin(): Promise<boolean> {
    if (this.joined) return true
    const task = this.joinTask
    if (!task) return false
    try {
      await task
    } catch (err) {
      logger.debug('[WebRtcService] 等待 join 完成失败', err)
    }
    return this.joined
  }

  /** 等待在途建轨/开关操作结束，避免 leave 之后才完成建轨造成摄像头常亮与状态回写 */
  private async drainMediaQueues(): Promise<void> {
    await Promise.allSettled([this.audioQueue, this.videoQueue])
  }

  /** join 成功后补发布“响铃期间创建但未发布”的轨道 */
  private async flushPendingPublish(): Promise<void> {
    const tracks: Array<ILocalAudioTrack | ILocalVideoTrack> = []
    if (this.audioEnabled && this.localAudioTrack) tracks.push(this.localAudioTrack)
    if (this.videoEnabled && this.localVideoTrack) tracks.push(this.localVideoTrack)
    const pending = tracks.filter((track) => !this.publishedTracks.has(track))
    if (!pending.length) return
    try {
      await this.publishTracks(pending)
    } catch (err) {
      logger.warn('[WebRtcService] join 后补发布轨道失败', err)
    }
  }

  private async doJoinChannel(params: JoinChannelParams, seq: number): Promise<void> {
    await this.initialize()
    if (!this.client) throw new Error('[WebRtcService] Agora Client 未初始化')
    if (!params.channel) throw new TypeError('[WebRtcService] joinChannel 缺少 channel')
    if (!params.token) throw new TypeError('[WebRtcService] joinChannel 缺少 token')

    const uid = Number(params.uid)
    if (!Number.isFinite(uid) || uid <= 0) {
      throw new TypeError(`[WebRtcService] joinChannel 需要有效的数字 uid，收到: ${params.uid}`)
    }

    if (params.appId) this.setAppId(params.appId)
    if (!this.appId) throw new Error('[WebRtcService] 缺少 Agora AppId')

    const generation = ++this.joinGeneration
    logger.info('[WebRtcService] 加入频道', { channel: params.channel, uid })

    // 串行化保证此处不会有另一个 join 正在执行；若上次未正常 leave，先清干净
    if (this.joined) {
      try {
        await this.client.leave()
      } catch (err) {
        logger.debug('[WebRtcService] 重新加入前 leave 失败', err)
      }
      this.joined = false
      this.publishedTracks.clear()
    }

    await this.client.join(this.appId, params.channel, params.token, uid)

    if (generation !== this.joinGeneration || seq !== this.joinRequestSeq) {
      // 已被新的 join/leave 取代。串行化保证此时没有更新 join 正在运行，
      // 因此这里的 leave 不会误踢新通话。
      logger.warn('[WebRtcService] join 完成时已过期，主动离开')
      try {
        await this.client.leave()
      } catch {
        /* noop */
      }
      return
    }

    this.joined = true
    this.startMediaInputMonitor()
    logger.info('[WebRtcService] 已加入频道', { channel: params.channel, uid })
    await this.flushPendingPublish()
  }

  async leaveChannel(): Promise<void> {
    if (this.leavePromise) return this.leavePromise

    const run = async () => {
      this.joinGeneration++
      this.stopMediaInputMonitor()
      this.stopAllRemoteAudio()
      this.setAutoplayStatus({ ...DEFAULT_AUTOPLAY_STATUS })

      // 先等在途建轨/开关结束，避免 leave 之后才完成建轨导致摄像头/麦克风常亮
      await this.drainMediaQueues()

      try {
        await this.unpublishTracks(Array.from(this.publishedTracks))
      } catch (err) {
        logger.warn('[WebRtcService] 离开前取消发布失败', err)
      }

      this.closeLocalTracks()

      if (this.client && this.joined) {
        try {
          await this.client.leave()
        } catch (err) {
          logger.warn('[WebRtcService] client.leave 失败', err)
        }
      }

      this.joined = false
      this.publishedTracks.clear()
      this.audioEnabled = true
      this.videoEnabled = true
      this.notifyAudio(true)
      this.notifyVideo(true)

      // 通话期间挂起的 Client 替换在离场后生效
      const pending = this.pendingClient
      this.pendingClient = null
      if (pending) {
        try {
          await this.applyClient(pending)
        } catch (err) {
          logger.warn('[WebRtcService] 挂断后替换 Agora Client 失败', err)
        }
      }

      logger.info('[WebRtcService] 已离开频道')
    }

    this.leavePromise = run().finally(() => {
      this.leavePromise = null
    })
    return this.leavePromise
  }

  // ──────────────────────────────
  // 发布
  // ──────────────────────────────

  async createAudioTrack(): Promise<IMicrophoneAudioTrack> {
    return this.enqueueAudio(() => this.ensureAudioTrack())
  }

  async createVideoTrack(): Promise<ICameraVideoTrack> {
    return this.enqueueVideo(() => this.ensureVideoTrack())
  }

  /** 发布轨道；返回是否真正发布成功（未入会/已离开时返回 false，调用方不得标记为已发布） */
  async publishTracks(tracks: Array<ILocalAudioTrack | ILocalVideoTrack>): Promise<boolean> {
    if (!tracks.length) return true
    await this.initialize()
    if (!this.client) throw new Error('[WebRtcService] Agora Client 未初始化')

    const generation = this.joinGeneration
    // core 的 join 与 publish 是并发的；这里等 join 真正完成后再发布，
    // 避免 AgoraRTCError INVALID_OPERATION: Can't publish stream, haven't joined yet
    if (!(await this.waitForJoin())) {
      logger.warn('[WebRtcService] 频道尚未加入，跳过本次发布', { count: tracks.length })
      return false
    }
    // 等待期间可能已经挂断/重呼，旧代际的发布必须放弃
    if (generation !== this.joinGeneration || !this.joined) {
      logger.warn('[WebRtcService] 发布时通话代际已变化，跳过本次发布', { count: tracks.length })
      return false
    }

    const pending = tracks.filter((track) => !this.publishedTracks.has(track))
    if (!pending.length) return true

    await this.client.publish(pending)
    pending.forEach((track) => this.publishedTracks.add(track))
    logger.info('[WebRtcService] 发布轨道', { count: pending.length })
    return true
  }

  async unpublishTracks(tracks: Array<ILocalAudioTrack | ILocalVideoTrack>): Promise<void> {
    if (!tracks.length || !this.client) return

    const published = tracks.filter((track) => this.publishedTracks.has(track))
    if (!published.length) return

    try {
      await this.client.unpublish(published)
    } finally {
      published.forEach((track) => this.publishedTracks.delete(track))
    }
    logger.info('[WebRtcService] 取消发布轨道', { count: published.length })
  }

  /** 取消发布指定轨道；Agora 同一媒体类型只允许一条已发布轨道，销毁前必须先取消发布 */
  private async unpublishTrack(track: ILocalAudioTrack | ILocalVideoTrack): Promise<void> {
    if (!this.publishedTracks.has(track)) return
    this.publishedTracks.delete(track)
    if (!this.client) return
    try {
      await this.client.unpublish(track)
      logger.info('[WebRtcService] 已取消发布轨道')
    } catch (err) {
      logger.warn('[WebRtcService] 取消发布轨道失败', err)
    }
  }

  private async ensureAudioTrack(): Promise<IMicrophoneAudioTrack> {
    if (this.localAudioTrack) {
      const ms = this.localAudioTrack.getMediaStreamTrack()
      if (ms && ms.readyState === 'live') {
        await this.localAudioTrack.setEnabled(this.audioEnabled)
        return this.localAudioTrack
      }
      // 死轨：先取消发布再关闭重建，否则 Agora 里仍留着一条已发布的死轨
      await this.unpublishTrack(this.localAudioTrack)
      try {
        this.localAudioTrack.close()
      } catch (err) {
        logger.debug('[WebRtcService] 关闭死音频轨失败', err)
      }
      this.localAudioTrack = null
    }

    const track = await AgoraRTC.createMicrophoneAudioTrack()
    await track.setEnabled(this.audioEnabled)
    this.localAudioTrack = track
    logger.info('[WebRtcService] 音频轨已创建', { enabled: this.audioEnabled })
    return track
  }

  private async ensureVideoTrack(): Promise<ICameraVideoTrack> {
    if (this.localVideoTrack) {
      const ms = this.localVideoTrack.getMediaStreamTrack()
      if (ms && ms.readyState === 'live') {
        await this.localVideoTrack.setEnabled(this.videoEnabled)
        return this.localVideoTrack
      }
      // 死轨：先取消发布再关闭重建，否则 Agora 里仍留着一条已发布的死视频轨，
      // 后续 publish 新视频轨会被拒绝，表现为重新开摄像头后远端一直黑屏
      await this.unpublishTrack(this.localVideoTrack)
      try {
        this.localVideoTrack.close()
      } catch (err) {
        logger.debug('[WebRtcService] 关闭死视频轨失败', err)
      }
      this.localVideoTrack = null
      this.localVideoStream = null
      this.notifyLocalStream(null)
    }

    const track = await AgoraRTC.createCameraVideoTrack({
      encoderConfig: this.encoderConfig as any,
    })
    await track.setEnabled(this.videoEnabled)
    this.localVideoTrack = track
    this.localVideoStream = new MediaStream([track.getMediaStreamTrack()])
    this.notifyLocalStream(this.localVideoStream)
    logger.info('[WebRtcService] 视频轨已创建', {
      enabled: this.videoEnabled,
      encoder: this.encoderConfig,
    })
    return track
  }

  private closeLocalTracks(): void {
    if (this.localAudioTrack) {
      try {
        this.localAudioTrack.close()
      } catch (err) {
        logger.debug('[WebRtcService] 关闭音频轨失败', err)
      }
      this.localAudioTrack = null
    }
    if (this.localVideoTrack) {
      try {
        this.localVideoTrack.close()
      } catch (err) {
        logger.debug('[WebRtcService] 关闭视频轨失败', err)
      }
      this.localVideoTrack = null
    }
    if (this.localVideoStream) {
      this.localVideoStream = null
      this.notifyLocalStream(null)
    }
  }

  // ──────────────────────────────
  // 媒体开关（串行）
  // ──────────────────────────────

  async toggleAudio(): Promise<boolean> {
    const next = !this.audioEnabled
    await this.setAudioEnabled(next)
    return this.audioEnabled
  }

  async toggleVideo(): Promise<boolean> {
    const next = !this.videoEnabled
    await this.setVideoEnabled(next)
    return this.videoEnabled
  }

  async setAudioEnabled(enabled: boolean): Promise<void> {
    await this.enqueueAudio(async () => {
      // 先置目标状态：创建轨道时按正确标志应用
      const prev = this.audioEnabled
      this.audioEnabled = enabled
      try {
        if (enabled) {
          const track = await this.ensureAudioTrack()
          await track.setEnabled(true)
          // 未加入频道（如响铃阶段）只保留本地开启状态，等 join 后由发布指令统一发布
          if (this.joined && this.client && !this.publishedTracks.has(track)) {
            try {
              await this.client.publish(track)
              this.publishedTracks.add(track)
            } catch (err) {
              logger.warn('[WebRtcService] 开启麦克风后发布失败', err)
            }
          }
        } else if (this.localAudioTrack) {
          await this.localAudioTrack.setEnabled(false)
        }
        this.notifyAudio(this.audioEnabled)
        logger.info('[WebRtcService] 麦克风状态', { enabled: this.audioEnabled })
      } catch (err) {
        this.audioEnabled = prev
        this.notifyAudio(prev)
        throw err
      }
    })
  }

  async setVideoEnabled(enabled: boolean): Promise<void> {
    await this.enqueueVideo(async () => {
      // 先置目标状态：避免"先建轨后关闭"把新建视频轨立刻 setEnabled(false) 终结
      const prev = this.videoEnabled
      this.videoEnabled = enabled
      try {
        if (enabled) {
          const track = await this.ensureVideoTrack()
          await track.setEnabled(true)
          // 未加入频道（如响铃阶段）只保留本地开启状态，等 join 后由发布指令统一发布
          if (this.joined && this.client && !this.publishedTracks.has(track)) {
            try {
              await this.client.publish(track)
              this.publishedTracks.add(track)
            } catch (err) {
              logger.warn('[WebRtcService] 开启摄像头后发布失败', err)
            }
          }
        } else if (this.localVideoTrack) {
          await this.localVideoTrack.setEnabled(false)
          const ms = this.localVideoTrack.getMediaStreamTrack()
          if (!ms || ms.readyState !== 'live') {
            // 声网对视频轨 setEnabled(false) 可能终结底层 track：必须先取消发布再销毁，
            // 否则重新开摄像头时新轨会因“已有视频轨发布中”被拒绝，远端一直黑屏
            await this.unpublishTrack(this.localVideoTrack)
            try {
              this.localVideoTrack.close()
            } catch (err) {
              logger.debug('[WebRtcService] 关闭已终结视频轨失败', err)
            }
            this.localVideoTrack = null
            this.localVideoStream = null
            this.notifyLocalStream(null)
          }
        }
        this.notifyVideo(this.videoEnabled)
        logger.info('[WebRtcService] 摄像头状态', { enabled: this.videoEnabled })
      } catch (err) {
        this.videoEnabled = prev
        this.notifyVideo(prev)
        throw err
      }
    })
  }

  async switchCamera(deviceId: string): Promise<void> {
    await this.enqueueVideo(async () => {
      const track = this.localVideoTrack
      if (!track) {
        throw new Error('[WebRtcService] 摄像头未开启，无法切换设备')
      }
      const previous = this.getTrackDeviceId(track)
      try {
        await track.setDevice(deviceId)
        logger.info('[WebRtcService] 已切换摄像头', { deviceId })
      } catch (err) {
        // 切设备失败时尽量切回原设备，避免轨道停留在半切换状态
        logger.warn('[WebRtcService] 切换摄像头失败，尝试回滚', { deviceId, err })
        await this.rollbackDevice(track, previous, deviceId, '摄像头')
        throw err
      }
    })
  }

  async switchMicrophone(deviceId: string): Promise<void> {
    await this.enqueueAudio(async () => {
      const track = this.localAudioTrack
      if (!track) {
        throw new Error('[WebRtcService] 麦克风未开启，无法切换设备')
      }
      const previous = this.getTrackDeviceId(track)
      try {
        await track.setDevice(deviceId)
        logger.info('[WebRtcService] 已切换麦克风', { deviceId })
      } catch (err) {
        logger.warn('[WebRtcService] 切换麦克风失败，尝试回滚', { deviceId, err })
        await this.rollbackDevice(track, previous, deviceId, '麦克风')
        throw err
      }
    })
  }

  /** 读取轨道当前使用的设备 ID（声网未直接暴露 deviceId，只能从底层 MediaStreamTrack 取） */
  private getTrackDeviceId(track: ILocalAudioTrack | ILocalVideoTrack): string {
    try {
      const settings = (track.getMediaStreamTrack() as any)?.getSettings?.()
      return typeof settings?.deviceId === 'string' ? settings.deviceId : ''
    } catch (err) {
      logger.debug('[WebRtcService] 读取轨道设备 ID 失败', err)
      return ''
    }
  }

  /** 设备切换失败后回滚到原设备；回滚失败只记录日志，由调用方继续抛原始错误 */
  private async rollbackDevice(
    track: { setDevice: (deviceId: string) => Promise<void> },
    previous: string,
    target: string,
    label: string
  ): Promise<void> {
    if (!previous || previous === target) return
    try {
      await track.setDevice(previous)
      logger.info(`[WebRtcService] 已回滚${label}设备`, { deviceId: previous })
    } catch (err) {
      logger.error(`[WebRtcService] 回滚${label}设备失败`, err)
    }
  }

  private enqueueAudio<T>(task: () => Promise<T>): Promise<T> {
    const run = this.audioQueue.then(task, task)
    this.audioQueue = run.then(
      () => undefined,
      () => undefined
    )
    return run
  }

  private enqueueVideo<T>(task: () => Promise<T>): Promise<T> {
    const run = this.videoQueue.then(task, task)
    this.videoQueue = run.then(
      () => undefined,
      () => undefined
    )
    return run
  }

  // ──────────────────────────────
  // 轨道读取
  // ──────────────────────────────

  getLocalAudioTrack(): IMicrophoneAudioTrack | null {
    return this.localAudioTrack
  }

  getLocalVideoTrack(): ICameraVideoTrack | null {
    return this.localVideoTrack
  }

  getLocalVideoStream(): MediaStream | null {
    const track = this.localVideoTrack
    if (!track) return null
    const ms = track.getMediaStreamTrack()
    if (!ms || ms.readyState !== 'live') return null
    if (!this.localVideoStream || this.localVideoStream.getVideoTracks()[0] !== ms) {
      this.localVideoStream = new MediaStream([ms])
    }
    return this.localVideoStream
  }

  getRemoteVideoTrack(uid: string | number): IRemoteVideoTrack | null {
    const user = this.client?.remoteUsers.find((u) => String(u.uid) === String(uid))
    return user?.videoTrack || null
  }

  getRemoteAudioTrack(uid: string | number): IRemoteAudioTrack | null {
    const user = this.client?.remoteUsers.find((u) => String(u.uid) === String(uid))
    return user?.audioTrack || null
  }

  getRemoteUsers(): IAgoraRTCRemoteUser[] {
    return this.client?.remoteUsers ? [...this.client.remoteUsers] : []
  }

  // ──────────────────────────────
  // 远端音频播放（autoplay 守卫）
  // ──────────────────────────────

  /** 播放远端音频（浏览器拦截自动播放时记录 blocked 状态，供 UI 提示并恢复） */
  async playRemoteAudio(uid: string | number): Promise<void> {
    if (typeof document === 'undefined') return

    const track = this.getRemoteAudioTrack(uid)
    if (!track) {
      logger.warn('[WebRtcService] 远端音频轨未就绪', { uid })
      return
    }

    const key = String(uid)
    try {
      const mediaStreamTrack = track.getMediaStreamTrack()
      if (!mediaStreamTrack) {
        logger.warn('[WebRtcService] 远端音频 MediaStreamTrack 不可用', { uid })
        return
      }

      let entry = this.remoteAudioElements.get(key)
      if (!entry) {
        const element = document.createElement('audio')
        element.autoplay = true
        element.setAttribute('playsinline', 'true')
        element.style.display = 'none'
        element.srcObject = new MediaStream([mediaStreamTrack])
        document.body.appendChild(element)
        entry = { element, track }
        this.remoteAudioElements.set(key, entry)
      } else if (entry.track !== track) {
        entry.element.srcObject = new MediaStream([mediaStreamTrack])
        entry.track = track
      }

      try {
        await entry.element.play()
      } catch (err) {
        this.handleAutoplayError(err, uid)
      }
    } catch (err) {
      this.handleAutoplayError(err, uid)
    }
  }

  stopRemoteAudio(uid: string | number): void {
    const key = String(uid)
    const entry = this.remoteAudioElements.get(key)
    if (!entry) return
    this.remoteAudioElements.delete(key)
    try {
      entry.track.stop()
    } catch (err) {
      logger.debug('[WebRtcService] 停止远端音频失败', { uid: key, err })
    }
    try {
      entry.element.pause()
      entry.element.remove()
    } catch (err) {
      logger.debug('[WebRtcService] 移除远端音频元素失败', { uid: key, err })
    }
  }

  stopAllRemoteAudio(): void {
    for (const key of Array.from(this.remoteAudioElements.keys())) {
      this.stopRemoteAudio(key)
    }
  }

  /** 用户手势后恢复所有远端音频播放 */
  async resumeRemoteAudio(): Promise<void> {
    const users = this.getRemoteUsers()
    const withAudio = users.filter((user) => !!user.audioTrack)
    if (!withAudio.length) {
      logger.debug('[WebRtcService] 暂无可恢复的远端音频')
      return
    }

    // 先复位，任一用户仍被拦截会重新置为 blocked
    this.setAutoplayStatus({ ...DEFAULT_AUTOPLAY_STATUS })
    for (const user of withAudio) {
      await this.playRemoteAudio(user.uid)
    }
  }

  getAutoplayStatus(): AutoplayStatus {
    return { ...this.autoplayStatus }
  }

  subscribeAutoplayStatus(cb: (status: AutoplayStatus) => void): () => void {
    this.autoplayListeners.add(cb)
    cb({ ...this.autoplayStatus })
    return () => this.autoplayListeners.delete(cb)
  }

  private handleAutoplayError(err: unknown, uid: string | number): void {
    const name = (err as any)?.name
    const message = (err as any)?.message || String(err)
    const blocked =
      name === 'NotAllowedError' ||
      /not allowed|play\(\) failed|autoplay|user gesture/i.test(message)

    if (blocked) {
      this.setAutoplayStatus({ blocked: true, error: message })
      logger.warn('[WebRtcService] 远端音频自动播放被浏览器阻止', { uid, name, message })
      return
    }
    logger.error('[WebRtcService] 播放远端音频失败', { uid, name, message })
  }

  private setAutoplayStatus(status: AutoplayStatus): void {
    const prev = this.autoplayStatus
    if (prev.blocked === status.blocked && (prev.error || '') === (status.error || '')) return
    this.autoplayStatus = { ...status }
    for (const cb of this.autoplayListeners) {
      try {
        cb({ ...this.autoplayStatus })
      } catch (err) {
        logger.warn('[WebRtcService] autoplay listener error', err)
      }
    }
  }

  // ──────────────────────────────
  // 订阅
  // ──────────────────────────────

  subscribeAudioEnabledChange(cb: (enabled: boolean) => void): () => void {
    this.audioEnabledListeners.add(cb)
    return () => this.audioEnabledListeners.delete(cb)
  }

  subscribeVideoEnabledChange(cb: (enabled: boolean) => void): () => void {
    this.videoEnabledListeners.add(cb)
    return () => this.videoEnabledListeners.delete(cb)
  }

  subscribeLocalStreamChange(cb: (stream: MediaStream | null) => void): () => void {
    this.localStreamListeners.add(cb)
    return () => this.localStreamListeners.delete(cb)
  }

  subscribeMediaInputStatus(cb: (status: MediaInputStatus) => void): () => void {
    this.mediaInputListeners.add(cb)
    cb({ ...this.lastMediaInputStatus })
    return () => this.mediaInputListeners.delete(cb)
  }

  /** 附加订阅远端用户事件；不覆盖 WebRtcAdapter 注入的 handlers */
  subscribeRemoteEvents(cb: (event: RemoteUserEvent) => void): () => void {
    this.remoteEventListeners.add(cb)
    return () => this.remoteEventListeners.delete(cb)
  }

  private notifyRemoteEvent(event: RemoteUserEvent): void {
    for (const cb of this.remoteEventListeners) {
      try {
        cb(event)
      } catch (err) {
        logger.warn('[WebRtcService] remote event listener error', err)
      }
    }
  }

  private notifyAudio(enabled: boolean): void {
    this.audioEnabled = enabled
    for (const cb of this.audioEnabledListeners) {
      try {
        cb(enabled)
      } catch (err) {
        logger.warn('[WebRtcService] audio listener error', err)
      }
    }
  }

  private notifyVideo(enabled: boolean): void {
    this.videoEnabled = enabled
    for (const cb of this.videoEnabledListeners) {
      try {
        cb(enabled)
      } catch (err) {
        logger.warn('[WebRtcService] video listener error', err)
      }
    }
  }

  private notifyLocalStream(stream: MediaStream | null): void {
    for (const cb of this.localStreamListeners) {
      try {
        cb(stream)
      } catch (err) {
        logger.warn('[WebRtcService] local stream listener error', err)
      }
    }
  }

  private notifyMediaInput(status: MediaInputStatus): void {
    this.lastMediaInputStatus = { ...status }
    for (const cb of this.mediaInputListeners) {
      try {
        cb({ ...status })
      } catch (err) {
        logger.warn('[WebRtcService] media input listener error', err)
      }
    }
  }

  // ──────────────────────────────
  // 媒体输入监控
  // ──────────────────────────────

  async checkMediaInputDevices(): Promise<{ hasCamera: boolean | null; hasMicrophone: boolean }> {
    // videoEnabled 默认是 true，只有实际创建了视频轨才需要检测摄像头。
    let hasCamera: boolean | null = null
    let hasMicrophone = false
    if (this.localVideoTrack && this.videoEnabled) {
      try {
        const cameras = await AgoraRTC.getCameras(true)
        hasCamera = cameras.length > 0
      } catch (err) {
        logger.debug('[WebRtcService] 枚举摄像头失败', err)
      }
    }
    try {
      const microphones = await AgoraRTC.getMicrophones(true)
      hasMicrophone = microphones.length > 0
    } catch (err) {
      logger.debug('[WebRtcService] 枚举麦克风失败', err)
    }
    return { hasCamera, hasMicrophone }
  }

  /** 枚举可切换的摄像头/麦克风（Web 真实支持的能力） */
  async getDevices(includeCamera = !this.joined || !!this.localVideoTrack): Promise<{ cameras: MediaDeviceOption[]; microphones: MediaDeviceOption[] }> {
    let cameras: MediaDeviceOption[] = []
    let microphones: MediaDeviceOption[] = []
    if (includeCamera) {
      try {
        const list = await AgoraRTC.getCameras()
        cameras = (list || []).map((device: any) => ({
          deviceId: String(device.deviceId || ''),
          label: String(device.label || device.deviceId || ''),
          kind: 'videoinput' as const,
        }))
      } catch (err) {
        logger.warn('[WebRtcService] 获取摄像头列表失败', err)
      }
    }
    try {
      const list = await AgoraRTC.getMicrophones(!includeCamera)
      microphones = (list || []).map((device: any) => ({
        deviceId: String(device.deviceId || ''),
        label: String(device.label || device.deviceId || ''),
        kind: 'audioinput' as const,
      }))
    } catch (err) {
      logger.warn('[WebRtcService] 获取麦克风列表失败', err)
    }
    return { cameras, microphones }
  }

  startMediaInputMonitor(): void {
    this.stopMediaInputMonitor()
    const generation = ++this.monitorGeneration
    this.monitorTick = 0
    this.audioInactiveCount = 0
    this.videoInactiveCount = 0
    this.lastVideoFrameHash = -1

    this.monitorTimer = setInterval(() => {
      void this.runMonitorTick(generation)
    }, MONITOR_INTERVAL_MS)
  }

  stopMediaInputMonitor(): void {
    this.monitorGeneration++
    if (this.monitorTimer) {
      clearInterval(this.monitorTimer)
      this.monitorTimer = null
    }
  }

  private async runMonitorTick(generation: number): Promise<void> {
    if (generation !== this.monitorGeneration) return
    this.monitorTick++

    const next: MediaInputStatus = { ...this.lastMediaInputStatus }

    if (this.monitorTick === 1 || this.monitorTick % DEVICE_CHECK_EVERY_TICKS === 0) {
      const devices = await this.checkMediaInputDevices()
      if (generation !== this.monitorGeneration) return
      next.hasCamera = devices.hasCamera
      next.hasMicrophone = devices.hasMicrophone
    }

    // 音频输入
    if (this.localAudioTrack && this.audioEnabled) {
      let active = false
      try {
        active = this.localAudioTrack.getVolumeLevel() > 0.001
      } catch (err) {
        logger.debug('[WebRtcService] 读取音量失败', err)
      }
      this.audioInactiveCount = active ? 0 : this.audioInactiveCount + 1
      if (this.audioInactiveCount >= MEDIA_INPUT_INACTIVE_THRESHOLD) next.audioInputActive = false
      else if (active) next.audioInputActive = true
    } else {
      this.audioInactiveCount = 0
    }

    // 视频输入：优先用声网采集帧率判断（静止画面也会持续出帧）；
    // Safari/Firefox 无 captureFrameRate 时回退到帧内容变化
    if (this.localVideoTrack && this.videoEnabled) {
      const active = this.checkVideoInputActive()
      if (active !== null) {
        this.videoInactiveCount = active ? 0 : this.videoInactiveCount + 1
        if (this.videoInactiveCount >= MEDIA_INPUT_INACTIVE_THRESHOLD) next.videoInputActive = false
        else if (active) next.videoInputActive = true
      }
    } else {
      this.videoInactiveCount = 0
      this.lastVideoFrameHash = -1
      next.hasCamera = null
      next.videoInputActive = null
    }

    if (this.hasMediaInputChanged(next)) {
      this.notifyMediaInput(next)
    }
  }

  /** 视频是否有输入：优先采集帧率，缺失时回退帧内容变化；null 表示无法判断 */
  private checkVideoInputActive(): boolean | null {
    if (!this.localVideoTrack) return null
    try {
      const stats = (this.localVideoTrack as any).getStats?.()
      const captureRate = Number(stats?.captureFrameRate)
      // Safari / Firefox 不提供 captureFrameRate，返回的是 NaN
      if (Number.isFinite(captureRate)) return captureRate > 0
    } catch (err) {
      logger.debug('[WebRtcService] 读取视频采集统计失败', err)
    }

    const hash = this.readVideoFrameHash()
    if (hash === null) return null
    const changed = hash !== this.lastVideoFrameHash
    this.lastVideoFrameHash = hash
    return changed
  }

  private readVideoFrameHash(): number | null {
    if (!this.localVideoTrack) return null
    try {
      const frame = this.localVideoTrack.getCurrentFrameData()
      const data = frame?.data
      if (!data || !data.length) return null
      let hash = 0
      // 均匀采样约 1024 个字节，避免只看固定偏移导致小范围画面变化漏检
      const stride = Math.max(4, Math.floor(data.length / 1024))
      for (let i = 0; i < data.length; i += stride) {
        hash = (hash * 31 + data[i]) | 0
      }
      return hash
    } catch (err) {
      logger.debug('[WebRtcService] 读取视频帧失败', err)
      return null
    }
  }

  private hasMediaInputChanged(next: MediaInputStatus): boolean {
    const prev = this.lastMediaInputStatus
    return (
      next.hasCamera !== prev.hasCamera ||
      next.hasMicrophone !== prev.hasMicrophone ||
      next.audioInputActive !== prev.audioInputActive ||
      next.videoInputActive !== prev.videoInputActive
    )
  }

  // ──────────────────────────────
  // 销毁
  // ──────────────────────────────

  async destroy(): Promise<void> {
    // 先作废排队/在途 join，避免销毁后 join 完成又把 joined 置回 true
    this.joinRequestSeq++
    this.pendingClient = null
    this.stopMediaInputMonitor()
    try {
      await this.leaveChannel()
    } catch (err) {
      logger.warn('[WebRtcService] destroy 时离开频道失败', err)
    }

    if (this.client) {
      try {
        this.client.removeAllListeners()
      } catch (err) {
        logger.debug('[WebRtcService] removeAllListeners 失败', err)
      }
      this.client = null
    }

    this.audioEnabledListeners.clear()
    this.videoEnabledListeners.clear()
    this.localStreamListeners.clear()
    this.mediaInputListeners.clear()
    this.autoplayListeners.clear()
    // 群聊桥接等订阅方也在这里解绑，避免销毁后仍收到事件
    this.remoteEventListeners.clear()
    this.stopAllRemoteAudio()
    this.autoplayStatus = { ...DEFAULT_AUTOPLAY_STATUS }
    this.lastMediaInputStatus = { ...DEFAULT_MEDIA_INPUT_STATUS }
    this.monitorTick = 0
    this.audioInactiveCount = 0
    this.videoInactiveCount = 0
    this.lastVideoFrameHash = -1
    this.publishedTracks.clear()
    this.joined = false
    logger.info('[WebRtcService] 已销毁')
  }
}
