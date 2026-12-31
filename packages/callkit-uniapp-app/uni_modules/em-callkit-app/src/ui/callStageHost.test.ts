import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CallKitCore } from '@easemob-community/callkit-core-v5'
import type { CallUiBridge, CallViewProps } from './callUiBridge'
import { CALL_STAGE_ACTION, CALL_STAGE_VIEW, attachCallStageHost } from './callStageHost'

type Handler = (payload: any) => void

const bus = new Map<string, Set<Handler>>()
const emitted: Array<{ event: string; payload: any }> = []

/** 模拟 uni-app 的事件总线（vue 与 nvue 之间就是靠它通信） */
;(globalThis as any).uni = {
  $on(event: string, handler: Handler) {
    if (!bus.has(event)) bus.set(event, new Set())
    bus.get(event)!.add(handler)
  },
  $off(event: string, handler?: Handler) {
    if (!handler) bus.delete(event)
    else bus.get(event)?.delete(handler)
  },
  $emit(event: string, payload?: unknown) {
    emitted.push({ event, payload })
    bus.get(event)?.forEach((handler) => handler(payload))
  }
}

function createEmptyView(): CallViewProps {
  return {
    visible: false,
    appId: '',
    channelName: '',
    token: '',
    uid: 0,
    mediaType: 'audio',
    callDirection: 'outgoing',
    ringing: false,
    shouldJoin: false,
    groupMode: false,
    groupId: '',
    groupName: '',
    remoteName: '',
    remoteAvatar: '',
    groupParticipants: [],
    groupRtcProfiles: {},
    groupWaiting: false,
    initialAudioMuted: false,
    initialVideoMuted: false,
    audioMuted: false,
    videoMuted: false,
    audioCommandId: 0,
    videoCommandId: 0
  }
}

function createHarness() {
  const view = createEmptyView()
  const listeners = new Set<(next: CallViewProps) => void>()
  const callUi = {
    getView: vi.fn(() => ({ ...view })),
    onChange: vi.fn((listener: (next: CallViewProps) => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }),
    syncMediaToCore: vi.fn(),
    reportRtcEvent: vi.fn(async () => undefined)
  } as unknown as CallUiBridge

  let onEvent: Handler | undefined
  const core = {
    onEvent: vi.fn((fn: Handler) => { onEvent = fn; return () => { onEvent = undefined } }),
    getCurrentCallId: vi.fn(() => 'call_1'),
    canAccept: vi.fn(() => false),
    answerCall: vi.fn(async () => undefined),
    hangup: vi.fn(async () => undefined)
  } as unknown as CallKitCore

  /** 模拟宿主侧状态变化并把快照推给监听者 */
  const push = (next: Partial<CallViewProps>) => {
    Object.assign(view, next)
    listeners.forEach((listener) => listener({ ...view }))
  }

  return { callUi, core, push, dispatch: (event: unknown) => onEvent?.(event) }
}

const viewEmits = () => emitted.filter((item) => item.event === CALL_STAGE_VIEW)

describe('attachCallStageHost', () => {
  beforeEach(() => {
    bus.clear()
    emitted.length = 0
  })

  it.each(['rtcTokenFetchFailed', 'rtcUidMissing'])('%s 仅在当前通话补取失败时挂断一次', type => {
    const { callUi, core, push, dispatch } = createHarness()
    const toast = vi.fn()
    const detach = attachCallStageHost({ callUi, core })
    ;(uni as any).showToast = toast
    const fail = (callId: string, phase: string) =>
      dispatch({ type: 'callError', payload: { callId, type, context: { phase } } })
    try {
      push({ visible: true, callId: 'call_1' })
      fail('call_1', 'prefetch')
      fail('old', 'join')
      expect(core.hangup).not.toHaveBeenCalled()
      expect(toast).not.toHaveBeenCalled()
      fail('call_1', 'join')
      fail('call_1', 'join')
      expect(core.hangup).toHaveBeenCalledExactlyOnceWith({ callId: 'call_1' })
      expect(toast).toHaveBeenCalledTimes(1)
    } finally {
      delete (uni as any).showToast
      detach()
    }
  })

  it.each(['accept', 'refuse', 'hangup'] as const)('%s 失败事件和异常合并一次，允许重试', async action => {
    const { callUi, core, push, dispatch } = createHarness()
    const onAcceptFailed = vi.fn()
    const onEndFailed = vi.fn()
    const detach = attachCallStageHost({ callUi, core, onAcceptFailed, onEndFailed })
    push({ visible: true, callId: 'call_1', ringing: true })
    const fail = async () => {
      dispatch({ type: 'callError', payload: { callId: 'call_1', error: 'offline',
        type: action === 'hangup' ? 'hangupSendFailed' : 'answerSendFailed', context: { result: action } } })
      throw Error('offline')
    }
    const method = action === 'hangup' ? core.hangup : core.answerCall
    vi.mocked(method).mockImplementationOnce(fail).mockRejectedValueOnce(Error('retry'))
    for (const n of [1, 2]) {
      uni.$emit(CALL_STAGE_ACTION, { type: action, callId: 'call_1' })
      await Promise.resolve()
      expect(onAcceptFailed).toHaveBeenCalledTimes(action === 'accept' ? n : 0)
      expect(onEndFailed).toHaveBeenCalledTimes(action === 'accept' ? 0 : n)
      const key = action === 'accept' ? 'acceptResetId' : 'endResetId'
      expect(viewEmits().slice(-1)[0].payload[key]).toBe(n)
    }
    detach()
  })

  it('页面 ready → 立刻回推一次快照', () => {
    const { callUi, core } = createHarness()
    attachCallStageHost({ callUi, core })

    bus.get(CALL_STAGE_ACTION)!.forEach((handler) => handler({ type: 'ready' }))

    expect(viewEmits()).toHaveLength(1)
    expect(viewEmits()[0].payload.visible).toBe(false)
  })

  it('callUi 变化 → 广播快照（跨上下文只能传可序列化数据）', () => {
    const { callUi, core, push } = createHarness()
    attachCallStageHost({ callUi, core })

    push({ visible: true, callDirection: 'incoming', ringing: true, remoteName: '张三' })

    const snapshot = viewEmits()
    const last = snapshot[snapshot.length - 1]
    expect(last.payload.visible).toBe(true)
    expect(last.payload.remoteName).toBe('张三')
  })

  it.each(['audio', 'video'] as const)('群 %s 退出后同一 callId 可再次接听和拒接，单次参与仍防重复挂断', async mediaType => {
    const { callUi, core, push } = createHarness()
    attachCallStageHost({ callUi, core })
    const callId = 'call_1'
    const act = (type: string) => bus.get(CALL_STAGE_ACTION)!.forEach(fn => fn({ type, callId }))
    push({ visible: true, groupMode: true, mediaType, callId, shouldJoin: true })
    act('hangup')
    await Promise.resolve()
    act('hangup')
    expect(core.hangup).toHaveBeenCalledTimes(1)

    for (const action of ['accept', 'refuse', 'accept']) {
      push({ visible: false })
      push({ visible: true, callDirection: 'incoming', ringing: true, shouldJoin: false, callId })
      act(action)
      await Promise.resolve()
    }
    expect(vi.mocked(core.answerCall).mock.calls.map(([params]) => params.result)).toEqual(['accept', 'refuse', 'accept'])
  })

  it('accept → 转成 core.answerCall(accept)', async () => {
    const { callUi, core } = createHarness()
    attachCallStageHost({ callUi, core })

    bus.get(CALL_STAGE_ACTION)!.forEach((handler) => handler({ type: 'accept', callId: 'call_1' }))

    expect(core.answerCall).toHaveBeenCalledWith({ callId: 'call_1', result: 'accept' })
  })

  it('refuse → 转成 core.answerCall(refuse)', () => {
    const { callUi, core } = createHarness()
    attachCallStageHost({ callUi, core })

    bus.get(CALL_STAGE_ACTION)!.forEach((handler) => handler({ type: 'refuse', callId: 'call_1' }))

    expect(core.answerCall).toHaveBeenCalledWith({ callId: 'call_1', result: 'refuse' })
  })

  it('来电状态系统返回 → refuse，而不是只关闭页面', () => {
    const { callUi, core } = createHarness()
    ;(core.canAccept as any).mockReturnValue(true)
    attachCallStageHost({ callUi, core })

    bus.get(CALL_STAGE_ACTION)!.forEach((handler) => handler({ type: 'back', callId: 'call_1' }))

    expect(core.answerCall).toHaveBeenCalledWith({ callId: 'call_1', result: 'refuse' })
    expect(core.hangup).not.toHaveBeenCalled()
  })

  it('通话中系统返回 → hangup', () => {
    const { callUi, core } = createHarness()
    attachCallStageHost({ callUi, core })

    bus.get(CALL_STAGE_ACTION)!.forEach((handler) => handler({ type: 'back', callId: 'call_1' }))

    expect(core.hangup).toHaveBeenCalledTimes(1)
    expect(core.answerCall).not.toHaveBeenCalled()
  })

  it('没有进行中的通话时 accept 不调用 core', () => {
    const { callUi, core } = createHarness()
    ;(core.getCurrentCallId as any).mockReturnValue(null)
    attachCallStageHost({ callUi, core })

    bus.get(CALL_STAGE_ACTION)!.forEach((handler) => handler({ type: 'accept', callId: 'call_1' }))

    expect(core.answerCall).not.toHaveBeenCalled()
  })

  it('hangup / 静音回写', () => {
    const { callUi, core } = createHarness()
    attachCallStageHost({ callUi, core })

    bus.get(CALL_STAGE_ACTION)!.forEach((handler) => handler({ type: 'hangup', callId: 'call_1' }))
    bus.get(CALL_STAGE_ACTION)!.forEach((handler) => handler({ type: 'audio-muted', muted: true, callId: 'call_1' }))
    bus.get(CALL_STAGE_ACTION)!.forEach((handler) => handler({ type: 'video-muted', muted: false, callId: 'call_1' }))

    expect(core.hangup).toHaveBeenCalledTimes(1)
    expect(callUi.syncMediaToCore).toHaveBeenNthCalledWith(1, { audioMuted: true })
    expect(callUi.syncMediaToCore).toHaveBeenNthCalledWith(2, { videoMuted: false })
  })

  it('nvue RTC 生命周期、媒体和错误事件 → CallUiBridge', async () => {
    const { callUi, core } = createHarness()
    attachCallStageHost({ callUi, core })
    const reports = [
      { type: 'rtcJoined', payload: { uid: 1 } },
      { type: 'userJoined', payload: { uid: 9 } },
      { type: 'userAudioMuted', payload: { uid: 9 } },
      { type: 'userLeft', payload: { uid: 9 } },
      { type: 'rtcLeft', payload: { uid: 1 } },
      { type: 'error', payload: { error: 'native failed', errorCode: 17 } }
    ]

    reports.forEach((report) => {
      bus.get(CALL_STAGE_ACTION)!.forEach((handler) => handler({ type: 'rtc-event', report, callId: 'call_1' }))
    })
    await Promise.resolve()

    expect(callUi.reportRtcEvent).toHaveBeenCalledTimes(reports.length)
    reports.forEach((report, index) => {
      expect(callUi.reportRtcEvent).toHaveBeenNthCalledWith(index + 1, report)
    })
  })

  it('closed → 通知宿主复位导航标记', () => {
    const { callUi, core, push } = createHarness()
    const onClosed = vi.fn()
    attachCallStageHost({ callUi, core, onClosed })
    push({ visible: true, callId: 'call_1' })

    bus.get(CALL_STAGE_ACTION)!.forEach((handler) => handler({ type: 'closed', callId: 'call_1' }))

    expect(onClosed).toHaveBeenCalledTimes(1)
  })

  it('未携带 callId 或旧 callId 的动作一律不产生副作用', () => {
    const { callUi, core, push } = createHarness()
    const onClosed = vi.fn()
    attachCallStageHost({ callUi, core, onClosed })
    push({ visible: true, callId: 'call_1' })
    const emit = (action: Record<string, unknown>) =>
      bus.get(CALL_STAGE_ACTION)!.forEach((handler) => handler(action))

    // 无 callId：新协议下必须拒绝，避免旧页面误操作当前通话
    emit({ type: 'hangup' })
    emit({ type: 'accept' })
    emit({ type: 'audio-muted', muted: true })
    // 旧 callId：同样不得影响 call_1
    emit({ type: 'hangup', callId: 'call_old' })
    emit({ type: 'refuse', callId: 'call_old' })
    emit({ type: 'audio-muted', muted: true, callId: 'call_old' })
    emit({ type: 'closed', callId: 'call_old' })

    expect(core.hangup).not.toHaveBeenCalled()
    expect(core.answerCall).not.toHaveBeenCalled()
    expect(callUi.syncMediaToCore).not.toHaveBeenCalled()
    expect(onClosed).not.toHaveBeenCalled()
  })

  it('旧页面 closed 不得复位新通话的导航标记，也不得挂断新通话', () => {
    const { callUi, core, push } = createHarness()
    const onClosed = vi.fn()
    attachCallStageHost({ callUi, core, onClosed })
    push({ visible: true, callId: 'call_1' })
    push({ visible: true, callId: 'call_2' })
    ;(core.getCurrentCallId as any).mockReturnValue('call_2')

    bus.get(CALL_STAGE_ACTION)!.forEach((handler) => handler({ type: 'closed', callId: 'call_1' }))

    expect(onClosed).not.toHaveBeenCalled()
    expect(core.hangup).not.toHaveBeenCalled()
  })

  it('异常退场（页面仍可见）按当前角色拒接或挂断，重复 closed 幂等', () => {
    const { callUi, core, push } = createHarness()
    const onClosed = vi.fn()
    attachCallStageHost({ callUi, core, onClosed })
    push({ visible: true, callId: 'call_1' })
    ;(core.canAccept as any).mockReturnValue(true)
    const emit = () =>
      bus.get(CALL_STAGE_ACTION)!.forEach((handler) => handler({ type: 'closed', callId: 'call_1' }))

    emit()
    emit()

    expect(core.answerCall).toHaveBeenCalledTimes(1)
    expect(core.answerCall).toHaveBeenCalledWith({ callId: 'call_1', result: 'refuse' })
    expect(core.hangup).not.toHaveBeenCalled()
    expect(onClosed).toHaveBeenCalledTimes(1)
  })

  it('detach 后不再广播、也不再响应动作', () => {
    const { callUi, core, push } = createHarness()
    const detach = attachCallStageHost({ callUi, core })
    const countBefore = viewEmits().length

    detach()
    push({ visible: true })
    bus.get(CALL_STAGE_ACTION)!.forEach((handler) => handler({ type: 'hangup', callId: 'call_1' }))

    expect(viewEmits()).toHaveLength(countBefore)
    expect(core.hangup).not.toHaveBeenCalled()
  })

  it('detach 可重复调用', () => {
    const { callUi, core } = createHarness()
    const detach = attachCallStageHost({ callUi, core })

    expect(() => {
      detach()
      detach()
    }).not.toThrow()
  })
})

describe('群通话邀请面板', () => {
  beforeEach(() => { bus.clear(); emitted.length = 0 })

  it.each(['audio', 'video'] as const)('%s 仅接通后可邀请，翻页保留选择，切换通话丢弃旧操作', async mediaType => {
    const { core, callUi, push } = createHarness()
    const ids = Array.from({ length: 21 }, (_, index) => 'member_' + index)
    callUi.loadGroupIds = vi.fn(async () => ids)
    callUi.loadInviteProfiles = vi.fn(async (ids: string[]) => ids.map(userId => ({ userId, nickname: '昵称_' + userId })))
    Object.assign(core, { isInCall: () => true, getGroupCallParticipants: () => [], inviteMoreParticipants: vi.fn() })
    const detach = attachCallStageHost({ core, callUi })
    const action = (op: string, userId?: string) => uni.$emit(CALL_STAGE_ACTION, { type: 'group-invite', op, userId, callId: 'call_1' })
    const latest = () => viewEmits().slice(-1)[0].payload
    push({ visible: true, callId: 'call_1', groupId: 'g', mediaType, shouldJoin: true })
    action('open')
    push({ groupMode: true, shouldJoin: false })
    action('open')
    push({ shouldJoin: true, ringing: true })
    action('open')
    expect(callUi.loadGroupIds).not.toHaveBeenCalled()
    push({ ringing: false })
    action('open')
    await vi.waitFor(() => expect(latest().invitePicker.rows[0]?.name).toBe('昵称_member_0'))
    action('toggle', ids[0])
    action('next')
    expect(latest().invitePicker.rows).toHaveLength(1)
    action('toggle', ids[20])
    action('prev')
    expect(latest().invitePicker.count).toBe(2)
    expect(latest().invitePicker.rows[0].selected).toBe(true)
    push({ callId: 'call_2' })
    action('send')
    expect(latest().invitePicker).toBeUndefined()
    expect(core.inviteMoreParticipants).not.toHaveBeenCalled()
    detach()
  })
})
