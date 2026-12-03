/**
 * Vue3 V5 对外类型定义
 *
 * 只描述 UI / 业务层可见的形态；信令与状态机类型统一从 core-v5 导入。
 */
import type { CALL_STATUS } from '@easemob-community/callkit-core-v5'
import type { SDK5ChatClient } from './platform/im/SDK5IMConnectionAdapter'
import type { MediaDeviceOption } from './platform/rtc/types'
import type { LogLevel } from './utils/logger'

export interface CallKitV5InitConfig {
  /** 调试日志（等价于 logLevel=DEBUG） */
  debug?: boolean
  /** 显式日志级别，优先级高于 debug */
  logLevel?: LogLevel
  /** 是否启用来电/去电提示音（WebAudio 合成音），默认 true */
  enableRingtone?: boolean
  /** 通话窗口是否可缩放（占位，保持与 SDK4 配置兼容） */
  resizable?: boolean
  /** 通话窗口是否可拖拽 */
  draggable?: boolean
  /** 邀请超时（毫秒），默认 30000 */
  inviteTimeout?: number
}

export type UserInfo = { nickname?: string; avatarURL?: string }

export type UserInfoProvider = (
  userIds: string[]
) => Promise<Array<{ userId: string; nickname?: string; avatarUrl?: string }>>

export type GroupInfoProvider = (
  groupIds: string[]
) => Promise<Array<{ groupId: string; groupName?: string; groupAvatar?: string }>>

export interface ProviderConfig {
  /** 已登录的 easemob-websdk 5.x ChatClient（必须注册 ChatManager） */
  chatClient: SDK5ChatClient
  /** 可选的 Agora AppId；不传则由 IM 服务端 getRTCToken 动态返回 */
  agoraAppId?: string
  /** 可选的 Agora Client 实例（测试/自定义场景） */
  agoraClient?: any
  /** 初始化配置 */
  initConfig?: CallKitV5InitConfig
  /** 用户资料查询（优先于默认实现） */
  getUserInfo?: UserInfoProvider
  /** 群组资料查询 */
  getGroupInfo?: GroupInfoProvider
  /** 是否使用 miniCore 兼容模式（透传给业务 Provider） */
  isMiniCore?: boolean
}

export interface CallParams {
  /** 被叫 userId */
  targetUser: string
  /** 媒体类型，默认 video */
  type?: 'audio' | 'video'
  /** 主叫资料（随 invite 信令下发） */
  callerInfo?: UserInfo
}

export interface GroupCallParams {
  groupId: string
  groupName?: string
  /** 被邀请成员 userId 列表 */
  participantIds: string[]
  /** 媒体类型，默认 video */
  callType?: 'audio' | 'video'
  callerInfo?: UserInfo
}

export interface CallKitStateSnapshot {
  /** 是否为群聊通话 */
  isGroup: boolean
  /** 是否处于通话中（单聊 IN_CALL 或群聊 inCall） */
  isInCall: boolean
  /** 单聊状态；群聊时映射为 INVITING / IN_CALL */
  status: CALL_STATUS
  callId: string
  /** 媒体类型 */
  callType: 'audio' | 'video'
  /** 单聊对端 userId（群聊为空） */
  peerUserId: string
  /** 群聊 groupId（单聊为空） */
  groupId: string
  audioEnabled: boolean
  videoEnabled: boolean
  /** 已通话秒数 */
  duration: number
}

export interface UseCallKitReturn {
  call: (params: CallParams) => Promise<void>
  groupCall: (params: GroupCallParams) => Promise<void>
  inviteMoreParticipants: (participantIds: string[]) => Promise<void>
  hangup: (reason?: 'normal' | 'cancel' | 'timeout') => Promise<void>
  cancel: () => Promise<void>
  accept: () => Promise<void>
  reject: () => Promise<void>
  rejectBusy: () => Promise<void>
  setUserInfo: (userId: string, info: UserInfo) => void
  setUserInfoMap: (map: Record<string, UserInfo>) => void
  /** 切换本地麦克风（群聊与单聊共用 core 状态机） */
  toggleAudio: () => void
  /** 切换本地摄像头（群聊与单聊共用 core 状态机） */
  toggleVideo: () => void
  /** 枚举可用的摄像头/麦克风（不可用时返回空数组） */
  getDevices: () => Promise<{ cameras: MediaDeviceOption[]; microphones: MediaDeviceOption[] }>
  /** 切换摄像头（需本地视频轨已创建，可先 toggleVideo 开启） */
  switchCamera: (deviceId: string) => Promise<void>
  /** 切换麦克风 */
  switchMicrophone: (deviceId: string) => Promise<void>
  /** 当前通话状态快照（单聊与群聊统一视图） */
  getState: () => CallKitStateSnapshot
}
