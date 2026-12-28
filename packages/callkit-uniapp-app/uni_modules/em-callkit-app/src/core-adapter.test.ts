import { describe, expect, it, vi } from 'vitest'
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'
import type { RtcAdapter } from '@easemob-community/callkit-core-v5'
import { attachCallStageHost, CALL_STAGE_ACTION, CALL_STAGE_VIEW } from './ui/callStageHost'
import { createUniappAppCallKit } from './core-adapter'

function createMockClient() {
  const handlers = new Map<string, any>()
  const client = {
    chatManager: {
      createTextMessage: vi.fn((options: any) => ({ ...options })),
      createCmdMessage: vi.fn((options: any) => ({ ...options })),
      sendMessage: vi.fn(async (message: any) => message)
    },
    addEventHandler: vi.fn((id: string, handler: any) => {
      handlers.set(id, handler)
    }),
    removeEventHandler: vi.fn((id: string) => {
      handlers.delete(id)
    }),
    getCurrentUserId: vi.fn(() => 'user_local'),
    getClientResource: vi.fn(() => 'dev_me'),
    getRTCTokenInfo: vi.fn(async () => ({
      rtcToken: 'rtc_token',
      appId: 'app_x',
      rtcUid: 789,
      expireAt: Date.now() + 3600_000
    })),
    getUserIdsWithRTCUids: vi.fn(async () => ({}))
  }
  return { client, handlers }
}

function createMockRtcAdapter(): RtcAdapter {
  return {
    joinChannel: vi.fn(async () => {}),
    leaveChannel: vi.fn(async () => {}),
    publishLocalTracks: vi.fn(async () => {}),
    unpublishLocalTracks: vi.fn(async () => {}),
    subscribeRemoteUser: vi.fn(async () => {}),
    unsubscribeRemoteUser: vi.fn(async () => {}),
    setAudioEnabled: vi.fn(async () => {}),
    setVideoEnabled: vi.fn(async () => {})
  } as unknown as RtcAdapter
}

const buildInviteMessage = () => ({
  type: 'text',
  msgLocalId: 'msg_1',
  from: 'user_a',
  to: 'user_local',
  body: { content: '' },
  ext: {
    action: 'invite',
    callId: 'call_1',
    callerIMName: 'user_a',
    calleeIMName: 'user_local',
    callerDevId: 'dev_a',
    channelName: 'ch_1',
    type: CALL_TYPE.VIDEO_1V1,
    chatType: CALL_TYPE.VIDEO_1V1,
    ts: Date.now(),
    msgType: 'rtcCallWithAgora'
  }
})

describe('createUniappAppCallKit — rtcOwnership', () => {
  it('默认 adapter 模式：既无 createRtcSession 也无 rtcAdapter → 抛错', () => {
    const { client } = createMockClient()
    expect(() => createUniappAppCallKit({ client: client as any })).toThrow(/createRtcSession/)
  })

  it('adapter 模式：传入 rtcAdapter 时原样使用，且不创建 callUi', async () => {
    const { client } = createMockClient()
    const rtcAdapter = createMockRtcAdapter()

    const callkit = createUniappAppCallKit({ client: client as any, rtcAdapter })

    expect(callkit.rtcAdapter).toBe(rtcAdapter)
    expect(callkit.callUi).toBeUndefined()
    await callkit.dispose()
  })

  it('component 模式：无需 createRtcSession，rtcAdapter 为 undefined，callUi 存在', async () => {
    const { client } = createMockClient()

    const callkit = createUniappAppCallKit({ client: client as any, rtcOwnership: 'component' })

    expect(callkit.rtcAdapter).toBeUndefined()
    expect(callkit.callUi).toBeDefined()
    await callkit.dispose()
  })

  it('非法 rtcOwnership → 抛错', () => {
    const { client } = createMockClient()
    expect(() =>
      createUniappAppCallKit({ client: client as any, rtcOwnership: 'bogus' as any })
    ).toThrow(/rtcOwnership/)
  })

  it('component 模式：来电事件经 core 驱动 callUi，且业务 onEvent 仍收到', async () => {
    const { client, handlers } = createMockClient()
    const onEvent = vi.fn()

    const callkit = createUniappAppCallKit({
      client: client as any,
      rtcOwnership: 'component',
      defaultRtcAppId: 'app_fallback',
      onEvent
    })

    const handler = Array.from(handlers.values())[0]
    await handler.onMessage(buildInviteMessage())

    const view = callkit.callUi!.getView()
    expect(view.visible).toBe(true)
    expect(view.channelName).toBe('ch_1')
    expect(view.token).toBe('rtc_token')
    expect(view.uid).toBe(789)
    expect(view.appId).toBe('app_x')
    expect(view.callDirection).toBe('incoming')
    expect(view.ringing).toBe(true)
    expect(onEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'incomingCall' }))

    await callkit.dispose()
  })

  it('SDK5 在线邀请和取消信令的 ext.ts 被截断时，真实 Core 仍正常来电和取消', async () => {
    const { client, handlers } = createMockClient()
    const callkit = createUniappAppCallKit({ client: client as any, rtcOwnership: 'component' })
    const handler = Array.from(handlers.values())[0]
    const invite = buildInviteMessage()
    try {
      await handler.onMessage({ ...invite, isOnline: true, timestamp: Date.now(), ext: { ...invite.ext, ts: 105935806 } })
      expect(callkit.callUi!.getView()).toMatchObject({ visible: true, ringing: true, callDirection: 'incoming' })

      const cancel = {
        type: 'cmd', from: invite.from, to: invite.to, isOnline: true, timestamp: Date.now(),
        body: { action: 'rtcCall' },
        ext: { ...invite.ext, action: 'cancelCall', ts: 105949675 }
      }
      await handler.onMessage({ ...cancel, timestamp: Date.now() - 61_000 })
      expect(callkit.callUi!.getView().visible).toBe(true)
      await handler.onMessage(cancel)
      expect(callkit.callUi!.getView().visible).toBe(false)
    } finally {
      await callkit.dispose()
    }
  })

  it.each(['sender', 'envelope', 'unverifiable'] as const)('不会把旧邀请或无法验证的离线邀请当作来电：%s', async (source) => {
    const { client, handlers } = createMockClient()
    const callkit = createUniappAppCallKit({ client: client as any, rtcOwnership: 'component' })
    const handler = Array.from(handlers.values())[0]
    const invite = buildInviteMessage()
    const now = Date.now()
    const old = now - 60_000
    try {
      await handler.onMessage({
        ...invite,
        isOnline: source === 'envelope',
        timestamp: source === 'envelope' ? old : now,
        ext: { ...invite.ext, ts: source === 'sender' ? old : 105935806 }
      })
      expect(callkit.callUi!.getView().visible).toBe(false)
      expect(client.getRTCTokenInfo).not.toHaveBeenCalled()
    } finally {
      await callkit.dispose()
    }
  })

  it('component 模式：未配置 defaultRtcAppId 时，用 SDK 的 getRTCTokenInfo 自动补齐主叫预览 appId', async () => {
    const { client } = createMockClient()

    const callkit = createUniappAppCallKit({ client: client as any, rtcOwnership: 'component' })

    callkit.callUi!.handleEvent({
      type: 'singleCallInvited',
      payload: {
        callId: 'call_out',
        channel: 'ch_out',
        callType: CALL_TYPE.VIDEO_1V1,
        callerUserId: 'user_local',
        calleeUserId: 'user_b',
        isCaller: true
      }
    } as any)

    // 与 Core 同源：直接问 SDK，宿主不需要维护常量
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(callkit.callUi!.getView().appId).toBe('app_x')
    expect(client.getRTCTokenInfo).toHaveBeenCalledTimes(1)

    await callkit.dispose()
  })

  it.each([undefined, 'configured'])('component 缺少 App ID 仍显示来电，宿主兜底 %s', async defaultRtcAppId => {
    const { client, handlers } = createMockClient()
    client.getRTCTokenInfo.mockResolvedValue({ appId: '', rtcUid: 789, rtcToken: 'test', expireAt: Date.now() + 60000 })
    const callkit = createUniappAppCallKit({ client: client as any, rtcOwnership: 'component', defaultRtcAppId })
    try {
      await Array.from(handlers.values())[0].onMessage(buildInviteMessage())
      const view = callkit.callUi!.getView()
      expect(view.visible).toBe(true)
      expect(view.ringing).toBe(true)
      if (defaultRtcAppId) expect(view.appId).toBe(defaultRtcAppId)
      await callkit.core.answerCall({ callId: 'call_1', accept: true })
      await Array.from(handlers.values())[0].onMessage({
        type: 'cmd', from: 'user_a', to: 'user_local', body: { action: 'rtcCall' },
        ext: { action: 'confirmCallee', callId: 'call_1', callerDevId: 'dev_a',
          calleeDevId: 'dev_me', result: 'accept', ts: Date.now(), msgType: 'rtcCallWithAgora' }
      })
      await new Promise(resolve => setTimeout(resolve, 0))
      expect(callkit.callUi!.getView()).toMatchObject({ ringing: false, shouldJoin: Boolean(defaultRtcAppId) })
      expect(client.getRTCTokenInfo).toHaveBeenCalledTimes(defaultRtcAppId ? 1 : 2)
      expect(client.chatManager.sendMessage).toHaveBeenCalledTimes(2)
    } finally {
      await callkit.dispose()
    }
  })

  it('真实 Core 接听发送失败只回执一次，舞台恢复后可重试并拒接', async () => {
    const { client, handlers } = createMockClient()
    const callkit = createUniappAppCallKit({ client: client as any, rtcOwnership: 'component' })
    const onAcceptFailed = vi.fn()
    const onEndFailed = vi.fn()
    const bus = { $on: vi.fn(), $off: vi.fn(), $emit: vi.fn() }
    vi.stubGlobal('uni', bus)
    const detach = attachCallStageHost({ core: callkit.core, callUi: callkit.callUi!, onAcceptFailed, onEndFailed })
    try {
      const dispatch = bus.$on.mock.calls.find(([name]) => name === CALL_STAGE_ACTION)![1]
      await Array.from(handlers.values())[0].onMessage(buildInviteMessage())
      client.chatManager.sendMessage.mockRejectedValueOnce(Error('offline'))
      dispatch({ type: 'accept', callId: 'call_1' })
      await vi.waitFor(() => expect(onAcceptFailed).toHaveBeenCalledTimes(1))
      expect(bus.$emit).toHaveBeenCalledWith(CALL_STAGE_VIEW, expect.objectContaining({
        callId: 'call_1', ringing: true, acceptResetId: 1
      }))
      expect(callkit.core.canAccept()).toBe(true)
      client.chatManager.sendMessage.mockRejectedValueOnce(Error('offline'))
      dispatch({ type: 'refuse', callId: 'call_1' })
      await vi.waitFor(() => expect(onEndFailed).toHaveBeenCalledTimes(1))
      expect(onAcceptFailed).toHaveBeenCalledTimes(1)
      expect(callkit.core.isIdle()).toBe(true)
      expect(callkit.callUi!.getView().visible).toBe(false)
    } finally {
      detach()
      vi.unstubAllGlobals()
      await callkit.dispose()
    }
  })

  it('component 模式 RTC 错误经真实 Core 暴露给宿主', async () => {
    const { client } = createMockClient()
    const onEvent = vi.fn()
    const callkit = createUniappAppCallKit({
      client: client as any,
      rtcOwnership: 'component',
      onEvent
    })

    await callkit.callUi!.reportRtcEvent({
      type: 'error',
      payload: { error: 'native failed', errorCode: 17 }
    })

    expect(onEvent).toHaveBeenCalledWith({
      type: 'rtcReport',
      payload: {
        type: 'error',
        payload: { error: 'native failed', errorCode: 17 }
      }
    })
    await callkit.dispose()
  })

  it('活动通话销毁时先由 Core 完成 leave，再释放自有 RTC adapter', async () => {
    const { client, handlers } = createMockClient()
    const order: string[] = []
    let releaseLeave!: () => void
    const leavePending = new Promise<void>((resolve) => { releaseLeave = resolve })
    const session = {
      onStateChange: vi.fn(), on: vi.fn(), cancelPendingOperations: vi.fn(),
      join: vi.fn(async () => { order.push('join'); return { uid: 789 } }),
      leave: vi.fn(async () => { order.push('leave'); await leavePending }),
      dispose: vi.fn(async () => { order.push('dispose') }),
      enableLocalAudio: vi.fn(async () => {}), muteLocalAudio: vi.fn(async () => {}),
      enableLocalVideo: vi.fn(async () => {}), muteLocalVideo: vi.fn(async () => {}), startPreview: vi.fn(async () => {})
    }
    const callkit = createUniappAppCallKit({ client: client as any, createRtcSession: () => session as any })
    await callkit.core.inviteCall({ calleeUserId: 'user_b', callType: CALL_TYPE.VIDEO_1V1 })
    await Array.from(handlers.values())[0].onMessage({
      type: 'cmd', from: 'user_b', to: 'user_local', body: { action: 'rtcCall' },
      ext: {
        action: 'answerCall', callId: callkit.core.getCurrentCallId(), callerDevId: 'dev_me',
        calleeDevId: 'dev_b', result: 'accept', ts: Date.now(), msgType: 'rtcCallWithAgora'
      }
    })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(session.join).toHaveBeenCalledTimes(1)

    const disposing = callkit.dispose()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(order).toEqual(['join', 'leave'])
    releaseLeave()
    await disposing
    expect(order).toEqual(['join', 'leave', 'dispose'])
  })

  it('dispose 会摘掉 IM handler 并销毁桥接', async () => {
    const { client } = createMockClient()
    const callkit = createUniappAppCallKit({ client: client as any, rtcOwnership: 'component' })

    await callkit.dispose()

    expect(client.removeEventHandler).toHaveBeenCalled()
    // 销毁后事件不应再驱动视图
    callkit.callUi!.handleEvent({
      type: 'incomingCall',
      payload: { callId: 'c', callType: CALL_TYPE.AUDIO_1V1, channel: 'ch' }
    } as any)
    expect(callkit.callUi!.getView().visible).toBe(false)
  })
})
