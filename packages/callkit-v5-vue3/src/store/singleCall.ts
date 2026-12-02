/**
 * 单聊状态投影（模块级单例）
 *
 * 事实源是 callkit-core-v5 的 SingleCallState；本 store 只保存可序列化的 UI 投影，
 * 不持有 MediaStream / Agora Client。
 */
import { reactive } from 'vue'
import { CALL_STATUS, CALL_TYPE, type SingleCallState } from '@easemob-community/callkit-core-v5'

export interface SingleCallProjection {
  status: CALL_STATUS
  callId: string
  channel: string
  type: CALL_TYPE
  callerUserId: string
  calleeUserId: string
  callerDevId: string
  calleeDevId: string
  audioEnabled: boolean
  videoEnabled: boolean
  startTime: number
  /** 通话时长（秒） */
  callDuration: number
}

const DEFAULT_STATE: SingleCallProjection = {
  status: CALL_STATUS.IDLE,
  callId: '',
  channel: '',
  type: CALL_TYPE.VIDEO_1V1,
  callerUserId: '',
  calleeUserId: '',
  callerDevId: '',
  calleeDevId: '',
  audioEnabled: true,
  videoEnabled: true,
  startTime: 0,
  callDuration: 0,
}

const state = reactive<SingleCallProjection>({ ...DEFAULT_STATE })

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds || 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

export function useSingleCallStore() {
  return {
    get status(): CALL_STATUS {
      return state.status
    },
    get callId(): string {
      return state.callId
    },
    get channel(): string {
      return state.channel
    },
    get type(): CALL_TYPE {
      return state.type
    },
    get callerUserId(): string {
      return state.callerUserId
    },
    get calleeUserId(): string {
      return state.calleeUserId
    },
    get callerDevId(): string {
      return state.callerDevId
    },
    get calleeDevId(): string {
      return state.calleeDevId
    },
    get audioEnabled(): boolean {
      return state.audioEnabled
    },
    get videoEnabled(): boolean {
      return state.videoEnabled
    },
    get startTime(): number {
      return state.startTime
    },
    get callDuration(): number {
      return state.callDuration
    },
    get formattedCallDuration(): string {
      return formatDuration(state.callDuration)
    },

    syncFromCore(coreState: SingleCallState | null | undefined): void {
      if (!coreState) {
        this.reset()
        return
      }
      state.status = coreState.status
      state.callId = coreState.callId || ''
      state.channel = coreState.channel || ''
      state.type = coreState.type
      state.callerUserId = coreState.callerUserId || ''
      state.calleeUserId = coreState.calleeUserId || ''
      state.callerDevId = coreState.callerDevId || ''
      state.calleeDevId = coreState.calleeDevId || ''
      state.audioEnabled = coreState.audioEnabled
      state.videoEnabled = coreState.videoEnabled
      state.startTime = coreState.startTime || 0
      if (coreState.status === CALL_STATUS.IDLE) {
        state.callDuration = 0
      }
    },

    setDuration(seconds: number): void {
      state.callDuration = Math.max(0, Math.floor(seconds || 0))
    },

    setMediaEnabled(kind: 'audio' | 'video', enabled: boolean): void {
      if (kind === 'audio') state.audioEnabled = enabled
      else state.videoEnabled = enabled
    },

    reset(): void {
      Object.assign(state, DEFAULT_STATE)
    },
  }
}
