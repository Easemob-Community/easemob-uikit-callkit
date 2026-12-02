/**
 * useParticipants — 群聊参与者与远端轨道读取
 *
 * track 来自非响应式 GroupRtcBridge，不进入 store。
 * 列表与轨道都依赖 mediaRevision，RTC 事件后自动刷新。
 */
import { computed, type ComputedRef } from 'vue'
import type { ICameraVideoTrack, IRemoteVideoTrack } from 'agora-rtc-sdk-ng'
import { useGroupCallStore, type GroupParticipantView, type GroupSessionView } from '../store/groupCall'
import { getLocalVideoTrack, getRemoteVideoTrack } from '../modules/groupCall/GroupRtcBridge'

export type GroupVideoTrack = IRemoteVideoTrack | ICameraVideoTrack

export interface UseParticipantsReturn {
  session: ComputedRef<GroupSessionView | null>
  participants: ComputedRef<GroupParticipantView[]>
  localParticipant: ComputedRef<GroupParticipantView | null>
  activeParticipants: ComputedRef<GroupParticipantView[]>
  isActive: ComputedRef<boolean>
  mediaRevision: ComputedRef<number>
  durationText: ComputedRef<string>
  getParticipantVideoTrack(userId: string): GroupVideoTrack | null
  hasVideo(userId: string): boolean
}

export function useParticipants(): UseParticipantsReturn {
  const store = useGroupCallStore()

  const participants = computed(() => {
    void store.mediaRevision
    return store.participantList
  })

  const session = computed(() => store.session)

  const localParticipant = computed(() => store.localParticipant)

  const activeParticipants = computed(() => {
    void store.mediaRevision
    return store.activeParticipants
  })

  const isActive = computed(() => store.isActive)

  const mediaRevision = computed(() => store.mediaRevision)

  const durationText = computed(() => store.formattedDuration)

  function getParticipantVideoTrack(userId: string): GroupVideoTrack | null {
    // 依赖 mediaRevision，确保 track 替换后重新求值
    void store.mediaRevision
    const participant = store.getParticipant(userId)
    if (!participant || participant.state === 'left') return null
    if (participant.isLocal) return getLocalVideoTrack()
    return getRemoteVideoTrack(userId)
  }

  function hasVideo(userId: string): boolean {
    void store.mediaRevision
    const participant = store.getParticipant(userId)
    if (!participant || participant.state === 'left' || !participant.isCameraOn) return false
    return !!getParticipantVideoTrack(userId)
  }

  return {
    session,
    participants,
    localParticipant,
    activeParticipants,
    isActive,
    mediaRevision,
    durationText,
    getParticipantVideoTrack,
    hasVideo,
  }
}
