/**
 * 群聊状态投影（模块级单例）
 *
 * 事实源是 callkit-core-v5 的 GroupCallSession；本 store 只保存可序列化的 UI 投影，
 * 不持有 MediaStream / Agora track / Client。
 *
 * 本地成员与远端成员的媒体标志：
 * - 初值来自 core 快照
 * - 之后的更新由 localAudioChanged/localVideoChanged（本地）与 GroupRtcBridge（远端）驱动
 * - syncFromCore 不覆盖已存在成员的媒体标志，避免 core 快照滞后冲掉 RTC 实时状态
 */
import { reactive } from 'vue'
import type { GroupParticipant, GroupSessionState } from '@easemob-community/callkit-core-v5'

export interface GroupParticipantView {
  userId: string
  nickname: string
  avatarUrl?: string
  state: GroupParticipant['state']
  isLocal: boolean
  isMuted: boolean
  isCameraOn: boolean
  isSpeaking: boolean
  uid?: number | string
  joinedAt?: number
}

export interface GroupSessionView {
  sessionId: string
  callId: string
  groupId: string
  groupName: string
  groupAvatar?: string
  callType: 'audio' | 'video'
  status: 'inviting' | 'inCall' | 'ended'
  callerUserId: string
  startTime: number
  duration: number
}

interface GroupCallState {
  session: GroupSessionView | null
  participants: Map<string, GroupParticipantView>
  mediaRevision: number
}

/** 延迟移除定时器（非响应式，避免被 Vue 代理） */
const pendingRemoveTimers = new Map<string, ReturnType<typeof setTimeout>>()

const state = reactive<GroupCallState>({
  session: null,
  participants: new Map(),
  mediaRevision: 0,
})

function clearRemoveTimers(): void {
  pendingRemoveTimers.forEach((timer) => clearTimeout(timer))
  pendingRemoveTimers.clear()
}

function toParticipantView(p: Readonly<GroupParticipant>): GroupParticipantView {
  return {
    userId: p.userId,
    nickname: p.nickname || p.userId,
    ...(p.avatarUrl ? { avatarUrl: p.avatarUrl } : {}),
    state: p.state,
    isLocal: p.isLocal,
    isMuted: p.isMuted,
    isCameraOn: p.isCameraOn,
    isSpeaking: p.isSpeaking,
  }
}

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds || 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

export function useGroupCallStore() {
  return {
    get session(): GroupSessionView | null {
      return state.session
    },
    get mediaRevision(): number {
      return state.mediaRevision
    },
    get isActive(): boolean {
      return !!state.session && state.session.status !== 'ended'
    },
    get participantList(): GroupParticipantView[] {
      const list = Array.from(state.participants.values())
      return list.sort((a, b) => {
        if (a.isLocal !== b.isLocal) return a.isLocal ? -1 : 1
        return (a.joinedAt || 0) - (b.joinedAt || 0)
      })
    },
    get localParticipant(): GroupParticipantView | null {
      for (const p of state.participants.values()) {
        if (p.isLocal) return p
      }
      return null
    },
    get activeParticipants(): GroupParticipantView[] {
      return this.participantList.filter((p) => p.state !== 'left')
    },
    get formattedDuration(): string {
      return formatDuration(state.session?.duration || 0)
    },

    getParticipant(userId: string): GroupParticipantView | null {
      return state.participants.get(userId) || null
    },

    syncFromCore(
      session: Readonly<GroupSessionState> | null | undefined,
      participants: ReadonlyArray<Readonly<GroupParticipant>>
    ): void {
      // core 结束后仍保留 session（status='ended'），不能把它当成活跃会话投影，
      // 否则会覆盖 callEnded 的 reset 并让 getState 误判为群通话中
      if (!session || session.status === 'ended' || (!session.groupId && !session.sessionId)) {
        this.reset()
        return
      }

      const previousSessionId = state.session?.sessionId || ''
      if (previousSessionId && previousSessionId !== session.sessionId) {
        clearRemoveTimers()
        state.participants.clear()
      }

      state.session = {
        sessionId: session.sessionId,
        callId: previousSessionId === session.sessionId ? state.session?.callId || '' : '',
        groupId: session.groupId,
        groupName: session.groupName || session.groupId,
        ...(state.session?.sessionId === session.sessionId && state.session.groupAvatar
          ? { groupAvatar: state.session.groupAvatar }
          : {}),
        callType: session.callType,
        status: session.status,
        callerUserId: session.callerUserId,
        startTime: session.startTime || 0,
        duration: state.session?.sessionId === session.sessionId ? state.session.duration : 0,
      }

      const seen = new Set<string>()
      for (const p of participants) {
        seen.add(p.userId)
        const existing = state.participants.get(p.userId)
        if (existing) {
          // 保留 RTC 实时媒体标志与 uid，仅同步 core 的权威状态与资料
          existing.state = p.state
          if (p.nickname && p.nickname !== p.userId) existing.nickname = p.nickname
          if (p.avatarUrl) existing.avatarUrl = p.avatarUrl
          continue
        }
        state.participants.set(p.userId, {
          ...toParticipantView(p),
          joinedAt: Date.now(),
        })
      }

      for (const userId of Array.from(state.participants.keys())) {
        if (!seen.has(userId)) state.participants.delete(userId)
      }

      state.mediaRevision++
    },

    reset(): void {
      clearRemoveTimers()
      state.session = null
      state.participants.clear()
      state.mediaRevision++
    },

    applyProfile(userId: string, info: { nickname?: string; avatarUrl?: string }): void {
      const target = state.participants.get(userId)
      if (!target) return
      if (info.nickname) target.nickname = info.nickname
      if (info.avatarUrl) target.avatarUrl = info.avatarUrl
    },

    /** 用缓存的群资料补全当前会话标题（core 仍持有会话身份） */
    applyGroupName(groupName: string): void {
      if (!state.session || !groupName) return
      if (state.session.groupName === groupName) return
      state.session.groupName = groupName
    },

    setGroupAvatar(url?: string): void {
      if (!state.session || !url) return
      if (state.session.groupAvatar === url) return
      state.session.groupAvatar = url
    },

    setLocalMedia(kind: 'audio' | 'video', enabled: boolean): void {
      for (const p of state.participants.values()) {
        if (!p.isLocal) continue
        if (kind === 'audio') p.isMuted = !enabled
        else p.isCameraOn = enabled
      }
      state.mediaRevision++
    },

    setRemoteUid(userId: string, uid: number | string): void {
      const target = state.participants.get(userId)
      if (target && target.uid !== uid) target.uid = uid
    },

    setRemoteMedia(
      userId: string,
      patch: Partial<Pick<GroupParticipantView, 'isMuted' | 'isCameraOn' | 'isSpeaking'>>
    ): void {
      const target = state.participants.get(userId)
      if (!target) return
      if (typeof patch.isMuted === 'boolean') target.isMuted = patch.isMuted
      if (typeof patch.isCameraOn === 'boolean') target.isCameraOn = patch.isCameraOn
      if (typeof patch.isSpeaking === 'boolean') target.isSpeaking = patch.isSpeaking
    },

    markLeft(userId: string): void {
      const target = state.participants.get(userId)
      if (!target) return
      target.state = 'left'
      target.isSpeaking = false
      state.mediaRevision++
    },

    scheduleRemove(userId: string, delayMs = 2000): void {
      const existing = pendingRemoveTimers.get(userId)
      if (existing) clearTimeout(existing)
      const sessionId = state.session?.sessionId || ''
      const callId = state.session?.callId || ''
      const timer = setTimeout(() => {
        pendingRemoveTimers.delete(userId)
        // 执行前复核：会话或 callId 已变化（新通话 / 结束重开）则放弃
        if (!state.session || state.session.sessionId !== sessionId) return
        if ((state.session.callId || '') !== callId) return
        const target = state.participants.get(userId)
        if (target && target.state === 'left') {
          state.participants.delete(userId)
          state.mediaRevision++
        }
      }, delayMs)
      pendingRemoveTimers.set(userId, timer)
    },

    setDuration(seconds: number): void {
      if (!state.session) return
      state.session.duration = Math.max(0, Math.floor(seconds || 0))
    },

    setCallId(callId: string): void {
      if (!state.session || !callId) return
      state.session.callId = callId
    },

    touchMedia(): void {
      state.mediaRevision++
    },
  }
}
