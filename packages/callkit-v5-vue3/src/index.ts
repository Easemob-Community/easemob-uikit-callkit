/**
 * @easemob-community/callkit-vue3-v5
 *
 * 基于 @easemob-community/callkit-core-v5 的 Vue3 / Web 通话实现。
 * 版本常量由构建注入，声明见 src/env.d.ts。
 */
export const VERSION: string =
  typeof __CALLKIT_VUE3_VERSION__ !== 'undefined' ? __CALLKIT_VUE3_VERSION__ : 'dev'

// ─── 装配入口 ───
export { createCallKitV5 } from './platform/factory'
export type {
  CreateCallKitV5Options,
  CallKitV5Instance,
  CallKitV5UserProfile,
} from './platform/factory'

// ─── SDK5 IM 适配 ───
export { createSDK5IMAdapter } from './platform/im/SDK5IMConnectionAdapter'
export type {
  SDK5ChatClient,
  SDK5IMAdapter,
  SDK5SignalMessageOptions,
  SDK5RtcReporter,
  UserProfile,
} from './platform/im/SDK5IMConnectionAdapter'

// ─── Web RTC ───
export { WebRtcService } from './platform/rtc/WebRtcService'
export type { JoinChannelParams } from './platform/rtc/WebRtcService'
export { WebRtcAdapter, CallKitRtcCancelledError } from './platform/rtc/WebRtcAdapter'
export type {
  AutoplayStatus,
  MediaDeviceOption,
  MediaInputStatus,
  VideoEncoderConfig,
  WebRtcEventHandlers,
  WebRtcServiceConfig,
} from './platform/rtc/types'
export { DEFAULT_AUTOPLAY_STATUS, DEFAULT_ENCODER_CONFIG } from './platform/rtc/types'

// ─── 状态层 ───
export { useChatClientStore } from './store/chatClient'
export { useGlobalCallStore } from './store/globalCall'
export type { GroupInfo, ProfileSource } from './store/globalCall'
export { useSingleCallStore } from './store/singleCall'
export { useGroupCallStore } from './store/groupCall'
export type { GroupParticipantView, GroupSessionView } from './store/groupCall'

// ─── 组合式 API ───
export { useCallKitCore } from './composables/useCallKitCore'
export { useCallKit } from './composables/useCallKit'
export { useRtcService } from './composables/useRtcService'
export { useMediaDevices } from './composables/useMediaDevices'
export { useCallKitEvents } from './composables/useCallKitEvents'
export { useDraggable, useCornerDraggable } from './composables/useDraggable'
export { useParticipants } from './composables/useParticipants'
export type { UseParticipantsReturn, GroupVideoTrack } from './composables/useParticipants'

// ─── 工具与服务 ───
export { callKitEventBus, CallKitEventBus } from './events/CallKitEventBus'
export { callKitLogs } from './utils/logStorage'
export { logger, LogLevel, CallKitLogger } from './utils/logger'
export {
  registerUserInfoProvider,
  registerGroupInfoProvider,
  clearProfileProviders,
  resolveUserProfiles,
  resolveGroupProfiles,
} from './services/UserProfileService'
export { RingtoneService, getRingtoneService } from './services/RingtoneService'
export type { RingtoneKind } from './services/RingtoneService'

// ─── 类型 ───
export type {
  CallKitV5InitConfig,
  ProviderConfig,
  UserInfo,
  UserInfoProvider,
  GroupInfoProvider,
  CallParams,
  GroupCallParams,
  CallKitStateSnapshot,
  UseCallKitReturn,
} from './types'

// ─── UI 组件 ───
export { default as EasemobChatCallKitProvider } from './components/EasemobChatCallKitProvider.vue'
export { default as EasemobChatSingleCall } from './components/singleCall/EasemobChatSingleCall.vue'
export { default as InvitationNotification } from './components/InvitationNotification.vue'
export { default as EasemobChatMiniWindow } from './components/EasemobChatMiniWindow.vue'
export { default as DeviceSelector } from './components/DeviceSelector.vue'

// ─── 群聊 UI 与模块 ───
export {
  GroupCallShell,
  ParticipantTile,
  VideoGrid,
  MainVideoLayout,
  EasemobChatGroupMemberList,
  EasemobChatGroupCall,
  EasemobChatMultiCall,
} from './modules/groupCall'
export type { GroupMember } from './modules/groupCall'

// ─── 常用 core 类型与枚举（避免业务层再引一次 core-v5）───
export { CALL_STATUS, CALL_TYPE, HANGUP_REASON } from '@easemob-community/callkit-core-v5'
export type {
  CallKitCore,
  CallKitEvent,
  Logger,
  RtcAdapter,
  RtcReport,
} from '@easemob-community/callkit-core-v5'
