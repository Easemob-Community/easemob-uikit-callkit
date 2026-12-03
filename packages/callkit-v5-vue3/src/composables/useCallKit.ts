/**
 * useCallKit — 面向业务的公开 API
 *
 * 只做参数校验、资料 enrichment 和 core 调用；不复制状态机。
 */
import { CALL_STATUS, CALL_TYPE } from '@easemob-community/callkit-core-v5'
import { useCallKitCore } from './useCallKitCore'
import { useRtcService } from './useRtcService'
import { useGlobalCallStore } from '../store/globalCall'
import { useChatClientStore } from '../store/chatClient'
import { useSingleCallStore } from '../store/singleCall'
import { resolveGroupProfiles, resolveUserProfiles } from '../services/UserProfileService'
import type {
  CallKitStateSnapshot,
  CallParams,
  GroupCallParams,
  UseCallKitReturn,
  UserInfo,
} from '../types'
import type { MediaDeviceOption } from '../platform/rtc/types'

function toCallType(type: 'audio' | 'video', group: boolean): CALL_TYPE {
  if (group) return type === 'audio' ? CALL_TYPE.AUDIO_MULTI : CALL_TYPE.VIDEO_MULTI
  return type === 'audio' ? CALL_TYPE.AUDIO_1V1 : CALL_TYPE.VIDEO_1V1
}

function normalizeInfo(info: UserInfo | undefined): { nickname?: string; avatarURL?: string } | undefined {
  if (!info) return undefined
  if (!info.nickname && !info.avatarURL) return undefined
  return {
    ...(info.nickname ? { nickname: info.nickname } : {}),
    ...(info.avatarURL ? { avatarURL: info.avatarURL } : {}),
  }
}

export function useCallKit(): UseCallKitReturn {
  const coreKit = useCallKitCore()
  const rtcServiceKit = useRtcService()
  const globalCallStore = useGlobalCallStore()
  const chatClientStore = useChatClientStore()

  const getLocalUserId = (): string => (chatClientStore.getChatClient as any)?.user || ''

  return {
    async call(params: CallParams): Promise<void> {
      if (!params?.targetUser) throw new TypeError('[useCallKit] call 缺少 targetUser')
      const callType = toCallType(params.type || 'video', false)
      const localInfo =
        normalizeInfo(params.callerInfo) ||
        normalizeInfo(globalCallStore.getUserInfo(getLocalUserId()))

      await coreKit.inviteCall({
        calleeUserId: params.targetUser,
        callType,
        ...(localInfo ? { callerInfo: localInfo } : {}),
      })

      void resolveUserProfiles([params.targetUser])
    },

    async groupCall(params: GroupCallParams): Promise<void> {
      if (!params?.groupId) throw new TypeError('[useCallKit] groupCall 缺少 groupId')
      if (!Array.isArray(params.participantIds) || !params.participantIds.length) {
        throw new TypeError('[useCallKit] groupCall 缺少 participantIds')
      }
      const callType = toCallType(params.callType || 'video', true)
      const localInfo =
        normalizeInfo(params.callerInfo) ||
        normalizeInfo(globalCallStore.getUserInfo(getLocalUserId()))

      await coreKit.inviteGroupCall({
        groupId: params.groupId,
        participantIds: params.participantIds,
        callType,
        ext: { groupName: params.groupName || params.groupId },
        ...(localInfo ? { callerInfo: localInfo } : {}),
      })

      void resolveGroupProfiles([params.groupId])
      void resolveUserProfiles(params.participantIds)
    },

    async inviteMoreParticipants(participantIds: string[]): Promise<void> {
      await coreKit.inviteMoreParticipants(participantIds)
      void resolveUserProfiles(participantIds)
    },

    async hangup(reason: 'normal' | 'cancel' | 'timeout' = 'normal'): Promise<void> {
      const callId = coreKit.callState.callId
      await coreKit.hangup({ ...(callId ? { callId } : {}), reason })
    },

    async cancel(): Promise<void> {
      const callId = coreKit.callState.callId
      await coreKit.hangup({ ...(callId ? { callId } : {}), reason: 'cancel' })
    },

    async accept(): Promise<void> {
      const callId = coreKit.callState.callId
      if (!callId) throw new Error('[useCallKit] accept 无有效 callId')
      const localInfo = normalizeInfo(globalCallStore.getUserInfo(getLocalUserId()))
      await coreKit.answerCall({
        callId,
        result: 'accept',
        ...(localInfo ? { calleeInfo: localInfo } : {}),
      })
    },

    async reject(): Promise<void> {
      const callId = coreKit.callState.callId
      if (!callId) return
      await coreKit.answerCall({ callId, result: 'refuse' })
    },

    async rejectBusy(): Promise<void> {
      const callId = coreKit.callState.callId
      if (!callId) return
      await coreKit.answerCall({ callId, result: 'busy' })
    },

    setUserInfo(userId: string, info: UserInfo): void {
      globalCallStore.setUserInfo(userId, info)
    },

    setUserInfoMap(map: Record<string, UserInfo>): void {
      globalCallStore.batchSetUserInfo(map)
    },

    toggleAudio(): void {
      coreKit.toggleAudio()
    },

    toggleVideo(): void {
      coreKit.toggleVideo()
    },

    async getDevices(): Promise<{ cameras: MediaDeviceOption[]; microphones: MediaDeviceOption[] }> {
      return rtcServiceKit.getDevices()
    },

    async switchCamera(deviceId: string): Promise<void> {
      if (!deviceId) throw new TypeError('[useCallKit] switchCamera 缺少 deviceId')
      await rtcServiceKit.switchCamera(deviceId)
    },

    async switchMicrophone(deviceId: string): Promise<void> {
      if (!deviceId) throw new TypeError('[useCallKit] switchMicrophone 缺少 deviceId')
      await rtcServiceKit.switchMicrophone(deviceId)
    },

    getState(): CallKitStateSnapshot {
      const group = coreKit.groupSession.value
      if (group) {
        const local = coreKit.groupParticipants.value.find((p) => p.isLocal)
        return {
          isGroup: true,
          isInCall: group.status === 'inCall',
          status: group.status === 'inCall' ? CALL_STATUS.IN_CALL : CALL_STATUS.INVITING,
          // 群会话的 callId 由 core 事件补充，未到达前用 sessionId 兜底
          callId: group.callId || group.sessionId,
          callType: group.callType,
          peerUserId: '',
          groupId: group.groupId,
          audioEnabled: local ? !local.isMuted : true,
          videoEnabled: local ? local.isCameraOn : true,
          duration: group.duration,
        }
      }

      const single = coreKit.callState
      return {
        isGroup: false,
        isInCall: single.status === CALL_STATUS.IN_CALL,
        status: single.status,
        callId: single.callId,
        callType:
          single.type === CALL_TYPE.AUDIO_1V1 || single.type === CALL_TYPE.AUDIO_MULTI
            ? 'audio'
            : 'video',
        peerUserId: coreKit.peerUserId.value,
        groupId: '',
        audioEnabled: single.audioEnabled,
        videoEnabled: single.videoEnabled,
        duration: useSingleCallStore().callDuration,
      }
    },
  }
}
