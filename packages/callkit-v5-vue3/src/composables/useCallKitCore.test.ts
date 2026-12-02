/**
 * useCallKitCore 事件投影测试
 *
 * 用 fake CallKitV5Instance 捕获 core.onEvent 回调后手动派发事件，
 * 验证 core 事件 → 领域 store / 桥状态的投影是否正确，不依赖真实 IM / RTC。
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { CALL_STATUS, CALL_TYPE, type CallKitEvent } from '@easemob-community/callkit-core-v5'
import { useCallKitCore } from './useCallKitCore'
import { useSingleCallStore } from '../store/singleCall'
import { useGroupCallStore } from '../store/groupCall'
import { useGlobalCallStore } from '../store/globalCall'
import { useChatClientStore } from '../store/chatClient'

function createSingleState(patch: Record<string, any> = {}) {
  return {
    status: CALL_STATUS.ALERTING,
    callId: 'call-1',
    channel: 'channel-1',
    token: '',
    type: CALL_TYPE.VIDEO_1V1,
    callerDevId: 'dev-caller',
    calleeDevId: 'dev-callee',
    callerUserId: 'caller',
    calleeUserId: 'callee',
    inviteTimeout: 30000,
    inviteTimeoutTimer: null,
    startTime: null,
    audioEnabled: true,
    videoEnabled: true,
    inviteTs: 0,
    ...patch,
  }
}

function createCoreStub() {
  let handler: ((event: CallKitEvent) => void) | null = null
  let singleState: ReturnType<typeof createSingleState> | null = null
  let groupState: any = null
  let participants: any[] = []

  const core = {
    onEvent: vi.fn((next: (event: CallKitEvent) => void) => {
      handler = next
      return () => {
        if (handler === next) handler = null
      }
    }),
    getSingleCallState: vi.fn(() => singleState),
    getGroupCallSession: vi.fn(() => groupState),
    getGroupCallParticipants: vi.fn(() => participants),
    hangup: vi.fn(async () => undefined),
    toggleAudio: vi.fn(),
    toggleVideo: vi.fn(),
  }

  const instance = {
    core,
    imAdapter: {},
    updateClient: vi.fn(),
    dispose: vi.fn(async () => undefined),
  } as any

  return {
    instance,
    emit(event: Record<string, any>) {
      handler?.(event as CallKitEvent)
    },
    setSingleState(next: ReturnType<typeof createSingleState> | null) {
      singleState = next
    },
    setGroupState(next: any, nextParticipants: any[] = []) {
      groupState = next
      participants = nextParticipants
    },
    isSubscribed: () => !!handler,
  }
}

afterEach(() => {
  useCallKitCore().detach()
  useSingleCallStore().reset()
  useGroupCallStore().reset()
  useGlobalCallStore().reset()
  useChatClientStore().setClient(null)
})

describe('useCallKitCore 事件投影', () => {
  it('incomingCall 的 callerInfo 以 signal 来源写入资料缓存', () => {
    const stub = createCoreStub()
    stub.setSingleState(createSingleState())
    useCallKitCore().attach(stub.instance)

    stub.emit({
      type: 'incomingCall',
      payload: {
        callId: 'call-1',
        callerUserId: 'caller',
        callerInfo: { nickname: '主叫昵称', avatarURL: 'https://a.png' },
      },
    })

    expect(useGlobalCallStore().getUserInfo('caller')).toMatchObject({
      nickname: '主叫昵称',
      avatarURL: 'https://a.png',
    })
    expect(useCallKitCore().callState.callId).toBe('call-1')
    expect(useCallKitCore().callState.status).toBe(CALL_STATUS.ALERTING)
  })

  it('callAccepted 的 calleeInfo 写入资料缓存，且不覆盖业务显式资料', () => {
    const stub = createCoreStub()
    stub.setSingleState(createSingleState({ status: CALL_STATUS.IN_CALL }))
    useCallKitCore().attach(stub.instance)

    useGlobalCallStore().setUserInfo('callee', { nickname: '显式昵称' }, 'explicit')
    stub.emit({
      type: 'callAccepted',
      payload: {
        callId: 'call-1',
        calleeUserId: 'callee',
        calleeInfo: { nickname: '信令昵称' },
      },
    })

    expect(useGlobalCallStore().getUserInfo('callee').nickname).toBe('显式昵称')
  })

  it('callDurationUpdated 写入单聊计时，callEnded 后无条件归零', () => {
    const stub = createCoreStub()
    stub.setSingleState(createSingleState({ status: CALL_STATUS.IN_CALL, startTime: Date.now() }))
    useCallKitCore().attach(stub.instance)

    stub.emit({ type: 'callDurationUpdated', payload: { duration: 4200 } })
    expect(useSingleCallStore().callDuration).toBe(4)
    expect(useSingleCallStore().formattedCallDuration).toBe('00:04')

    stub.setSingleState(null)
    stub.emit({ type: 'callEnded', payload: { callId: 'call-1' } })
    expect(useSingleCallStore().callDuration).toBe(0)
    expect(useSingleCallStore().status).toBe(CALL_STATUS.IDLE)
  })

  it('localVideoChanged 在无群会话时投影到单聊 store', () => {
    const stub = createCoreStub()
    stub.setSingleState(createSingleState({ status: CALL_STATUS.IN_CALL }))
    useCallKitCore().attach(stub.instance)

    stub.emit({ type: 'localVideoChanged', payload: { enabled: false } })

    expect(useSingleCallStore().videoEnabled).toBe(false)
    expect(useGroupCallStore().localParticipant).toBeNull()
  })

  it('localVideoChanged 在群会话期间投影到群聊本地成员，不污染单聊字段', () => {
    const stub = createCoreStub()
    stub.setGroupState(
      {
        sessionId: 'session-1',
        groupId: 'group-1',
        groupName: '群聊',
        callType: 'video',
        status: 'inCall',
        callerUserId: 'me',
        startTime: Date.now(),
      },
      [
        {
          userId: 'me',
          nickname: '我',
          state: 'joinedRtc',
          isLocal: true,
          isMuted: false,
          isCameraOn: true,
          isSpeaking: false,
        },
      ]
    )
    useCallKitCore().attach(stub.instance)
    const before = useSingleCallStore().videoEnabled

    stub.emit({ type: 'localVideoChanged', payload: { enabled: false } })

    expect(useGroupCallStore().localParticipant?.isCameraOn).toBe(false)
    expect(useSingleCallStore().videoEnabled).toBe(before)
  })

  it('callError 写入可关闭的错误状态', () => {
    const stub = createCoreStub()
    useCallKitCore().attach(stub.instance)

    stub.emit({
      type: 'callError',
      payload: { type: 'rtc', error: 'token 获取失败', callId: 'call-1' },
    })

    expect(useCallKitCore().error.value).toMatchObject({
      type: 'rtc',
      error: 'token 获取失败',
      callId: 'call-1',
    })

    useCallKitCore().clearError()
    expect(useCallKitCore().error.value).toBeNull()
  })

  it('should* 诊断事件只记录日志，不重复触发 RTC 操作', () => {
    const stub = createCoreStub()
    useCallKitCore().attach(stub.instance)

    expect(() => {
      stub.emit({ type: 'shouldJoinRtc', payload: { callId: 'call-1', channel: 'ch' } })
      stub.emit({ type: 'shouldLeaveRtc', payload: { callId: 'call-1' } })
      stub.emit({ type: 'shouldPublishTracks', payload: { callId: 'call-1', trackTypes: ['audio'] } })
    }).not.toThrow()

    const core = stub.instance.core as any
    expect(core.hangup).not.toHaveBeenCalled()
  })

  it('detach 退订 core 并复位状态', () => {
    const stub = createCoreStub()
    stub.setSingleState(createSingleState({ status: CALL_STATUS.IN_CALL }))
    useCallKitCore().attach(stub.instance)
    expect(useCallKitCore().isInitialized.value).toBe(true)

    useCallKitCore().detach()
    expect(stub.isSubscribed()).toBe(false)
    expect(useCallKitCore().isInitialized.value).toBe(false)
    expect(useCallKitCore().callState.status).toBe(CALL_STATUS.IDLE)

    // detach 后的事件不再投影
    stub.emit({ type: 'callDurationUpdated', payload: { duration: 9000 } })
    expect(useSingleCallStore().callDuration).toBe(0)
  })

  it('群会话已结束时，单聊 RTC 对端离场仍会自动挂断', () => {
    const stub = createCoreStub()
    stub.setSingleState(createSingleState({ status: CALL_STATUS.IN_CALL }))
    // core 结束后仍保留 groupId，只把 status 置为 ended
    stub.setGroupState({ status: 'ended', groupId: 'group-1', sessionId: 'session-1' })
    useChatClientStore().setClient({ user: 'caller' } as any)
    useCallKitCore().attach(stub.instance)

    stub.emit({
      type: 'rtcReport',
      payload: { type: 'userLeft', payload: { uid: 1, userId: 'callee' } },
    })

    expect(stub.instance.core.hangup).toHaveBeenCalled()
    useChatClientStore().setClient(null)
  })

  it('群会话进行中时，单聊不会因 RTC 对端离场被误挂断', () => {
    const stub = createCoreStub()
    stub.setSingleState(createSingleState({ status: CALL_STATUS.IN_CALL }))
    stub.setGroupState({ status: 'inCall', groupId: 'group-1', sessionId: 'session-1' })
    useChatClientStore().setClient({ user: 'caller' } as any)
    useCallKitCore().attach(stub.instance)

    stub.emit({
      type: 'rtcReport',
      payload: { type: 'userLeft', payload: { uid: 1, userId: 'callee' } },
    })

    expect(stub.instance.core.hangup).not.toHaveBeenCalled()
    useChatClientStore().setClient(null)
  })

  it('detach 清空跨会话资料缓存，避免账号切换后串号', () => {
    const stub = createCoreStub()
    stub.setSingleState(createSingleState())
    useCallKitCore().attach(stub.instance)

    useGlobalCallStore().setUserInfo('u1', { nickname: '旧账号资料' }, 'explicit')
    useGlobalCallStore().setGroupInfo('g1', { groupName: '旧群名' })

    useCallKitCore().detach()

    expect(useGlobalCallStore().getUserInfo('u1')).toEqual({})
    expect(useGlobalCallStore().getGroupInfo('g1')).toEqual({})
  })
})
