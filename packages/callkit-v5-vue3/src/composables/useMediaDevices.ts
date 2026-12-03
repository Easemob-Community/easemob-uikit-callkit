/**
 * useMediaDevices — 摄像头/麦克风枚举与切换
 *
 * 只做 UI 侧的设备列表与当前设备维护，实际切换委托 useRtcService → WebRtcService。
 */
import { ref } from 'vue'
import { useRtcService } from './useRtcService'
import type { MediaDeviceOption } from '../platform/rtc/types'
import { logger } from '../utils/logger'

function readDeviceId(track: { getMediaStreamTrack?: () => MediaStreamTrack } | null): string {
  try {
    const settings = (track?.getMediaStreamTrack?.() as any)?.getSettings?.()
    return typeof settings?.deviceId === 'string' ? settings.deviceId : ''
  } catch (err) {
    logger.debug('[useMediaDevices] 读取当前设备失败', err)
    return ''
  }
}

export function useMediaDevices() {
  const rtcServiceKit = useRtcService()

  const cameras = ref<MediaDeviceOption[]>([])
  const microphones = ref<MediaDeviceOption[]>([])
  const currentCameraId = ref('')
  const currentMicrophoneId = ref('')
  const loading = ref(false)
  const error = ref('')

  async function refresh(): Promise<void> {
    loading.value = true
    error.value = ''
    try {
      const result = await rtcServiceKit.getDevices()
      cameras.value = result.cameras
      microphones.value = result.microphones
      currentCameraId.value = readDeviceId(rtcServiceKit.getLocalVideoTrack() as any)
      currentMicrophoneId.value = readDeviceId(rtcServiceKit.getLocalMicrophoneTrack() as any)
    } catch (err) {
      logger.warn('[useMediaDevices] 获取设备列表失败', err)
      error.value = '获取设备列表失败'
    } finally {
      loading.value = false
    }
  }

  async function selectCamera(deviceId: string): Promise<boolean> {
    if (!deviceId) return false
    error.value = ''
    try {
      await rtcServiceKit.switchCamera(deviceId)
      currentCameraId.value = deviceId
      return true
    } catch (err) {
      logger.warn('[useMediaDevices] 切换摄像头失败', err)
      error.value = '切换摄像头失败，请重试'
      return false
    }
  }

  async function selectMicrophone(deviceId: string): Promise<boolean> {
    if (!deviceId) return false
    error.value = ''
    try {
      await rtcServiceKit.switchMicrophone(deviceId)
      currentMicrophoneId.value = deviceId
      return true
    } catch (err) {
      logger.warn('[useMediaDevices] 切换麦克风失败', err)
      error.value = '切换麦克风失败，请重试'
      return false
    }
  }

  function clearError(): void {
    error.value = ''
  }

  return {
    cameras,
    microphones,
    currentCameraId,
    currentMicrophoneId,
    loading,
    error,
    refresh,
    selectCamera,
    selectMicrophone,
    clearError,
  }
}
