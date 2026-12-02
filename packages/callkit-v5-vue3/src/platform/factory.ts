/**
 * Web / Vue3 平台的 CallKit 装配入口。
 *
 * 单一装配点：SDK5 ChatClient → SDK5IMAdapter → WebRtcAdapter → CallKitCore。
 * RTC 指令由 core 自动驱动，Vue 层不得重复 join / leave / publish。
 */
import {
  CallKitCore,
  type CallKitEvent,
  type Logger,
  type RtcAdapter,
  type RtcReport,
} from '@easemob-community/callkit-core-v5'
import {
  createSDK5IMAdapter,
  type SDK5ChatClient,
  type SDK5IMAdapter,
} from './im/SDK5IMConnectionAdapter'
import { WebRtcAdapter } from './rtc/WebRtcAdapter'
import type { WebRtcService } from './rtc/WebRtcService'
import { invalidateProfileRequests } from '../services/UserProfileService'

export interface CallKitV5UserProfile {
  userId: string
  nickname?: string
  avatarURL?: string
}

export interface CreateCallKitV5Options {
  /** 已登录的 easemob-websdk 5.x ChatClient（必须注册 ChatManager） */
  client: SDK5ChatClient
  /** 当前用户资料，用于 invite 携带 callerInfo / answerCall 回传 calleeInfo 的兜底 */
  userProfile?: CallKitV5UserProfile
  /**
   * RTC 适配器（完全自定义 RTC 所有权时使用）。
   * 与 `rtcService` 二选一；两者都传时以 `rtcAdapter` 为准。
   */
  rtcAdapter?: RtcAdapter
  /**
   * Web RTC 服务。传入后 factory 自动创建 WebRtcAdapter 并把 RTC 上报接回 core。
   * 推荐用法：Provider 创建 service 后传入，UI 层共享同一 service 读取本地/远端轨道。
   */
  rtcService?: WebRtcService
  /** 数字 RTC UID → IM userId 解析（默认使用 IM adapter 的 getUserIdsWithRTCUids） */
  resolveUserIdByRtcUid?: (uid: number | string) => Promise<string | undefined> | string | undefined
  /** 通话事件回调 */
  onEvent?: (event: CallKitEvent) => void
  /** 邀请超时（毫秒），默认交给 Core（30000） */
  inviteTimeout?: number
  logger?: Logger
}

export interface CallKitV5Instance {
  core: CallKitCore
  imAdapter: SDK5IMAdapter
  rtcAdapter?: RtcAdapter
  /** 账号切换：先移除旧 client 的 handler，再热更新 Core */
  updateClient: (client: SDK5ChatClient) => void
  /** 释放顺序：Core 内部会先清理本地资源，再调用 rtcAdapter.leaveChannel */
  dispose: () => Promise<void>
}

/**
 * 创建 Vue3 / Web CallKit 实例。
 *
 * 不要在组件或其他 store 中再次 `new CallKitCore`。
 */
export function createCallKitV5(options: CreateCallKitV5Options): CallKitV5Instance {
  if (!options || !options.client) {
    throw new TypeError('[createCallKitV5] client 必传')
  }

  const imAdapter = createSDK5IMAdapter(options.client)
  let disposed = false

  // core 初始化前先占位，避免 RTC 事件在构造窗口期形成空引用
  let coreRef: CallKitCore | null = null

  const resolveUserId =
    options.resolveUserIdByRtcUid ||
    (async (uid: number | string) => {
      const result = await imAdapter.connection.getUserIdByRTCUIds([uid])
      return result?.data?.[String(uid)]
    })

  const rtcAdapter: RtcAdapter | undefined =
    options.rtcAdapter ||
    (options.rtcService
      ? new WebRtcAdapter({
          service: options.rtcService,
          resolveUserId,
          onReport: (report: RtcReport) => coreRef?.reportRtcEvent(report),
        })
      : undefined)

  const core = new CallKitCore({
    imClient: imAdapter.connection,
    userProfile: options.userProfile,
    ...(rtcAdapter ? { rtcAdapter } : {}),
    createMessage: (payload: any) => imAdapter.createMessage(payload),
    onEvent: options.onEvent,
    inviteTimeout: options.inviteTimeout,
    logger: options.logger,
  })
  coreRef = core

  return {
    core,
    imAdapter,
    rtcAdapter,

    updateClient(nextClient: SDK5ChatClient) {
      if (disposed) throw new Error('[createCallKitV5] 实例已销毁')
      // 先作废旧账号在途资料请求，再切换 client，避免旧请求结果回写到新账号
      invalidateProfileRequests()
      // adapter 内部先摘除旧 client 的 handler，再切换引用
      imAdapter.updateClient(nextClient)
      core.updateImClient(imAdapter.connection)
    },

    async dispose() {
      if (disposed) return
      disposed = true
      await core.destroy()
      coreRef = null
    },
  }
}
