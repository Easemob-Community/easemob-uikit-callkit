/**
 * 群聊模块公开入口
 */
export { default as GroupCallShell } from './components/GroupCallShell.vue'
export { default as ParticipantTile } from './components/ParticipantTile.vue'
export { default as VideoGrid } from './components/VideoGrid.vue'
export { default as MainVideoLayout } from './components/MainVideoLayout.vue'
export { default as EasemobChatGroupMemberList } from './components/EasemobChatGroupMemberList.vue'
export { default as EasemobChatGroupCall } from './EasemobChatGroupCall.vue'
export { default as EasemobChatMultiCall } from './EasemobChatGroupCall.vue'

export { useGroupCallStore } from '../../store/groupCall'
export type { GroupParticipantView, GroupSessionView } from '../../store/groupCall'
export type { GroupMember } from './types'

export {
  startGroupRtcBridge,
  stopGroupRtcBridge,
  getRemoteVideoTrack,
  getLocalVideoTrack,
} from './GroupRtcBridge'
