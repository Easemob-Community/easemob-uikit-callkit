import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { attachCallWindow, type CallWindowOptions } from './callWindow'
import { sendMiniWindow, setMiniWindowListener } from '../../native.js'
import { overlayController, overlayState } from '../ui/overlay.js'
import { pageSession } from '../rtc/pageSession.js'
import { CALL_STAGE_VIEW, CALL_STAGE_ACTION } from '../ui/callStageHost'

const cases = [
  [false, 'audio'], [false, 'video'], [true, 'audio'], [true, 'video']
] as const
let nativeEvent: ((payload: string) => void) | null = null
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
  nativeEvent = null
  vi.mocked(sendMiniWindow).mockReset()
  vi.mocked(setMiniWindowListener).mockImplementation(fn => { nativeEvent = fn })
  device.navigateTo.mockImplementation(({ url }) => {
    device.$emit(CALL_STAGE_ACTION, { type: 'ready', pageId: url.split('ckPage=')[1] })
  })
  bus.clear()
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

type IconOptions = NonNullable<CallWindowOptions['miniWindow']>['icons']
function setup(groupMode = false, mediaType = 'audio', enabled = true,
  subscribeActiveSpeaker?: NonNullable<CallWindowOptions['miniWindow']>['subscribeActiveSpeaker'], mode?: 'page' | 'auto' | 'native', icons?: IconOptions) {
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
  const onAttempt = vi.fn()
  const host = attachCallWindow({ callUi, core, onAttempt, incomingCallMode: enabled ? 'banner' : 'fullscreen',
    miniWindow: { enabled, mode, icons, createSession, subscribeActiveSpeaker } })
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
  return { core, host, onAttempt, callUi, session, createSession, canvas, card, state, handlers, reportRtcEvent,
    push, incoming, close, sendFailure, snapshot: () => snapshot }
}

describe('App call windows', () => {
  it.each(['accept', 'refuse', 'hangup'])('forwards %s once to the host before sending', async action => {
    const h = setup()
    h.incoming()
    for (let i = 0; i < 2; i++) {
      if (action === 'hangup') device.$emit(CALL_STAGE_ACTION, { type: action, callId: 'first' })
      else h.card.click(action)
    }
    expect(h.onAttempt).toHaveBeenCalledExactlyOnceWith(action, 'first')
    expect(h.onAttempt).toHaveBeenCalledBefore(action === 'hangup' ? h.core.hangup : h.core.answerCall)
    await h.host.dispose()
  })

  it.each([0, 12, undefined])('removes only its own keyboard listener, registration result %s', id => {
    const offKeyboardHeightChange = vi.fn()
    const onKeyboardHeightChange = vi.fn((_listener: Function) => id)
    vi.stubGlobal('uni', { ...device, onKeyboardHeightChange, offKeyboardHeightChange })
    const overlay = overlayController(overlayState(), () => null, fn => fn())
    overlay.dispose()
    expect(offKeyboardHeightChange).toHaveBeenCalledExactlyOnceWith(id ?? onKeyboardHeightChange.mock.calls[0][0])
  })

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

describe('native window handoff', () => {
  async function connect(mode: 'auto' | 'native' | 'page' = 'auto', media = 'video', group = false, icons?: IconOptions) {
    const h = setup(group, media, true, undefined, mode, icons)
    const commands: any[] = []
    vi.mocked(sendMiniWindow).mockImplementation(raw => { commands.push(JSON.parse(raw)) })
    h.incoming()
    expect(commands).toHaveLength(0)
    h.card.click('accept')
    h.push({ ringing: false, shouldJoin: true, uid: 7 })
    await pageSession(h.snapshot().windowSession).join({})
    h.handlers.get('userJoined')!({ uid: 8 })
    h.handlers.get('remoteVideoStateChanged')!({ uid: 8, state: 2 })
    device.$emit('em-callkit:window', { type: 'minimize', callId: 'first', pageId: h.snapshot().pageId })
    const reply = (type: string, cmd = commands[commands.length - 1]) => {
      nativeEvent?.(JSON.stringify({ surface: cmd.surface, seq: cmd.seq, type }))
    }
    return { ...h, commands, reply }
  }

  it.each([
    ['audio', false, 'AQID'], ['audio', true, 'BAUG'], ['video', false, '/9j/'], ['video', true, '/9j/']
  ] as const)('selects a custom %s icon for group=%s only during prepare', async (media, group, expected) => {
    const h = await connect('native', media, group, {
      voice: 'data:image/png;base64,AQID', groupVoice: 'BAUG', video: '/9j/'
    })
    expect(h.commands[0].customIcon).toBe(expected)
    expect(h.commands[0].miniIcons['microphone-off']).toMatch(/^iVBOR/)
    h.reply('ready')
    h.close()
    expect(h.commands[1]).not.toHaveProperty('customIcon')
    await h.host.dispose()
  })

  it('reads packaged icons via the classic file reader', async () => {
    const resolveLocalFileSystemURL = vi.fn((_path, next) => next({ file: (fn: Function) => fn({}) }))
    vi.stubGlobal('plus', { io: { resolveLocalFileSystemURL, FileReader: class {
      onloadend!: Function
      readAsDataURL() { this.onloadend({ target: { result: 'data:image/png;base64,AQID' } }) }
    } } })
    const h = await connect('auto', 'audio', false, { voice: '@/static/phone.png' })
    expect(resolveLocalFileSystemURL.mock.calls[0][0]).toBe('_www/static/phone.png')
    expect(h.commands[0].customIcon).toBe('AQID')
    await h.host.dispose()
  })

  it.each(['success', 'fail', 'timeout', 'dispose'])('handles X static read %s', async outcome => {
    const readFile = vi.fn()
    vi.stubGlobal('uni', { ...device, getFileSystemManager: () => ({ readFile }) })
    const h = await connect('native', 'audio', false, { voice: '/static/phone.png' })
    const request = readFile.mock.calls[0][0]
    expect(request).toMatchObject({ filePath: '/static/phone.png', encoding: 'base64' })
    if (outcome === 'dispose') await h.host.dispose()
    if (outcome === 'timeout') await vi.advanceTimersByTimeAsync(700)
    if (outcome === 'fail') request.fail()
    request.success({ data: 'AQID' })
    const prepared = h.commands.filter(c => c.op === 'prepare')
    expect(prepared).toHaveLength(outcome === 'dispose' ? 0 : 1)
    if (outcome !== 'dispose') {
      expect(prepared[0].customIcon).toBe(outcome === 'success' ? 'AQID' : undefined)
      expect(prepared[0].miniIcons.voice).toMatch(/^iVBOR/)
      await h.host.dispose()
    }
  })

  it.each(['https://example.org/a.png', '/static/../private.png', 'data:image/png;base64,!'])('rejects %s', async voice => {
    const readFile = vi.fn()
    vi.stubGlobal('uni', { ...device, getFileSystemManager: () => ({ readFile }) })
    const h = await connect('native', 'audio', false, { voice })
    expect(readFile).not.toHaveBeenCalled()
    expect(h.commands[0]).not.toHaveProperty('customIcon')
    await h.host.dispose()
  })

  it.each([false, true])('prepares one voice badge and keeps it across mute changes, group=%s', async group => {
    const h = await connect('native', 'audio', group)
    expect(h.commands[0].miniIcons.voice).toMatch(/^iVBOR/)
    expect(h.commands[0].miniIcons).not.toHaveProperty('video')
    h.reply('ready')
    h.close()
    h.push({ audioMuted: true, audioCommandId: 1 })
    await vi.advanceTimersByTimeAsync(1)
    const update = h.commands[h.commands.length - 1]
    expect(update).toMatchObject({ op: 'update', video: false, muted: true, icon: '', status: group ? '2人' : '' })
    expect(update).not.toHaveProperty('miniIcons')
    await h.host.dispose()
  })

  it('uses the overlay icons once and toggles the microphone without rebinding video', async () => {
    const h = await connect()
    expect(h.commands[0].miniIcons).not.toHaveProperty('voice')
    expect(h.commands[0].miniIcons['microphone-off']).toMatch(/^iVBOR/)
    h.reply('ready')
    h.close()
    expect(h.commands[1].muted).toBe(false)
    for (const id of [1, 2]) {
      const muted = id === 1
      h.push({ audioMuted: muted, audioCommandId: id })
      await vi.advanceTimersByTimeAsync(1)
      const update = h.commands[h.commands.length - 1]
      expect(update).toMatchObject({ op: 'update', muted, status: '', uid: 8 })
      expect(update).not.toHaveProperty('miniIcons')
    }
    await h.host.dispose()
  })

  it('prepares before closing, binds only after closed, ignores page probes and waits for release', async () => {
    const h = await connect()
    expect(h.session).not.toHaveProperty('sendMiniWindow')
    expect(h.handlers.has('miniWindow')).toBe(false)
    expect(nativeEvent).toBeTypeOf('function')
    expect(h.commands[0]).toMatchObject({ op: 'prepare', uid: 0 })
    expect(h.commands[0]).not.toHaveProperty('token')
    expect(h.snapshot().collapse).toBe(false)
    expect(h.host.minimize()).toBe(false)
    h.reply('ready')
    expect(h.snapshot().collapse).toBe(true)
    h.close()
    expect(h.commands[1]).toMatchObject({ op: 'update', uid: 8 })
    for (let i = 0; i < 10; i++) {
      device.$emit('em-callkit:window', { type: 'probe' })
      h.push({ remoteName: 'Test' })
      await vi.advanceTimersByTimeAsync(100)
    }
    expect(h.commands).toHaveLength(2)
    expect(h.canvas.bindVideo).not.toHaveBeenCalled()
    h.reply('restore')
    h.host.restore()
    expect(h.commands).toHaveLength(3)
    expect(h.commands[2].op).toBe('release')
    h.reply('released', h.commands[0])
    expect(device.navigateTo).toHaveBeenCalledTimes(1)
    h.reply('released')
    expect(device.navigateTo).toHaveBeenCalledTimes(2)
    expect(h.commands[h.commands.length - 1].op).toBe('close')
    expect(nativeEvent).toBeNull()
    expect(h.session.join).toHaveBeenCalledTimes(1)
    await h.host.dispose()
    expect(h.session.dispose).toHaveBeenCalledTimes(1)
  })

  it('rolls back timeout, failed release and failed navigation without rejoining', async () => {
    const h = await connect()
    h.reply('ready')
    h.close()
    h.host.restore()
    const late = h.commands[h.commands.length - 1]
    await vi.advanceTimersByTimeAsync(850)
    h.reply('released', late)
    expect(h.commands[h.commands.length - 1]).toMatchObject({ op: 'update', uid: 8 })
    h.host.restore()
    h.reply('release-failed')
    expect(device.navigateTo).toHaveBeenCalledTimes(1)
    device.navigateTo.mockImplementationOnce(({ fail }) => fail(new Error('route')))
    h.host.restore()
    h.reply('released')
    expect(h.host.getWindowMode()).toBe('minimized')
    expect(h.commands[h.commands.length - 1]).toMatchObject({ op: 'update', uid: 8 })
    expect(h.session.join).toHaveBeenCalledTimes(1)
    await h.host.dispose()
  })

  it.each(['unsupported', 'permission', 'failed', 'timeout'])('falls back to the active page on %s', async reason => {
    const h = await connect()
    if (reason === 'timeout') await vi.advanceTimersByTimeAsync(2000)
    else h.reply(reason)
    expect(h.commands[h.commands.length - 1].op).toBe('close')
    h.close()
    expect(h.state.card.uid).toBe(8)
    expect(h.canvas.bindVideo).toHaveBeenCalledTimes(1)
    await h.host.dispose()
  })

  it('invalidates late callbacks and prepares a new surface on app resume', async () => {
    const h = await connect()
    h.reply('ready')
    h.close()
    const stale = h.commands[1]
    device.$emit('hide', {})
    expect(h.commands[h.commands.length - 1].op).toBe('close')
    device.$emit('show', {})
    expect(h.commands[h.commands.length - 1].surface).not.toBe(stale.surface)
    h.reply('ready')
    h.reply('failed', stale)
    expect(h.commands[h.commands.length - 1].op).toBe('update')
    h.reply('failed')
    expect(h.state.card.uid).toBe(8)
    await h.host.dispose()
  })

  it('never revives a call ended while in permission settings', async () => {
    const h = await connect('native')
    const modal = vi.fn(({ success }) => success({ confirm: true }))
    Object.assign(device, { showModal: modal })
    try {
      h.reply('permission')
      expect(modal).toHaveBeenCalledTimes(1)
      expect(h.commands[h.commands.length - 1].op).toBe('settings')
      device.$emit('hide', {})
      h.push({ visible: false })
      device.$emit('show', {})
      expect(h.host.getWindowMode()).toBe('hidden')
      expect(h.commands[h.commands.length - 1].op).toBe('close')
    } finally {
      delete (device as any).showModal
      await h.host.dispose()
    }
  })

  it('keeps page mode opt-out even with a native port', async () => {
    const h = await connect('page')
    h.close()
    expect(h.commands).toHaveLength(0)
    expect(h.state.card.uid).toBe(8)
    await h.host.dispose()
  })

  it('rechecks permission after settings without issuing a second prompt', async () => {
    const h = await connect('native')
    const modal = vi.fn(({ success }) => success({ confirm: true }))
    Object.assign(device, { showModal: modal })
    try {
      h.reply('permission')
      device.$emit('em-callkit:app-hide', {})
      device.$emit('em-callkit:app-show', {})
      expect(h.commands.map(c => c.op)).toEqual(['prepare', 'settings', 'close', 'prepare'])
      h.reply('permission')
      h.close()
      expect(h.state.card.uid).toBe(8)
      expect(modal).toHaveBeenCalledTimes(1)
    } finally {
      delete (device as any).showModal
      await h.host.dispose()
    }
  })

  it('does not interpret an absent remote stream as a local preview', async () => {
    const h = await connect()
    h.reply('ready')
    h.close()
    h.handlers.get('remoteVideoStateChanged')!({ uid: 8, state: 0 })
    expect(h.commands[h.commands.length - 1]).toMatchObject({ op: 'update', uid: 0 })
    h.handlers.get('remoteVideoStateChanged')!({ uid: 8, state: 2 })
    expect(h.commands[h.commands.length - 1]).toMatchObject({ op: 'update', uid: 8 })
    h.push({ visible: false })
    expect(h.commands[h.commands.length - 1].op).toBe('close')
    await h.host.dispose()
  })

  it('removes the prepared card if the call page cannot close', async () => {
    const h = await connect()
    h.reply('ready')
    device.$emit('em-callkit:window', { type: 'cancel-collapse', callId: 'first', pageId: h.snapshot().pageId })
    expect(h.snapshot().collapse).toBe(false)
    expect(h.commands.map(c => c.op)).toEqual(['prepare', 'close'])
    expect(h.host.getWindowMode()).toBe('fullscreen')
    await h.host.dispose()
  })

  it('recreates a detached scene once before falling back', async () => {
    const h = await connect()
    h.reply('ready')
    h.close()
    h.reply('detached')
    h.reply('ready')
    h.reply('detached')
    expect(h.commands.filter(c => c.op === 'prepare')).toHaveLength(2)
    expect(h.state.card.uid).toBe(8)
    await h.host.dispose()
  })

  it('completes collapse when the page left the stack without closed', async () => {
    const h = await connect()
    vi.stubGlobal('getCurrentPages', () => [{ route: 'pages/index/index' }])
    try {
      h.reply('ready')
      await vi.advanceTimersByTimeAsync(3600)
      expect(h.host.getWindowMode()).toBe('minimized')
      expect(h.commands[1]).toMatchObject({ op: 'update', uid: 8 })
    } finally {
      await h.host.dispose()
    }
  })

  it.each(['suspended', 'failed'])('recovers when %s precedes JS hide', async reason => {
    const h = await connect()
    h.reply('ready')
    h.close()
    h.reply(reason)
    device.$emit('hide', {})
    device.$emit('show', {})
    expect(h.commands.map(c => c.op)).toEqual(['prepare', 'update', 'close', 'prepare'])
    await h.host.dispose()
  })

  it('restore interrupted by background with no page ready', async () => {
    const h = await connect()
    h.reply('ready')
    h.close()
    device.navigateTo.mockImplementationOnce(() => {})
    h.host.restore()
    h.reply('released')
    device.$emit('hide', {})
    await vi.advanceTimersByTimeAsync(7000)
    expect(h.host.getWindowMode()).toBe('fullscreen')
    device.$emit('show', {})
    await vi.advanceTimersByTimeAsync(5100)
    expect(h.commands[h.commands.length - 1].op).toBe('prepare')
    expect(h.host.getWindowMode()).toBe('minimized')
    await h.host.dispose()
  })

  it('full screen never confirms collapse', async () => {
    const h = await connect()
    h.reply('ready')
    await vi.advanceTimersByTimeAsync(10000)
    expect(h.snapshot().collapse).toBe(false)
    await h.host.dispose()
  })

  it('old restore from before rollback should not re-open', async () => {
    const h = await connect()
    h.reply('ready')
    h.close()
    const shown = h.commands[1]
    h.reply('restore', shown)
    h.reply('release-failed')
    h.reply('restore', shown)
    expect(h.commands.filter(c => c.op === 'release')).toHaveLength(1)
    await h.host.dispose()
  })

})

describe('group RTC attendance', () => {
  for (const media of ['audio', 'video']) {
    it.each(['outgoing', 'incoming'])(media + ' %s updates attendance without leaving fullscreen', async direction => {
      const h = setup(true, media, true, undefined, 'native')
      h.push({ visible: true, callDirection: direction, ringing: false, shouldJoin: true,
        uid: 7, appId: 'app', channelName: 'room', canInvite: true })
      const { pageId, windowSession } = h.snapshot()
      const page = pageSession(windowSession)
      await page.join({})
      const check = (count: number) => {
        expect(h.snapshot()).toMatchObject({ pageId, windowSession: { count } })
        expect(h.host.getWindowMode()).toBe('fullscreen')
      }
      check(1)
      h.handlers.get('userJoined')!({ uid: 8 })
      check(2)
      h.push({ groupParticipants: [{ userId: 'peer', state: 'joinedRtc' }] })
      h.handlers.get('userOffline')!({ uid: 8 })
      check(1)
      await page.dispose()
      await h.host.dispose()
    })

    it.each(['page', 'native'] as const)(media + ' counts only joined users across %s transitions', async mode => {
      const h = setup(true, media, true, undefined, mode)
      const sent: any[] = []
      vi.mocked(sendMiniWindow).mockImplementation(raw => { sent.push(JSON.parse(raw)) })
      function reply(type: string) {
        const { seq, surface } = sent[sent.length - 1]
        nativeEvent?.(JSON.stringify({ type, seq, surface }))
      }
      h.incoming()
      h.card.click('accept')
      h.push({ ringing: false, shouldJoin: true, uid: 7, groupParticipants: [
        { state: 'invited', userId: 'waiting' }, { state: 'accepted', userId: 'connecting' }
      ] })
      const count = () => h.snapshot().windowSession.count
      const event = (type: string, uid: number) => h.handlers.get(type)!({ uid, state: 0 })
      expect(count()).toBe(0)
      const page = pageSession(h.snapshot().windowSession)
      await page.join({})
      expect(count()).toBe(1)
      for (const uid of [0, 7, 8, 8, 9]) event('userJoined', uid)
      expect(count()).toBe(3)
      event('remoteAudioStateChanged', 8)
      event('remoteVideoStateChanged', 9)
      expect(count()).toBe(3)
      expect(h.host.minimize()).toBe(true)
      if (mode === 'native') reply('ready')
      await page.dispose()
      h.close()
      const badge = () => mode === 'native' ? sent[sent.length - 1].status : h.state.card.labels.count
      expect(badge()).toBe('3人')
      event('userOffline', 8)
      event('userOffline', 8)
      expect(badge()).toBe('2人')
      event('userJoined', 10)
      expect(badge()).toBe('3人')
      h.host.restore()
      if (mode === 'native') reply('released')
      const restored = pageSession(h.snapshot().windowSession)
      const ids: number[] = []
      restored.on('userJoined', (e: any) => ids.push(e.uid))
      await restored.join({})
      expect(ids).toEqual([9, 10])
      expect(count()).toBe(3)
      event('userOffline', 9)
      expect(count()).toBe(2)
      h.handlers.get('leaveChannel')!({})
      event('userJoined', 11)
      expect(count()).toBe(0)
      await restored.join({})
      expect(count()).toBe(1)
      expect(ids).toEqual([9, 10])
      await restored.dispose()
      await h.host.dispose()
    })
  }
})
