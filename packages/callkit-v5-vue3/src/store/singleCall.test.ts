import { beforeEach, describe, expect, it } from 'vitest'
import {
  CALL_STATUS,
  CALL_TYPE,
  type SingleCallState,
} from '@easemob-community/callkit-core-v5'
import { useSingleCallStore } from './singleCall'

function makeState(overrides: Partial<SingleCallState> = {}): SingleCallState {
  return {
    status: CALL_STATUS.IN_CALL,
    callId: 'call-1',
    channel: 'channel-1',
    token: 'token',
    type: CALL_TYPE.VIDEO_1V1,
    callerDevId: 'dev-a',
    calleeDevId: 'dev-b',
    callerUserId: 'user-a',
    calleeUserId: 'user-b',
    inviteTimeout: 30000,
    inviteTimeoutTimer: null,
    startTime: 1000,
    audioEnabled: true,
    videoEnabled: true,
    inviteTs: 0,
    ...overrides,
  }
}

describe('singleCall store 计时', () => {
  const store = useSingleCallStore()

  beforeEach(() => {
    store.reset()
  })

  it('setDuration 写入秒数并格式化', () => {
    store.syncFromCore(makeState())
    store.setDuration(65)

    expect(store.callDuration).toBe(65)
    expect(store.formattedCallDuration).toBe('01:05')
  })

  it('负数与非法值归零', () => {
    store.setDuration(-10)
    expect(store.callDuration).toBe(0)

    store.setDuration(Number.NaN)
    expect(store.callDuration).toBe(0)
  })

  it('syncFromCore(null) 结束通话时无条件清零时长', () => {
    store.syncFromCore(makeState())
    store.setDuration(120)
    expect(store.callDuration).toBe(120)

    store.syncFromCore(null)

    expect(store.status).toBe(CALL_STATUS.IDLE)
    expect(store.callDuration).toBe(0)
    expect(store.formattedCallDuration).toBe('00:00')
  })
})
