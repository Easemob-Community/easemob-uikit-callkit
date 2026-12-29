import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { attachCallWindow, type CallWindowOptions } from './callWindow'
import { overlayController, overlayState } from '../ui/overlay.js'
import { pageSession } from '../rtc/pageSession.js'
import { CALL_STAGE_VIEW, CALL_STAGE_ACTION } from '../ui/callStageHost'

const cases = [
  [false, 'audio'], [false, 'video'], [true, 'audio'], [true, 'video']
] as const
const bus = new Map<string, Set<Function>>()
const player = { play: vi.fn(), stop: vi.fn(), destroy: vi.fn() }
const device = {
  $on(name: string, callback: Function) {
    if (!bus.has(name)) bus.set(name, new Set())
    bus.get(name)!.add(callback)
  },
  $off(name: string, callback: Function) { bus.get(name)?.delete(callback) },
  $emit(name: string, data: any) { bus.get(name)?.forEach(fn => fn(data)) },
  createInnerAudioContext: () => player,
  onAppHide: (fn: Function) => device.$on('hide', fn),
  onAppShow: (fn: Function) => device.$on('show', fn),
  offAppHide: (fn: Function) => device.$off('hide', fn),
  offAppShow: (fn: Function) => device.$off('show', fn),
  navigateTo: vi.fn(),
  getSystemInfoSync: () => ({ windowWidth: 375, windowHeight: 740, statusBarHeight: 30 })
}
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('uni', device)
  vi.clearAllMocks()
  device.navigateTo.mockImplementation(({ url }) => {
    device.$emit(CALL_STAGE_ACTION, { type: 'ready', pageId: url.split('ckPage=')[1] })
  })
  bus.clear()
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

function setup(groupMode = false, mediaType = 'audio', enabled = true,
  subscribeActiveSpeaker?: NonNullable<CallWindowOptions['miniWindow']>['subscribeActiveSpeaker']) {
  let view: any = { visible: false, groupMode, mediaType, groupParticipants: [], groupRtcProfiles: {},
    callId: 'first', callDirection: 'incoming', callerId: 'amy', groupName: '研发', token: 'private' }
  const listeners = new Set<Function>()
  const reportRtcEvent = vi.fn(async () => {})
  const callUi: any = {
    getView: () => view, reportRtcEvent,
    syncMediaToCore: vi.fn((data: any) => {
      if (typeof data.audioMuted === 'boolean') push({ audioMuted: data.audioMuted })
      if (typeof data.videoMuted === 'boolean') push({ videoMuted: data.videoMuted })
    }),
    handleMediaCommandError: vi.fn(),
    onChange(fn: Function) { listeners.add(fn); return () => listeners.delete(fn) }
  }
  function push(data: any) {
    view = { ...view, ...data }
    listeners.forEach(fn => fn(view))
  }
  let error: Function
  const core: any = {
    getCurrentCallId: () => view.callId, canAccept: () => view.ringing,
    onEvent(fn: Function) { error = fn; return () => {} },
    answerCall: vi.fn(async () => {}), hangup: vi.fn(async () => {})
  }
  const handlers = new Map<string, Function>()
  const session: any = {
    on: vi.fn((name, fn) => { handlers.set(name, fn); return () => handlers.delete(name) }),
    join: vi.fn(async () => { handlers.get('joinChannelSuccess')!({ uid: 7 }) }),
    startPreview: vi.fn(), stopPreview: vi.fn(), enableLocalVideo: vi.fn(), muteLocalAudio: vi.fn(), handleConnectionFailure: vi.fn(),
    setSpeakerphoneEnabled: vi.fn(), leave: vi.fn(), dispose: vi.fn()
  }
  const createSession = vi.fn(() => session)
  const host = attachCallWindow({ callUi, core, incomingCallMode: enabled ? 'banner' : 'fullscreen',
    miniWindow: { enabled, createSession, subscribeActiveSpeaker } })
  const canvas = { bindVideo: vi.fn(() => 0), unbindVideo: vi.fn(() => 0) }
  const state = overlayState()
  const card = overlayController(state, () => canvas, fn => fn())
  card.activate(true)
  let snapshot: any
  device.$on(CALL_STAGE_VIEW, (data: any) => { snapshot = data })
  const incoming = () => push({ visible: true, ringing: true, shouldJoin: false })
  function close(pageId = snapshot.pageId) {
    device.$emit(CALL_STAGE_ACTION, { type: 'closed', callId: view.callId, pageId })
  }
  function sendFailure() {
    error({ type: 'callError', payload: { type: 'answerSendFailed', context: { result: 'accept' }, callId: view.callId } })
  }
  return { core, host, callUi, session, createSession, canvas, card, state, handlers, reportRtcEvent,
    push, incoming, close, sendFailure, snapshot: () => snapshot }
}

describe('App call windows', () => {
  it('updates the banner and fullscreen page without restarting the ringtone or opening another page', async () => {
    const h = setup()
    h.incoming()
    expect(h.state.card.theme.appearance).toBe('dark')
    h.host.setThemeMode('light')
    expect(h.state.style.backgroundColor).toBe('#ffffff')
    h.card.click('restore')
    expect(h.snapshot().theme.appearance).toBe('light')
    h.host.setThemeMode('dark')
    expect(h.snapshot().theme.appearance).toBe('dark')
    expect(device.navigateTo).toHaveBeenCalledTimes(1)
    expect(player.play).toHaveBeenCalledTimes(1)
    await h.host.dispose()
  })

  it('translates an incoming group call without replacing the current call page', async () => {
    const h = setup(true, 'video')
    h.incoming()
    h.host.setLanguage('en')
    expect(h.state.card.subtitle).toBe('amy invited you to a group video call')
    expect(h.state.card.title).toBe('研发')
    h.card.click('restore')
    const id = h.snapshot().pageId
    h.host.setLanguage('zh-TW')
    expect(h.snapshot().messages.accept).toBe('接聽')
    expect(h.snapshot().pageId).toBe(id)
    expect(device.navigateTo).toHaveBeenCalledTimes(1)
    expect(player.play).toHaveBeenCalledTimes(1)
    await h.host.dispose()
  })

  it.each(cases)('incoming group=%s media=%s', async (group, media) => {
    const h = setup(group, media)
    h.push({ groupMode: group })
    h.incoming()
    h.incoming()
    expect(h.state.card.title).toBe(group ? '研发' : 'amy')
    expect(h.state.card.subtitle).toContain(media === 'audio' ? '语音' : '视频')
    expect(h.state.card).not.toHaveProperty('token')
    h.push({ remoteName: '张三' })
    expect(group ? h.state.card.subtitle : h.state.card.title).toContain('张三')
    expect(device.navigateTo).not.toHaveBeenCalled()
    expect(h.createSession).not.toHaveBeenCalled()
    h.card.click('restore')
    const old = h.snapshot().pageId
    expect(h.host.minimize()).toBe(true)
    h.close()
    h.card.click('restore')
    h.close(old)
    expect(h.core.answerCall).not.toHaveBeenCalled()
    expect(h.core.hangup).not.toHaveBeenCalled()
    expect(player.play).toHaveBeenCalledTimes(1)
    expect(device.navigateTo).toHaveBeenCalledTimes(2)
    h.host.minimize()
    h.close()
    h.card.click('refuse')
    h.card.click('refuse')
    expect(h.core.answerCall).toHaveBeenCalledExactlyOnceWith({ callId: 'first', result: 'refuse' })
    h.push({ visible: false })
    expect(player.stop).toHaveBeenCalledTimes(1)
    expect(h.state.card).toBeNull()
    await h.host.dispose()
  })

  it('waits for confirmation across send completion, retries on failure, ignores late response', async () => {
    const h = setup()
    h.incoming()
    h.card.click('accept')
    await Promise.resolve()
    h.card.click('accept')
    expect(h.core.answerCall).toHaveBeenCalledTimes(1)
    expect(device.navigateTo).not.toHaveBeenCalled()
    h.sendFailure()
    expect(player.play).toHaveBeenCalledTimes(2)
    let done!: () => void
    h.core.answerCall.mockImplementationOnce(() => new Promise<void>(resolve => { done = resolve }))
    h.card.click('accept')
    h.push({ ringing: false, shouldJoin: true })
    done()
    h.push({ ringing: false })
    expect(h.core.answerCall).toHaveBeenCalledTimes(2)
    expect(device.navigateTo).toHaveBeenCalledTimes(1)
    expect(player.stop).toHaveBeenCalledTimes(2)
    await h.host.dispose()
  })

  it.each(cases)('keeps a single native session group=%s media=%s', async (group, media) => {
    const h = setup(group, media)
    h.incoming()
    h.card.click('accept')
    h.push({ ringing: false, shouldJoin: true, uid: 7, audioMuted: true })
    const page = pageSession(h.snapshot().windowSession)
    await page.join({})
    expect(h.host.minimize()).toBe(false)
    const event = (name: string, uid: number, state = 2) => h.handlers.get(name)!({ uid, state })
    event('userJoined', 8)
    if (media === 'video') event('remoteVideoStateChanged', 8)
    if (group) {
      event('userJoined', 9)
      event('remoteVideoStateChanged', 9)
      page.select(9)
    }
    await page.setSpeakerphoneEnabled(false)
    expect(h.host.minimize()).toBe(true)
    const old = h.snapshot().pageId
    await page.dispose()
    h.close()
    expect(h.host.getWindowMode()).toBe('minimized')
    expect(h.state.card.muted).toBe(true)
    const bindings = h.canvas.bindVideo.mock.calls.length
    h.host.setLanguage('en')
    expect(h.state.card.labels.restore).toBe('Restore full-screen call')
    h.host.setThemeMode('light')
    expect(h.state.card.theme.appearance).toBe('light')
    expect(h.canvas.bindVideo).toHaveBeenCalledTimes(bindings)
    expect(h.session.join).toHaveBeenCalledTimes(1)
    if (media === 'video') {
      expect(h.canvas.bindVideo).toHaveBeenCalledWith(group ? 9 : 8)
      if (group) {
        event('userOffline', 9)
        expect(h.canvas.bindVideo).toHaveBeenLastCalledWith(8)
      }
      event('remoteVideoStateChanged', 8, 0)
      expect(h.state.card.uid).toBe(0)
      expect(h.canvas.unbindVideo).toHaveBeenCalled()
    }
    vi.advanceTimersByTime(5000)
    expect(h.state.duration).toBe('00:05')
    h.card.start({ touches: [{ pageX: 310, pageY: 60 }] })
    h.card.move({ touches: [{ pageX: 20, pageY: 180 }] })
    h.card.end()
    h.card.click('restore')
    expect(h.host.getWindowMode()).toBe('minimized')
    expect(h.state.style.left).toBe('12px')
    h.card.activate(false)
    const second = overlayState()
    const tab = overlayController(second, () => h.canvas, fn => fn())
    tab.activate(true)
    expect(second.card.callId).toBe('first')
    const reports = h.reportRtcEvent.mock.calls.length
    tab.click('restore')
    h.close(old)
    const restored = pageSession(h.snapshot().windowSession)
    expect(restored.speaker).toBe(false)
    await restored.join({})
    expect(h.reportRtcEvent).toHaveBeenCalledTimes(reports)
    expect(h.createSession).toHaveBeenCalledTimes(1)
    expect(h.session.join).toHaveBeenCalledTimes(1)
    expect(h.session.leave).not.toHaveBeenCalled()
    expect(h.session.dispose).not.toHaveBeenCalled()
    expect(h.core.hangup).not.toHaveBeenCalled()
    h.host.minimize()
    h.push({ visible: false })
    h.close(old)
    await restored.dispose()
    await h.host.dispose()
    expect(h.session.dispose).toHaveBeenCalledTimes(1)
    expect(h.handlers.size).toBe(0)
    expect(second.card).toBeNull()
  })

  it('falls back without a surface, rejects late page actions and releases on account switch', async () => {
    const h = setup()
    h.card.activate(false)
    h.incoming()
    vi.advanceTimersByTime(1000)
    const old = h.snapshot().pageId
    h.push({ visible: false })
    h.card.activate(true)
    h.push({ callId: 'next', visible: true })
    device.$emit(CALL_STAGE_ACTION, { type: 'ready', pageId: old })
    expect(h.snapshot().expired).toBe(true)
    h.close(old)
    expect(h.state.card.callId).toBe('next')
    await h.host.dispose()
    expect(player.destroy).toHaveBeenCalledTimes(2)
    expect(h.state.card).toBeNull()
    expect(h.core.answerCall).not.toHaveBeenCalled()
  })

  it('preserves normal navigation and accidental close handling when disabled', async () => {
    const h = setup(false, 'audio', false)
    h.incoming()
    expect(h.host.minimize()).toBe(false)
    expect(h.state.card).toBeNull()
    expect(player.play).not.toHaveBeenCalled()
    h.close()
    expect(h.core.answerCall).toHaveBeenCalledTimes(1)
    await h.host.dispose()
  })

  it('restores the entry after navigation failure and stops on unexpected unload', async () => {
    const h = setup()
    h.incoming()
    device.navigateTo.mockImplementationOnce(({ fail }) => fail(new Error('blocked')))
    h.card.click('restore')
    expect(h.state.card.mode).toBe('incoming-banner')
    h.card.click('restore')
    h.close()
    expect(h.core.answerCall).toHaveBeenCalledExactlyOnceWith({ callId: 'first', result: 'refuse' })
    await h.host.dispose()
  })

  it('keeps a clickable fallback on bind failure and releases the old canvas before resume', async () => {
    const h = setup(false, 'video')
    h.push({ callDirection: 'outgoing', ringing: true, visible: true })
    h.push({ ringing: false, shouldJoin: true, uid: 7 })
    const page = pageSession(h.snapshot().windowSession)
    await page.join({})
    h.handlers.get('userJoined')!({ uid: 9 })
    h.handlers.get('remoteVideoStateChanged')!({ uid: 9, state: 2 })
    h.canvas.bindVideo.mockReturnValue(-2)
    h.host.minimize()
    await page.dispose()
    h.close()
    vi.advanceTimersByTime(500)
    expect(h.state.failed).toBe(true)
    h.card.click('restore')
    expect(h.canvas.unbindVideo.mock.invocationCallOrder[0]).toBeLessThan(device.navigateTo.mock.invocationCallOrder[1])
    expect(h.host.getWindowMode()).toBe('fullscreen')
    expect(h.session.join).toHaveBeenCalledTimes(1)
    await h.host.dispose()
  })

  it('discards a queued canvas bind when the caller hangs up', async () => {
    let bind!: () => void
    const video = { bindVideo: vi.fn() }
    const controller = overlayController(overlayState(), () => video, fn => { bind = fn })
    controller.activate(true)
    device.$emit('em-callkit:overlay', { callId: 'ended', mode: 'minimized', video: true, uid: 7 })
    device.$emit('em-callkit:overlay', { mode: 'hidden' })
    bind()
    expect(video.bindVideo).not.toHaveBeenCalled()
    controller.dispose()
  })

  async function connected(video = false) {
    const h = setup(false, video ? 'video' : 'audio')
    h.push({ ringing: false, visible: true, shouldJoin: true, uid: 7, appId: 'app', channelName: 'channel' })
    const page = pageSession(h.snapshot().windowSession)
    await page.join({})
    h.handlers.get('userJoined')!({ uid: 8 })
    const minimize = async () => {
      expect(h.host.minimize()).toBe(true)
      await page.dispose()
      h.close()
    }
    return { ...h, page, minimize }
  }

  it('joins once on confirmation even when navigation is pending', async () => {
    const h = setup()
    device.navigateTo.mockImplementationOnce(() => {})
    h.incoming()
    h.card.click('accept')
    expect(h.createSession).not.toHaveBeenCalled()
    h.push({ ringing: false, shouldJoin: true, uid: 7, appId: 'app', channelName: 'channel' })
    await vi.advanceTimersByTimeAsync(1)
    expect(h.session.join).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      permissionOptions: { audio: true, video: false }, publishVideo: false
    }))
    expect(h.session.setSpeakerphoneEnabled).toHaveBeenCalledWith(true)
    await h.host.dispose()
  })

  it('owns the in-flight mute after the page unsubscribes', async () => {
    const h = await connected()
    let finish!: () => void
    h.session.muteLocalAudio.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve }))
    const result = h.page.muteLocalAudio(true).catch((error: any) => error.category)
    await vi.advanceTimersByTimeAsync(1)
    await h.minimize()
    expect(await result).toBe('cancelled')
    finish()
    await vi.advanceTimersByTimeAsync(1)
    expect(h.state.card.muted).toBe(true)
    expect(h.callUi.syncMediaToCore).toHaveBeenCalledTimes(1)
    expect(h.session.muteLocalAudio).toHaveBeenCalledTimes(1)
    await h.host.dispose()
  })

  it('compensates camera enable on preview failure, then accepts a retry', async () => {
    const h = await connected(true)
    await h.page.enableLocalVideo(false)
    await h.minimize()
    h.session.startPreview.mockRejectedValueOnce(new Error('preview failed'))
    h.push({ videoCommandId: 1, videoMuted: false })
    await vi.advanceTimersByTimeAsync(1)
    expect(h.session.enableLocalVideo.mock.calls).toEqual([[false], [true], [false]])
    expect(h.callUi.handleMediaCommandError).toHaveBeenCalledTimes(1)
    expect(h.state.card.camera).toBe(false)
    h.push({ videoCommandId: 2, videoMuted: false })
    await vi.advanceTimersByTimeAsync(1)
    expect(h.state.card.camera).toBe(true)
    expect(h.session.startPreview).toHaveBeenCalledTimes(2)
    await h.host.dispose()
  })

  it('ends the call if camera rollback also fails', async () => {
    const h = await connected(true)
    await h.minimize()
    h.session.startPreview.mockRejectedValueOnce(new Error('preview'))
    h.session.enableLocalVideo.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('rollback'))
    h.push({ videoCommandId: 3, videoMuted: false })
    await vi.advanceTimersByTimeAsync(1)
    expect(h.core.hangup).toHaveBeenCalledTimes(1)
    expect(h.session.dispose).toHaveBeenCalledTimes(1)
    await h.host.dispose()
  })

  it('keeps the call through reconnecting but never replays a failed connection', async () => {
    const h = await connected()
    await h.minimize()
    const connection = h.handlers.get('connectionStateChanged')!
    connection({ state: 4 })
    expect(h.state.card.reconnecting).toBe(true)
    connection({ state: 3 })
    expect(h.state.card.reconnecting).toBe(false)
    expect(h.core.hangup).not.toHaveBeenCalled()
    connection({ state: 5 })
    connection({ state: 5 })
    h.host.restore()
    expect(device.navigateTo).toHaveBeenCalledTimes(1)
    expect(h.session.handleConnectionFailure).toHaveBeenCalledTimes(1)
    expect(h.core.hangup).toHaveBeenCalledExactlyOnceWith({ callId: 'first' })
    expect(h.state.card).toBeNull()
    await h.host.dispose()
    expect(h.session.dispose).toHaveBeenCalledTimes(1)
  })

  it('locks minimize and sends hangup before leave resolves', async () => {
    const h = await connected()
    let finish!: () => void
    h.session.leave.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve }))
    device.$emit(CALL_STAGE_ACTION, { type: 'hangup', callId: 'first', pageId: h.snapshot().pageId })
    expect(h.host.minimize()).toBe(false)
    expect(h.core.hangup).toHaveBeenCalledTimes(1)
    await h.page.dispose()
    h.close()
    await vi.advanceTimersByTimeAsync(1)
    finish()
    await h.host.dispose()
    expect(h.core.hangup).toHaveBeenCalledTimes(1)
    expect(h.session.leave).toHaveBeenCalledTimes(1)
    expect(h.session.dispose).toHaveBeenCalledTimes(1)
  })

  it('does not acknowledge a failed canvas release, and lets a later tap retry', async () => {
    const h = await connected(true)
    h.handlers.get('remoteVideoStateChanged')!({ uid: 8, state: 2 })
    await h.minimize()
    h.canvas.unbindVideo.mockReturnValue(-2)
    h.card.click('restore')
    vi.advanceTimersByTime(200)
    expect(h.canvas.unbindVideo).toHaveBeenCalledTimes(3)
    expect(h.state.failed).toBe(true)
    expect(h.host.getWindowMode()).toBe('minimized')
    h.canvas.unbindVideo.mockReturnValue(0)
    h.card.click('restore')
    expect(h.host.getWindowMode()).toBe('fullscreen')
    await h.host.dispose()
  })

  it('bounds navigation retries and allows a newly active page to recover', async () => {
    const h = setup()
    h.card.activate(false)
    device.navigateTo.mockImplementation(({ fail }) => fail(new Error('blocked')))
    h.incoming()
    vi.advanceTimersByTime(5000)
    expect(device.navigateTo).toHaveBeenCalledTimes(3)
    h.card.activate(true)
    expect(h.state.card.mode).toBe('incoming-banner')
    h.card.click('refuse')
    expect(h.core.answerCall).toHaveBeenCalledTimes(1)
    await h.host.dispose()
  })

  it.each([false, true])('入房途中切到后台，入房前已回前台=%s', async returned => {
    const h = setup(false, 'video')
    let finish!: () => void
    h.session.join.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve }))
    h.push({ visible: true, shouldJoin: true, uid: 7, appId: 'app', channelName: 'ch' })
    await vi.advanceTimersByTimeAsync(1)
    device.$emit('hide', {})
    if (returned) device.$emit('show', {})
    h.handlers.get('joinChannelSuccess')!({ uid: 7 })
    finish()
    await vi.advanceTimersByTimeAsync(1)
    expect(h.session.stopPreview).toHaveBeenCalledTimes(returned ? 0 : 1)
    device.$emit('show', {})
    await vi.advanceTimersByTimeAsync(1)
    expect(h.session.startPreview).toHaveBeenCalledTimes(returned ? 0 : 1)
    await h.host.dispose()
  })

  it('keeps preview alive across page teardown and pairs app hide/show in the host', async () => {
    const h = await connected(true)
    await h.minimize()
    expect(h.session.stopPreview).not.toHaveBeenCalled()
    device.$emit('hide', {})
    device.$emit('hide', {})
    device.$emit('show', {})
    device.$emit('show', {})
    await vi.advanceTimersByTimeAsync(1)
    expect(h.session.stopPreview).toHaveBeenCalledTimes(1)
    expect(h.session.startPreview).toHaveBeenCalledTimes(1)
    await h.host.dispose()
    expect(bus.get('hide')?.size).toBe(0)
  })

  it('prioritizes selection, stabilizes active speaker and unsubscribes on teardown', async () => {
    let speaker!: (uid: number) => void
    const off = vi.fn()
    const h = setup(true, 'video', true, (_, update) => { speaker = update; return off })
    h.push({ visible: true, shouldJoin: true, uid: 7, ringing: false })
    const page = pageSession(h.snapshot().windowSession)
    await page.join()
    for (const uid of [8, 9, 10]) {
      h.handlers.get('userJoined')!({ uid })
      h.handlers.get('remoteVideoStateChanged')!({ uid, state: 2 })
    }
    page.select(9)
    await vi.advanceTimersByTimeAsync(1)
    h.host.minimize()
    await page.dispose()
    h.close()
    speaker(10)
    vi.advanceTimersByTime(3200)
    expect(h.state.card.uid).toBe(9)
    h.handlers.get('userOffline')!({ uid: 9 })
    expect(h.state.card.uid).toBe(10)
    speaker(8)
    expect(h.state.card.uid).toBe(10)
    vi.advanceTimersByTime(3000)
    expect(h.state.card.uid).toBe(8)
    await h.host.dispose()
    speaker(10)
    expect(off).toHaveBeenCalledTimes(1)
    expect(h.state.card).toBeNull()
  })

  it.each([undefined, null])('accepts a submitted iOS binding (%s) without retrying over live video', async result => {
    const h = await connected(true)
    h.handlers.get('remoteVideoStateChanged')!({ uid: 8, state: 2 })
    h.canvas.bindVideo.mockReturnValue(result as any)
    await h.minimize()
    vi.advanceTimersByTime(500)
    expect(h.canvas.bindVideo).toHaveBeenCalledTimes(1)
    expect(h.state.failed).toBe(false)
    h.card.bindError({ detail: { operation: 'bindVideo', uid: 9, code: -2 } })
    expect(h.state.failed).toBe(false)
    h.card.bindError({ detail: { operation: 'bindVideo', uid: 8, code: -2 } })
    expect(h.state.failed).toBe(true)
    await h.host.dispose()
  })

  it('honors a delayed iOS unbind error before reporting release', async () => {
    const h = await connected(true)
    h.handlers.get('remoteVideoStateChanged')!({ uid: 8, state: 2 })
    await h.minimize()
    h.canvas.unbindVideo.mockImplementationOnce(() => {
      setTimeout(() => h.card.bindError({ detail: { operation: 'unbindVideo', code: -1 } }), 10)
      return null as any
    })
    h.card.click('restore')
    vi.advanceTimersByTime(60)
    expect(h.host.getWindowMode()).toBe('minimized')
    vi.advanceTimersByTime(80)
    expect(h.host.getWindowMode()).toBe('fullscreen')
    expect(h.canvas.unbindVideo).toHaveBeenCalledTimes(2)
    await h.host.dispose()
  })
})
