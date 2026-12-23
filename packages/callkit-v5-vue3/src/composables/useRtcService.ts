/**
 * useRtcService — RTC 读取与设备切换入口
 *
 * 单聊媒体开关必须经 core（单一事实源）；本 composable 只做代理与轨道读取。
 */
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'
import { useCallKitCore } from './useCallKitCore'
import { useSingleCallStore } from '../store/singleCall'
import type { WebRtcService } from '../platform/rtc/WebRtcService'
import type { AutoplayStatus, MediaDeviceOption } from '../platform/rtc/types'

export function useRtcService() {
  const coreKit = useCallKitCore()
  const singleCallStore = useSingleCallStore()

  return {
    getRtcService(): WebRtcService | null {
      return coreKit.getRtcService()
    },

    getLocalStream(): MediaStream | null {
      return coreKit.localStream.value
    },

    getLocalVideoTrack() {
      return coreKit.getRtcService()?.getLocalVideoTrack() ?? null
    },

    getLocalMicrophoneTrack() {
      return coreKit.getRtcService()?.getLocalAudioTrack() ?? null
    },

    getRemoteVideoTrack(uid: string | number) {
      return coreKit.getRtcService()?.getRemoteVideoTrack(uid) ?? null
    },

    getRemoteAudioTrack(uid: string | number) {
      return coreKit.getRtcService()?.getRemoteAudioTrack(uid) ?? null
    },

    isAudioEnabled(): boolean {
      return singleCallStore.audioEnabled
    },

    isVideoEnabled(): boolean {
      return singleCallStore.videoEnabled
    },

    /** 单聊：必须走 core 状态机 */
    toggleAudio(): void {
      coreKit.toggleAudio()
    },

    /** 单聊：必须走 core 状态机 */
    toggleVideo(): void {
      coreKit.toggleVideo()
    },

    async switchCamera(deviceId: string): Promise<void> {
      const service = coreKit.getRtcService()
      if (!service) throw new Error('[useRtcService] RTC 服务未初始化')
      await service.switchCamera(deviceId)
    },

    async switchMicrophone(deviceId: string): Promise<void> {
      const service = coreKit.getRtcService()
      if (!service) throw new Error('[useRtcService] RTC 服务未初始化')
      await service.switchMicrophone(deviceId)
    },

    /** 枚举摄像头/麦克风（不可用时返回空数组） */
    async getDevices(): Promise<{ cameras: MediaDeviceOption[]; microphones: MediaDeviceOption[] }> {
      const service = coreKit.getRtcService()
      if (!service) return { cameras: [], microphones: [] }
      // 设备选择器和公开 API 共用此入口，入房前也要按通话类型过滤。
      const group = coreKit.groupSession.value
      const single = coreKit.callState
      const audioOnly = group
        ? group.callType === 'audio'
        : single.type === CALL_TYPE.AUDIO_1V1 || single.type === CALL_TYPE.AUDIO_MULTI
      return audioOnly ? service.getDevices(false) : service.getDevices()
    },

    async playRemoteAudio(uid: string | number): Promise<void> {
      await coreKit.getRtcService()?.playRemoteAudio(uid)
    },

    /** 用户手势后恢复被浏览器拦截的远端音频 */
    async resumeRemoteAudio(): Promise<void> {
      await coreKit.resumeAutoplay()
    },

    getAutoplayStatus(): AutoplayStatus {
      return coreKit.getRtcService()?.getAutoplayStatus() ?? { blocked: false }
    },

    subscribeAutoplayStatus(cb: (status: AutoplayStatus) => void): () => void {
      return coreKit.getRtcService()?.subscribeAutoplayStatus(cb) ?? (() => {})
    },
  }
}
