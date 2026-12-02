/**
 * CallKit 静态资源配置
 *
 * 默认使用本地资源路径（/callkit-static-assets/），业务方可传自定义 URL。
 * 与 SDK4 版本保持相同的资源约定，便于直接复用现有静态资源。
 */

const LOCAL_BASE_URL = '/callkit-static-assets'

export const DEFAULT_BACKGROUND_IMAGE = `${LOCAL_BASE_URL}/images/callkit_bg.png`

export const ICONS = {
  MIC_ON: `${LOCAL_BASE_URL}/icons/mic_on.svg`,
  MIC_OFF: `${LOCAL_BASE_URL}/icons/mic_slash.svg`,
  CAMERA_ON: `${LOCAL_BASE_URL}/icons/video_camera.svg`,
  CAMERA_OFF: `${LOCAL_BASE_URL}/icons/video_camera_slash.svg`,
  SPEAKER_ON: `${LOCAL_BASE_URL}/icons/speaker_wave_2.svg`,
  SPEAKER_OFF: `${LOCAL_BASE_URL}/icons/speaker_xmark.svg`,
  PHONE_HANG: `${LOCAL_BASE_URL}/icons/phone_hang.svg`,
  PHONE_PICK: `${LOCAL_BASE_URL}/icons/phone_pick.svg`,
  MAXIMIZE: `${LOCAL_BASE_URL}/icons/chevron_4_all_around.svg`,
  MINIMIZE: `${LOCAL_BASE_URL}/icons/chevron_4_cluster.svg`,
  GRID: `${LOCAL_BASE_URL}/icons/boxes.svg`,
  SHARE_SCREEN: `${LOCAL_BASE_URL}/icons/arrow_right_square_fill.svg`,
  PERSON_ADD: `${LOCAL_BASE_URL}/icons/person_add_fill.svg`,
  DEFAULT_AVATAR: `${LOCAL_BASE_URL}/images/default_avatar.png`,
} as const

export function getAssetUrl(customUrl: string | undefined, defaultUrl: string): string {
  return customUrl || defaultUrl
}
