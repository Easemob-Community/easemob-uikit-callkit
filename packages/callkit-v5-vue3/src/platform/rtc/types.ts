/**
 * Web RTC 服务配置类型
 *
 * 单聊与群聊共用同一份编码基线，避免两域默认值漂移。
 */
import type {
  IAgoraRTCRemoteUser,
  ILocalAudioTrack,
  ILocalVideoTrack,
} from 'agora-rtc-sdk-ng'

export interface MediaInputStatus {
  hasCamera: boolean | null
  hasMicrophone: boolean | null
  audioInputActive: boolean | null
  videoInputActive: boolean | null
}

export const DEFAULT_MEDIA_INPUT_STATUS: MediaInputStatus = {
  hasCamera: null,
  hasMicrophone: null,
  audioInputActive: null,
  videoInputActive: null,
}

/** 可切换的媒体设备（仅 Web 真实支持的能力） */
export interface MediaDeviceOption {
  deviceId: string
  label: string
  kind: 'audioinput' | 'videoinput'
}

/** 远端音频自动播放状态 */
export interface AutoplayStatus {
  blocked: boolean
  error?: string
}

export const DEFAULT_AUTOPLAY_STATUS: AutoplayStatus = { blocked: false }

export interface VideoEncoderConfig {
  width: number
  height: number
  frameRate: number
  bitrateMin: number
  bitrateMax: number
}

/** 显式编码基线：1280×720 / 20fps / 1500–2500kbps */
export const DEFAULT_ENCODER_CONFIG: VideoEncoderConfig = {
  width: 1280,
  height: 720,
  frameRate: 20,
  bitrateMin: 1500,
  bitrateMax: 2500,
}

export interface WebRtcEventHandlers {
  onUserJoined?: (user: IAgoraRTCRemoteUser) => void
  onUserLeft?: (user: IAgoraRTCRemoteUser, reason: string) => void
  onUserPublished?: (user: IAgoraRTCRemoteUser, mediaType: 'audio' | 'video') => void
  onUserUnpublished?: (user: IAgoraRTCRemoteUser, mediaType: 'audio' | 'video') => void
  onNetworkQualityChange?: (quality: number) => void
  onVolumeIndicator?: (volumes: Array<{ uid: number | string; level: number }>) => void
}

export interface WebRtcServiceConfig extends WebRtcEventHandlers {
  appId?: string
  client?: any
  encoderConfig?: VideoEncoderConfig
}

export type LocalMediaTrack = ILocalAudioTrack | ILocalVideoTrack | MediaStreamTrack

/**
 * 远端用户 RTC 事件（附加订阅，不覆盖 WebRtcAdapter 的 handlers）。
 * 用于群聊 UI 的参与者媒体投影；core 的 RTC 上报仍由 adapter 单一路径完成。
 */
export type RemoteUserEvent =
  | { type: 'userJoined'; uid: number | string }
  | { type: 'userLeft'; uid: number | string; reason?: string }
  | { type: 'userPublished'; uid: number | string; mediaType: 'audio' | 'video' }
  | { type: 'userUnpublished'; uid: number | string; mediaType: 'audio' | 'video' }
  | { type: 'volumeIndicator'; volumes: Array<{ uid: number | string; level: number }> }
