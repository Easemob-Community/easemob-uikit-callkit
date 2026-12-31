import { formatMessage, incomingMessage, zhCN, rtcErrorKey } from './messages'
import { resolveMessages, systemLanguage } from './language'
import { createGroupMeasurements, groupGridLayout, stageStyle, CARD_GAP, STAGE_PADDING } from './groupGridLayout'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CallKitCore, CallKitEvent } from '@easemob-community/callkit-core-v5'
import { createCallUiBridge } from './callUiBridge'
import { attachCallStageHost, CALL_STAGE_ACTION } from './callStageHost'

// Load Node-only test APIs without adding Node types to the App runtime package.
const { readFileSync, readdirSync } = await vi.importActual<{
  readFileSync(path: URL, encoding: 'utf8'): string
  readdirSync(path: URL, options: { withFileTypes: true }): Array<{ name: string; isDirectory(): boolean }>
}>('node:fs')
const { parse: parseSfc, compileTemplate } = await vi.importActual<{
  parse(source: string, options?: { filename?: string }): { descriptor: { template: { content: string } | null }; errors: unknown[] }
  compileTemplate(options: { id: string; filename: string; source: string }): { errors: Array<Error | { message: string }> }
}>('vue/compiler-sfc')
const { runInNewContext } = await vi.importActual<{
  runInNewContext(code: string, globals: Record<string, unknown>, options: { filename: string }): any
}>('node:vm')

// Execute the checked-in scripts with native imports stubbed, not source-pattern assertions.
function loadOptions(relative: string, globals: Record<string, unknown> = {}): any {
  const path = new URL(relative, import.meta.url)
  const file = readFileSync(path, 'utf8')
  const script = file.includes('<script>') ? file.split('<script>')[1].split('</script>')[0] : file
  const executable = script
    .replace(/^\s*import\s+[\s\S]*?\s+from\s+['"][^'"]+['"];?/gm, '')
    .replace(/export const /g, 'const ')
    .replace('export default', 'return')
  return runInNewContext(`(function () { ${executable}\n})()`, {
    formatMessage, incomingMessage, zhCN, rtcErrorKey, resolveMessages, systemLanguage,
    AgoraCallOneToOne: {}, AgoraCallGroup: {}, AgoraCallIcon: {}, EmCallStage: {}, EmCallVideoView: {},
    rtc: {
      requestPermissions: async () => true,
      initialize: async () => {},
      enableLocalVideo: async () => {},
      startPreview: async () => {},
      stopPreview: async () => {},
      destroy: async () => {},
      isEngineOwner: () => true
    },
    console, setTimeout, clearTimeout, setInterval, clearInterval, ...globals
  }, { filename: path.pathname })
}

function instance(options: any, props: Record<string, unknown> = {}): any {
  const layers = [...(options.mixins || []), options]
  const vm: any = { $refs: {}, $emit: vi.fn(), $nextTick: (fn: () => unknown) => Promise.resolve().then(fn) }
  for (const layer of layers) {
    for (const [key, prop] of Object.entries<any>(layer.props || {})) {
      vm[key] = typeof prop.default === 'function' ? prop.default() : prop.default
    }
  }
  Object.assign(vm, props)
  for (const layer of layers) Object.assign(vm, layer.data?.call(vm))
  for (const layer of layers) {
    for (const [key, method] of Object.entries<any>(layer.methods || {})) vm[key] = method.bind(vm)
    for (const [key, getter] of Object.entries<any>(layer.computed || {})) {
      Object.defineProperty(vm, key, { configurable: true, get: () => getter.call(vm) })
    }
  }
  for (const layer of layers) layer.created?.call(vm)
  return vm
}

function deferred() {
  let resolve!: () => void
  let reject!: (error: unknown) => void
  const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

async function flush() {
  for (let i = 0; i < 16; i++) await Promise.resolve()
}

const stage = loadOptions('../../components/em-call-stage/em-call-stage.nvue')
const page = loadOptions('../../../../pages/call/call.nvue')
const video = loadOptions('../../components/em-call-video-view/em-call-video-view.nvue')
const defaultView = () => ({ visible: true, shouldJoin: true, appId: 'app', channelName: 'channel', uid: 1,
  mediaType: 'video', groupMode: false, audioMuted: false, videoMuted: false, audioCommandId: 0, videoCommandId: 0 })

function stageHarness() {
  const vm = instance(stage, { view: defaultView() })
  const target = { join: vi.fn(async () => {}), setAudioMuted: vi.fn(async (_muted: boolean) => {}), setVideoMuted: vi.fn(async (_muted: boolean) => {}) }
  vm.$refs.call = target
  vm.joinedUid = 1
  const command = (kind: 'audio' | 'video', id: number, muted: boolean) => {
    vm.view = { ...vm.view, [kind + 'CommandId']: id, [kind + 'Muted']: muted }
    stage.watch['view.' + kind + 'CommandId'].call(vm)
  }
  return { vm, target, command }
}

function mediaCore() {
  const state = { audioEnabled: true, videoEnabled: true }
  const raw = { onEvent: () => () => {}, getSingleCallState: () => ({ ...state }),
    toggleAudio: vi.fn(() => { state.audioEnabled = !state.audioEnabled }),
    toggleVideo: vi.fn(() => { state.videoEnabled = !state.videoEnabled }),
    reportRtcEvent: vi.fn(), getCurrentCallId: () => 'call', canAccept: () => false,
    hangup: vi.fn(async () => {}), answerCall: vi.fn(async () => {}) }
  return { state, raw, core: raw as unknown as CallKitCore }
}

afterEach(() => vi.unstubAllGlobals())

describe('one-to-one outgoing waiting preview', () => {
  const waitingView = { ...defaultView(), callDirection: 'outgoing', ringing: true, shouldJoin: false, uid: 0 }

  it('shows the remote placeholder only for the active local preview and hides it at RTC handoff', () => {
    const vm = instance(stage, { view: waitingView })
    expect(vm.showRingingCover).toBe(true)
    expect(vm.showWaitingRemotePreview).toBe(false)
    vm.previewActive = true
    expect(vm.showWaitingRemotePreview).toBe(true)

    vm.view = { ...waitingView, shouldJoin: true, uid: 1, ringing: false }
    expect(vm.showRingingCover).toBe(false)
    expect(vm.showWaitingRemotePreview).toBe(false)
  })

  it.each([
    { groupMode: true }, { mediaType: 'audio' }, { callDirection: 'incoming' },
    { visible: false }, { ringing: false }, { shouldJoin: true }, { uid: 1 }, { appId: '' }
  ])('does not show a stale waiting preview for %j', (override) => {
    const vm = instance(stage, { view: { ...waitingView, ...override } })
    vm.previewActive = true
    expect(vm.showWaitingRemotePreview).toBe(false)
  })
})

describe('executable nvue media queues', () => {
  it('runs audio/video concurrently and tags receipts even when native events lack IDs', async () => {
    const { vm, target, command } = stageHarness()
    const a = deferred()
    const v = deferred()
    target.setAudioMuted.mockImplementation(async (muted) => { await a.promise; vm.handleAudioChanged({ muted }) })
    target.setVideoMuted.mockImplementation(async (muted) => { await v.promise; vm.handleVideoChanged({ muted }) })
    command('audio', 1, true)
    command('video', 1, true)
    expect(target.setAudioMuted).toHaveBeenCalledWith(true)
    expect(target.setVideoMuted).toHaveBeenCalledWith(true)
    v.resolve()
    await flush()
    expect(vm.$emit.mock.calls).toEqual([['video-changed', { muted: true, commandId: 1 }]])
    expect(vm.audioQueue.running).toBe(true)
    a.resolve()
    await flush()
    expect(vm.$emit.mock.calls).toEqual([
      ['video-changed', { muted: true, commandId: 1 }], ['audio-changed', { muted: true, commandId: 1 }]
    ])
    vm.handleAudioChanged({ muted: false })
    expect(vm.$emit).toHaveBeenLastCalledWith('audio-changed', { muted: false })
  })

  it.each(['audio', 'video'] as const)('serializes %s, skips intermediate requests and consumes each ID once', async (kind) => {
    const { vm, target, command } = stageHarness()
    const pending = deferred()
    const method = kind === 'audio' ? target.setAudioMuted : target.setVideoMuted
    method.mockImplementationOnce(() => pending.promise)
    command(kind, 1, true)
    command(kind, 2, true)
    command(kind, 3, false)
    expect(method).toHaveBeenCalledTimes(1)
    pending.resolve()
    await flush()
    expect(method.mock.calls).toEqual([[true], [false]])
    expect(vm.$emit.mock.calls).toEqual([
      [kind + '-changed', { muted: true, commandId: 1 }], [kind + '-changed', { muted: false, commandId: 3 }]
    ])
    vm.applyMediaCommands()
    command(kind, 2, true)
    expect(method).toHaveBeenCalledTimes(2)
  })

  it.each(['audio', 'video'] as const)('reports %s failure with the executing ID, not the newest snapshot ID', async (kind) => {
    const { vm, target, command } = stageHarness()
    const pending = deferred()
    const method = kind === 'audio' ? target.setAudioMuted : target.setVideoMuted
    method.mockImplementationOnce(() => pending.promise)
    command(kind, 1, true)
    command(kind, 2, false)
    pending.reject(new Error('old failure'))
    await flush()
    expect(vm.$emit.mock.calls).toEqual([
      ['media-command-failed', { kind, commandId: 1, error: 'old failure' }],
      [kind + '-changed', { muted: false, commandId: 2 }]
    ])
    expect(vm.$emit.mock.calls.some((call: any[]) => call[0] === 'rtc-report')).toBe(false)
  })

  it('executes stage → page → host → bridge success/failure protocol without a feedback loop', async () => {
    const { core, state, raw } = mediaCore()
    const bridge = createCallUiBridge({ core })
    bridge.handleEvent({ type: 'shouldJoinRtc', payload: { callId: 'call', appId: 'app', channel: 'channel', uid: 1, callType: 1, role: 'caller' } } as CallKitEvent)
    const vm = instance(stage, { view: bridge.getView() })
    vm.joinedUid = 1
    const handlers = new Set<(action: any) => void>()
    vi.stubGlobal('uni', { $on: (_event: string, fn: any) => handlers.add(fn), $off: (_event: string, fn: any) => handlers.delete(fn),
      $emit: (event: string, action: any) => { if (event === CALL_STAGE_ACTION) handlers.forEach(fn => fn(action)) } })
    const pageVm = instance(page)
    // The page tags every action with the call it owns.
    pageVm.pageCallId = 'call'
    pageVm.view = { ...pageVm.view, visible: true, callId: 'call' }
    // Page scripts have their own global uni binding, as they do in the native context.
    const routedPage = loadOptions('../../../../pages/call/call.nvue', { uni: (globalThis as any).uni })
    Object.assign(pageVm, Object.fromEntries(Object.entries<any>(routedPage.methods).map(([key, fn]) => [key, fn.bind(pageVm)])))
    vm.$emit.mockImplementation((event: string, payload: any) => {
      if (event === 'audio-changed') pageVm.onAudioChanged(payload)
      if (event === 'video-changed') pageVm.onVideoChanged(payload)
      if (event === 'media-command-failed') pageVm.onMediaCommandFailed(payload)
    })
    const off = attachCallStageHost({ callUi: bridge, core })
    const unsubscribe = bridge.onChange((view) => { vm.view = view; vm.applyMediaCommands() })
    const old = deferred()
    const latest = deferred()
    const setAudioMuted = vi.fn(async (muted: boolean) => vm.handleAudioChanged({ muted }))
      .mockImplementationOnce(() => old.promise).mockImplementationOnce(() => latest.promise)
    const setVideoMuted = vi.fn(async (muted: boolean) => vm.handleVideoChanged({ muted }))
    vm.$refs.call = { setAudioMuted, setVideoMuted }
    await bridge.setAudioMuted(true)
    await bridge.setVideoMuted(true)
    await bridge.setAudioMuted(false)
    old.reject(new Error('obsolete'))
    await flush()
    expect(state).toEqual({ audioEnabled: true, videoEnabled: false })
    latest.reject(new Error('latest failure'))
    await flush()
    expect(state).toEqual({ audioEnabled: false, videoEnabled: false })
    expect(bridge.getView()).toMatchObject({ audioMuted: true, initialAudioMuted: true })
    expect(raw.toggleAudio).toHaveBeenCalledTimes(3)
    expect(setAudioMuted).toHaveBeenCalledTimes(2)
    expect(setVideoMuted).toHaveBeenCalledTimes(1)
    off()
    unsubscribe()
  })

  it('waits for join and applies only the current prejoin snapshot', async () => {
    const { vm, target, command } = stageHarness()
    vm.joinedUid = 0
    command('audio', 1, true)
    command('audio', 2, false)
    command('video', 1, true)
    expect(target.setAudioMuted).not.toHaveBeenCalled()
    vm.handleJoined({ uid: 1 })
    await flush()
    expect(target.setAudioMuted.mock.calls).toEqual([[false]])
    expect(target.setVideoMuted.mock.calls).toEqual([[true]])
  })

  it.each(['hidden', 'group', 'channel', 'newCall', 'notReady', 'left', 'ref', 'vue2', 'vue3'] as const)('invalidates old native work on %s and leaves rebuilt queues independent', async (action) => {
    const { vm, target, command } = stageHarness()
    const old = deferred()
    target.setAudioMuted.mockImplementationOnce(() => old.promise)
    command('audio', 1, true)
    command('audio', 2, false)
    if (action === 'hidden') { vm.view.visible = false; stage.watch['view.visible'].call(vm, false) }
    if (action === 'group') stage.watch['view.groupMode'].call(vm)
    if (action === 'channel') stage.watch['view.channelName'].call(vm)
    if (action === 'newCall') {
      const oldKey = vm.componentKey
      vm.view.callId = 'next-call'
      expect(vm.componentKey).not.toBe(oldKey)
      stage.watch['view.callId'].call(vm)
    }
    if (action === 'notReady') stage.watch.mediaReady.call(vm, false)
    if (action === 'left') vm.handleLeft()
    if (action === 'vue2') stage.beforeDestroy.call(vm)
    if (action === 'vue3') stage.beforeUnmount.call(vm)
    const rebuilt = { join: vi.fn(async () => {}), setAudioMuted: vi.fn(async () => {}) }
    vm.$refs.call = rebuilt
    if (action === 'ref') stage.updated.call(vm)
    vm.$emit.mockClear()
    vm.view.visible = true
    const current = deferred()
    rebuilt.setAudioMuted.mockImplementationOnce(() => current.promise)
    vm.joinedUid = 1
    command('audio', 3, true)
    old.reject(new Error('retired task'))
    await flush()
    expect(vm.$emit).not.toHaveBeenCalled()
    expect(target.setAudioMuted).toHaveBeenCalledTimes(1)
    if (action !== 'vue2' && action !== 'vue3') {
      expect(vm.audioQueue.running).toBe(true)
      command('audio', 4, false)
      expect(rebuilt.setAudioMuted).toHaveBeenCalledTimes(1)
      current.resolve()
      await flush()
      expect(rebuilt.setAudioMuted).toHaveBeenCalledTimes(2)
    } else {
      expect(rebuilt.setAudioMuted).not.toHaveBeenCalled()
      stage.beforeDestroy.call(vm)
      stage.beforeUnmount.call(vm)
    }
  })

  it('accept reset permits another attempt without remounting', () => {
    const { vm } = stageHarness()
    vm.accept()
    vm.accept()
    stage.watch['view.acceptResetId'].call(vm, 1)
    vm.accept()
    expect(vm.$emit.mock.calls.filter(([type]: string[]) => type === 'accept')).toHaveLength(2)
  })

  it.each(['permission', 'auth', 'network', 'cancelled'])('join rejection: %s', async category => {
    const { vm, target } = stageHarness()
    vm.view.callId = 'current'
    const error = { category }
    target.join.mockRejectedValueOnce(error)
    vm.joinCall()
    await flush()
    if (category === 'cancelled') expect(vm.$emit).not.toHaveBeenCalled()
    else expect(vm.$emit).toHaveBeenCalledWith('join-failed', { callId: 'current', category, error })
    expect(vm.joined).toBe(false)
  })

  it('invalidates a scheduled join and a rejected old join on teardown/rebuild', async () => {
    const { vm, target } = stageHarness()
    const tick = vi.fn()
    vm.$nextTick = tick
    vm.joinCall()
    stage.beforeUnmount.call(vm)
    tick.mock.calls[0][0]()
    expect(target.join).not.toHaveBeenCalled()
    const second = stageHarness()
    const pending = deferred()
    second.target.join.mockImplementationOnce(() => pending.promise)
    second.vm.joinCall()
    await flush()
    second.vm.resetCallComponent()
    second.vm.joined = true
    pending.reject(new Error('old join'))
    await flush()
    expect(second.vm.joined).toBe(true)
    expect(second.vm.$emit).not.toHaveBeenCalled()
  })
})

function previewHarness(componentPath: string, uni: Record<string, unknown>, weex?: unknown) {
  const session = { engineReady: true, state: 'idle', onStateChange: vi.fn(), on: vi.fn(),
    stopPreview: vi.fn(async () => {}), startPreview: vi.fn(async () => {}), dispose: vi.fn(async () => {}),
    join: vi.fn(async (_options: any) => {}), muteLocalAudio: vi.fn(async (_muted: boolean) => {}),
    enableLocalVideo: vi.fn(async (_enabled: boolean) => {}), setSpeakerphoneEnabled: vi.fn(async (_enabled: boolean) => {}) }
  const mixin = loadOptions('../../../../uni_modules/em-callkit-app/mixins/call-ui.js', {
    uni, RtcCallSession: class { constructor() { return session } },
    CALL_STATE: { IDLE: 'idle', READY: 'ready', JOINED: 'joined' }, RTC_EVENT: {}, RTC_CONNECTION_STATE: {},
    RTC_ERROR_CATEGORY: { CANCELLED: 'cancelled' }, rtcLogger: { warn: vi.fn(), error: vi.fn() }
  })
  const component = loadOptions(componentPath, {
    uni, weex, callComponent: mixin, createGroupMeasurements, groupGridLayout, stageStyle, CARD_GAP, STAGE_PADDING
  })
  const vm = instance(component, { autoJoin: false, mediaType: 'video', appId: 'app', channelName: 'channel' })
  vm.onPreviewResumed = vi.fn()
  vm.beforeCallDispose = vi.fn()
  mixin.mounted.call(vm)
  return { vm, session, mixin, component }
}

const previewComponents = [
  '../../../../uni_modules/em-callkit-app/components/agora-call-one-to-one/agora-call-one-to-one.nvue',
  '../../../../uni_modules/em-callkit-app/components/agora-call-group/agora-call-group.nvue'
]

it.each(['audio', 'video'])('群通话 %s 全屏人数随宿主进退房更新，恢复时不随成员逐个回放跳变', async mediaType => {
  const { computed, ref } = await import('vue')
  const { vm } = previewHarness(previewComponents[1], {})
  vm.mediaType = mediaType
  vm.localUid = 7
  const snapshot = ref<{ count: number } | undefined>({ count: 1 })
  vm.windowInfo = () => snapshot.value
  const path = new URL('../../components/agora-call-group/agora-call-group.uvue', import.meta.url)
  const source = readFileSync(path, 'utf8')
  const script = source.slice(source.indexOf('const windowInfo ='), source.indexOf('const showStatus ='))
  const ts = await import('typescript')
  const js = ts.transpileModule(script, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText
  const remoteUids = ref<number[]>([])
  const count = runInNewContext(js + '\nmemberCount', {
    computed, inject: () => vm.windowInfo, remoteUids, localUid: ref(vm.localUid)
  }, { filename: path.pathname })
  const check = (expected: number) => {
    expect(vm.memberCount).toBe(expected)
    expect(count.value).toBe(expected)
  }
  // 首次全屏期间只更新宿主快照，模拟页面 RTC 事件滞后。
  check(1)
  snapshot.value = { count: 2 }
  check(2)
  snapshot.value = { count: 1 }
  check(1)
  snapshot.value = { count: 3 }
  check(3)
  for (const uid of [8, 9]) {
    vm.remoteUids.push(uid)
    remoteUids.value.push(uid)
    check(3)
  }
  snapshot.value = { count: 2 }
  check(2)
  snapshot.value = { count: 0 }
  check(0)
  snapshot.value = undefined
  check(3)
})

describe('shared component App preview lifecycle', () => {
  it.each(previewComponents)('pairs hide/show once through the shared mixin in %s', async (path) => {
    const uni = { onAppHide: vi.fn(), onAppShow: vi.fn(), offAppHide: vi.fn(), offAppShow: vi.fn() }
    const { vm, session, mixin, component } = previewHarness(path, uni)
    expect(component.mixins[0]).toBe(mixin)
    vm.registerAppPreviewEvents()
    expect(uni.onAppHide).toHaveBeenCalledTimes(1)
    expect(uni.onAppShow).toHaveBeenCalledTimes(1)
    const hide = uni.onAppHide.mock.calls[0][0]
    const show = uni.onAppShow.mock.calls[0][0]
    const pending = deferred()
    session.stopPreview.mockImplementationOnce(() => pending.promise)
    hide(); hide(); show(); show()
    await flush()
    expect(session.stopPreview).toHaveBeenCalledTimes(1)
    expect(session.startPreview).not.toHaveBeenCalled()
    pending.resolve()
    await vm.previewAppQueue
    expect(session.startPreview).toHaveBeenCalledTimes(1)
    expect(vm.onPreviewResumed).toHaveBeenCalledTimes(1)
    expect(vm.previewSuspended).toBe(false)
    mixin.beforeDestroy.call(vm)
    mixin.beforeUnmount.call(vm)
    await flush()
    expect(uni.offAppHide).toHaveBeenCalledTimes(1)
    expect(uni.offAppShow).toHaveBeenCalledTimes(1)
    expect(uni.offAppHide).toHaveBeenCalledWith(hide)
    expect(uni.offAppShow).toHaveBeenCalledWith(show)
    expect(session.dispose).toHaveBeenCalledTimes(1)
    hide(); show(); vm.registerAppPreviewEvents()
    await flush()
    expect(session.startPreview).toHaveBeenCalledTimes(1)
    expect(uni.onAppHide).toHaveBeenCalledTimes(1)
  })

  it('handles partial APIs, invalidates old handlers on unregister and re-registers once', async () => {
    const uni: any = { onAppHide: vi.fn(), offAppHide: vi.fn(), offAppShow: vi.fn() }
    const { vm, session } = previewHarness(previewComponents[1], uni)
    const oldHide = uni.onAppHide.mock.calls[0][0]
    uni.onAppShow = vi.fn()
    vm.registerAppPreviewEvents()
    expect(uni.onAppHide).toHaveBeenCalledTimes(1)
    expect(uni.onAppShow).toHaveBeenCalledTimes(1)
    vm.unregisterAppPreviewEvents()
    vm.unregisterAppPreviewEvents()
    vm.registerAppPreviewEvents()
    oldHide()
    await flush()
    expect(session.stopPreview).not.toHaveBeenCalled()
    expect(uni.onAppHide).toHaveBeenCalledTimes(2)
    expect(uni.onAppShow).toHaveBeenCalledTimes(2)
    await vm.dispose()
    expect(uni.offAppHide).toHaveBeenCalledTimes(2)
  })

  it.each(['audio', 'muted', 'notReady'] as const)('does not start or stop preview for %s', async (mode) => {
    const uni = { onAppHide: vi.fn(), onAppShow: vi.fn() }
    const { vm, session } = previewHarness(previewComponents[1], uni)
    if (mode === 'audio') vm.mediaType = 'audio'
    if (mode === 'muted') vm.videoMuted = true
    if (mode === 'notReady') session.engineReady = false
    uni.onAppHide.mock.calls[0][0]()
    uni.onAppShow.mock.calls[0][0]()
    await vm.previewAppQueue
    expect(session.stopPreview).not.toHaveBeenCalled()
    expect(session.startPreview).not.toHaveBeenCalled()
  })

  it('allows show to retry a failed resume and never rebinds after dispose', async () => {
    const uni = { onAppHide: vi.fn(), onAppShow: vi.fn(), offAppHide: vi.fn(), offAppShow: vi.fn() }
    const { vm, session } = previewHarness(previewComponents[0], uni)
    const hide = uni.onAppHide.mock.calls[0][0]
    const show = uni.onAppShow.mock.calls[0][0]
    hide()
    await vm.previewAppQueue
    session.startPreview.mockRejectedValueOnce(new Error('resume failed'))
    show()
    await vm.previewAppQueue
    expect(vm.previewSuspended).toBe(true)
    expect(vm.$emit).toHaveBeenCalledWith('error', expect.anything())
    const pending = deferred()
    session.startPreview.mockImplementationOnce(() => pending.promise)
    show()
    await flush()
    await vm.dispose()
    pending.resolve()
    await flush()
    expect(vm.previewSuspended).toBe(false)
    expect(vm.onPreviewResumed).not.toHaveBeenCalled()
  })

  it('copies prejoin props into UI and the actual session.join arguments', async () => {
    const { vm, session, mixin } = previewHarness(previewComponents[1], {})
    vm.initialAudioMuted = true
    vm.initialVideoMuted = true
    mixin.watch.initialAudioMuted.call(vm, true)
    mixin.watch.initialVideoMuted.call(vm, true)
    expect(vm.audioMuted).toBe(true)
    expect(vm.videoMuted).toBe(true)
    await vm.join()
    expect(session.join).toHaveBeenCalledWith(expect.objectContaining({ initialAudioMuted: true, initialVideoMuted: true }))
    expect(session.setSpeakerphoneEnabled).not.toHaveBeenCalled()

    // 音频通话默认 speakerphoneEnabled=true，并在 session.join 后显式将原生路由切换为扬声器
    const audioHarness = previewHarness(previewComponents[0], {})
    audioHarness.vm.mediaType = 'audio'
    expect(audioHarness.vm.speakerphoneEnabled).toBe(true)
    await audioHarness.vm.join()
    expect(audioHarness.session.setSpeakerphoneEnabled).toHaveBeenCalledWith(true)
  })

  it.each(['audio', 'video'] as const)('does not emit an old %s result after component disposal', async (kind) => {
    const { vm, session } = previewHarness(previewComponents[1], {})
    const pending = deferred()
    if (kind === 'audio') session.muteLocalAudio.mockImplementationOnce(() => pending.promise)
    else session.enableLocalVideo.mockImplementationOnce(() => pending.promise)
    const task = kind === 'audio' ? vm.setAudioMuted(true) : vm.setVideoMuted(true)
    await vm.dispose()
    pending.resolve()
    await task
    expect(vm.$emit.mock.calls.some((call: any[]) => call[0] === kind + '-changed')).toBe(false)
  })
})

describe('page close protocol', () => {
  it('unload without back reports the owned call, and late snapshots cannot retag the page', () => {
    const emitted: Array<{ event: string; payload: any }> = []
    const uni = {
      $on: vi.fn(),
      $off: vi.fn(),
      $emit: (event: string, payload: any) => emitted.push({ event, payload }),
      getSystemInfoSync: () => ({ statusBarHeight: 0 })
    }
    const pageOptions = loadOptions('../../../../pages/call/call.nvue', {
      uni,
      plus: { navigator: { setStatusBarStyle: vi.fn() } }
    })
    const vm = instance(pageOptions)
    vm.pageCallId = 'call_1'
    vm.view = { ...vm.view, visible: true, callId: 'call_1' }

    pageOptions.onUnload.call(vm)

    expect(emitted).toContainEqual({
      event: CALL_STAGE_ACTION,
      payload: expect.objectContaining({ type: 'closed', callId: 'call_1' })
    })
    // 页面已关闭：后续快照（哪怕属于新通话）不得改写本页归属
    pageOptions.methods.handleView.call(vm, { ...vm.view, visible: true, callId: 'call_2' })
    expect(vm.pageCallId).toBe('call_1')
    expect(vm.view.callId).toBe('call_1')
  })
})

describe('iOS-compatible em-call-video-view bind results', () => {
  it.each([undefined, null, 0, '0', '-1', false])('does not report a native error for %s', (result) => {
    const vm = instance(video)
    vm.$refs.nativeVideo = { bindVideo: vi.fn(() => result) }
    expect(vm.bindVideo(1)).toBe(result)
    expect(vm.$emit).not.toHaveBeenCalled()
  })

  it.each([-1, -2, 17])('reports numeric nonzero bind result %s', (code) => {
    const vm = instance(video)
    vm.$refs.nativeVideo = { bindVideo: vi.fn(() => code) }
    expect(vm.bindVideo(1)).toBe(code)
    expect(vm.$emit).toHaveBeenCalledWith('bind-error', { uid: 1, code, operation: 'bindVideo' })
  })

  it('keeps invalid UID errors and forwards asynchronous native bind errors', () => {
    const vm = instance(video, { uid: -1 })
    vm.bindVideo(vm.normalizeUid())
    expect(vm.$emit).toHaveBeenCalledWith('bind-error', { uid: -1, code: -2, operation: 'bindVideo' })
    const event = { detail: { uid: 1, code: -7, operation: 'bindVideo' } }
    vm.onBindError(event)
    expect(vm.$emit).toHaveBeenLastCalledWith('bind-error', event)
  })

  it('does not emit duplicate bind-error when nativeVideo synchronously emits @bind-error and returns nonzero', () => {
    const vm = instance(video)
    const nativeEvent = { code: -4, uid: 1, operation: 'bindVideo' }
    vm.$refs.nativeVideo = {
      bindVideo: vi.fn(() => {
        vm.onBindError(nativeEvent)
        return -4
      })
    }
    expect(vm.bindVideo(1)).toBe(-4)
    expect(vm.$emit).toHaveBeenCalledTimes(1)
    expect(vm.$emit).toHaveBeenCalledWith('bind-error', nativeEvent)
  })
})

describe('uni-app x uvue & composable UTS contract guards', () => {
  it('uses RtcCallSession for uvue stage preview and structured UTSJSONObject payloads for rtcLogger', () => {
    const uvueStage = readFileSync(new URL('../../components/em-call-stage/em-call-stage.uvue', import.meta.url), 'utf8')
    expect(uvueStage).toContain("from '@/uni_modules/em-agora-rtc-uts-x/rtc-call-session'")
    expect(uvueStage).not.toContain('PREVIEW_OWNER')

    const uvueOneToOne = readFileSync(
      new URL('../../components/agora-call-one-to-one/agora-call-one-to-one.uvue', import.meta.url),
      'utf8'
    )
    const useCallUiSource = readFileSync(new URL('../../composables/useCallUi.ts', import.meta.url), 'utf8')
    for (const source of [uvueOneToOne, useCallUiSource]) {
      expect(source).not.toMatch(/rtcLogger\.(?:debug|info|warn|error)\([^,]+,\s*(?:error|normalized)\s*\)/)
    }

    const xEntry = readFileSync(
      new URL('../../components/em-callkit-app-x/em-callkit-app-x.uvue', import.meta.url),
      'utf8'
    )
    expect(xEntry).toContain('../em-call-stage/em-call-stage.uvue')
  })

  it('measures the nvue viewport and expanded controls with native refs and releases the fallback timer', async () => {
    vi.useFakeTimers()
    const grid = { width: 402, height: 456 }
    const controls = { width: 402, height: 212 }
    const getComponentRect = vi.fn((size, done) => done({ size }))
    const { vm, component } = previewHarness(previewComponents[1], {}, {
      requireModule: (name: string) => name === 'dom' ? { getComponentRect } : null
    })
    try {
      vm.$refs = { gridScroll: grid, groupControls: controls }
      vm.remoteUids = [11, 22]
      component.mounted.call(vm)
      await flush()
      expect(vm.cardWidth).toBe(162)
      grid.height = 376
      await vi.advanceTimersByTimeAsync(2000)
      expect(vm.cardWidth).toBe(132)
      vm.expandedUid = 11
      component.watch.gridMeasureKey.call(vm)
      await flush()
      expect(vm.controlsHeight).toBe(212)
      vm.expandedUid = null
      component.watch.gridMeasureKey.call(vm)
      await flush()
      expect(vm.cardWidth).toBe(132)
      component.methods.beforeCallDispose.call(vm)
      const calls = getComponentRect.mock.calls.length
      await vi.advanceTimersByTimeAsync(4000)
      expect(getComponentRect).toHaveBeenCalledTimes(calls)
    } finally {
      vm.gridMeasure.stop()
      vi.useRealTimers()
    }
  })

  it('shares measured bounds across video, tap layers and pending cards until expanded', () => {
    const { vm } = previewHarness(previewComponents[1], {})
    vm.remoteUids = [11]
    vm.pendingParticipants = [{ userId: 'waiting' }]
    vm.gridViewport = { width: 402, height: 456 }
    const size = { width: '162px', height: '216px' }
    expect(vm.tileVideoStyle(0)).toEqual(size)
    expect(vm.tilePlaceholderBoxStyle(11)).toMatchObject(size)
    const last = { ...size, position: 'absolute', top: '224px', left: '108px', marginBottom: '0px' }
    expect(vm.flowCardStyle(vm.pendingFlowIndex(0))).toMatchObject(last)
    vm.pendingParticipants = []
    vm.remoteUids.push(22)
    for (const rotation of [0, 90, 270]) {
      vm.onVideoSizeChanged({ uid: 22, width: 1280, height: 720, rotation })
      vm.remoteVideoOffUids = rotation === 90 ? [22] : []
      expect(vm.tileStyle(22, vm.remoteFlowIndex(1))).toMatchObject(last)
    }
    vm.expandedUid = 22
    expect(vm.gridLayout).toBeNull()
    expect(vm.tileStyle(0).position).toBe('relative')
    vm.expandedUid = null
    expect(vm.tileStyle(22, vm.remoteFlowIndex(1))).toMatchObject(last)
    vm.remoteUids.pop()
    expect(vm.cardWidth).toBe(185)
    vm.mediaType = 'audio'
    expect(vm.gridLayout).toBeNull()
    expect(vm.cardWidth).toBe(vm.cardHeight)
  })

  it('adapts group call columns, row-end margins, centered partial rows, and 3:4 video vs 1:1 audio cards', () => {
    const createGroupVm = (props: Record<string, unknown> = {}) => {
      const { vm } = previewHarness(previewComponents[1], {
        getSystemInfoSync: () => ({ windowWidth: 375, windowHeight: 812, safeAreaInsets: { top: 44, bottom: 34 } })
      })
      vm.windowWidth = 375
      vm.windowHeight = 812
      Object.assign(vm, props)
      return vm
    }

    const flowMargins = (vm: any): string[] => {
      const margins: string[] = []
      if (!vm.isExpandedUid(0)) margins.push(vm.tileStyle(0, 0).marginRight)
      vm.displayRemoteUids.forEach((uid: number, idx: number) => {
        if (!vm.isExpandedUid(uid)) margins.push(vm.tileStyle(uid, vm.remoteFlowIndex(idx)).marginRight)
      })
      vm.pendingParticipants.forEach((_: unknown, idx: number) => {
        margins.push(vm.flowCardStyle(vm.pendingFlowIndex(idx)).marginRight)
      })
      return margins
    }

    // 1 人：2 列单卡宽度，零右间距，水平居中
    const one = createGroupVm()
    expect(one.featuredWidth).toBe(351)
    expect(one.gridColumns).toBe(2)
    expect(one.cardWidth).toBe(171) // floor((351 - 8) / 2)，不再多扣行末 8px
    expect(one.cardHeight).toBe(228) // 3:4 视频竖卡
    expect(one.gridStyle).toEqual({ width: '351px', justifyContent: 'center' })
    expect(flowMargins(one)).toEqual(['0px'])

    // 3 人（1 本地 + 1 已入房 + 1 待入房）：2 列“上 2 下 1 居中”
    const three = createGroupVm({ pendingParticipants: [{ userId: 'u_pending', state: 'invited' }] })
    three.remoteUids = [101]
    expect(three.participantCount).toBe(3)
    expect(three.gridColumns).toBe(2)
    expect(flowMargins(three)).toEqual(['8px', '0px', '0px'])

    // 4 人：2×2 田字格
    const four = createGroupVm({ pendingParticipants: [{ userId: 'u3' }, { userId: 'u4' }] })
    four.remoteUids = [101]
    expect(four.participantCount).toBe(4)
    expect(four.gridColumns).toBe(2)
    expect(flowMargins(four)).toEqual(['8px', '0px', '8px', '0px'])

    // 5 人（默认 columns=3）：3 列“上 3 下 2 居中”
    const five = createGroupVm({ pendingParticipants: [{ userId: 'u4' }, { userId: 'u5' }] })
    five.remoteUids = [101, 102]
    expect(five.participantCount).toBe(5)
    expect(five.gridColumns).toBe(3)
    expect(five.cardWidth).toBe(111) // floor((351 - 16) / 3)
    expect(flowMargins(five)).toEqual(['8px', '8px', '0px', '8px', '0px'])

    // 显式传 columns=4：5 人起支持 4 列（上 4 下 1 居中）
    const fiveFourCols = createGroupVm({ columns: 4, pendingParticipants: [{ userId: 'u5' }] })
    fiveFourCols.remoteUids = [101, 102, 103]
    expect(fiveFourCols.gridColumns).toBe(4)
    expect(flowMargins(fiveFourCols)).toEqual(['8px', '8px', '8px', '0px', '0px'])

    // 视频模式点击展开主窗口 + 底部缩略网格，再点击主窗口收回并恢复相对定位
    five.handleGridTap(101)
    expect(five.expanded).toBe(true)
    expect(five.tileStyle(101, 0)).toMatchObject({ position: 'absolute', left: '0px', top: '0px', marginRight: '0px' })
    expect(flowMargins(five)).toEqual(['8px', '8px', '0px', '0px']) // 剩余 4 人按 3+1 居中
    five.handleGridTap(101)
    expect(five.expanded).toBe(false)
    expect(five.tileStyle(101, five.remoteFlowIndex(0))).toMatchObject({ position: 'relative', marginRight: '8px' })

    // 群语音模式：自动切换 1:1 紧凑方卡，点击远端卡片透传事件但不展开空白主窗口
    const audioGroup = createGroupVm({ mediaType: 'audio' })
    audioGroup.remoteUids = [201, 202]
    expect(audioGroup.normalizedAspectRatio).toBe(1)
    expect(audioGroup.cardWidth).toBe(171)
    expect(audioGroup.cardHeight).toBe(171)
    audioGroup.handleGridTap(201)
    expect(audioGroup.expanded).toBe(false)
    expect(audioGroup.$emit).toHaveBeenCalledWith('remote-user-click', { uid: 201 })
  })

  it('keeps 1v1 ringing cover steady across async appId, aligns preview/small window, and tracks avatars & mute indicators', () => {
    const mockUni = {
      getSystemInfoSync: () => ({ windowWidth: 375, windowHeight: 812, safeAreaInsets: { top: 47, bottom: 34 } })
    }
    const stageWithUni = loadOptions('../../components/em-call-stage/em-call-stage.nvue', { uni: mockUni })

    // 1) 单聊被叫振铃：appId 异步就绪前后始终维持同一套 incoming-cover，不闪切第二套呼叫页；接听入房后收起
    const incomingStage = instance(stageWithUni, {
      view: { ...defaultView(), callDirection: 'incoming', ringing: true, shouldJoin: false, appId: '', uid: 1 }
    })
    expect(incomingStage.mediaReady).toBe(false)
    expect(incomingStage.showRingingCover).toBe(true)
    expect(incomingStage.coverActionsStyle).toEqual({ paddingBottom: '56px', justifyContent: 'space-around' })
    incomingStage.view = { ...incomingStage.view, appId: 'app_resolved' }
    expect(incomingStage.mediaReady).toBe(true)
    expect(incomingStage.showRingingCover).toBe(true)
    incomingStage.view = { ...incomingStage.view, ringing: false, shouldJoin: true }
    expect(incomingStage.showRingingCover).toBe(false)

    // 2) 主叫等待右上角预览小窗 top 与接通后一对一右上角小窗 smallWindowY 完全对齐（safeAreaTop + 62）
    const outgoingStage = instance(stageWithUni, {
      view: { ...defaultView(), callDirection: 'outgoing', ringing: true, shouldJoin: false, uid: 0, remoteName: 'Alice' }
    })
    expect(outgoingStage.previewRemoteStyle.top).toBe('109px') // 47 + 62
    expect(outgoingStage.coverActionsStyle).toEqual({ paddingBottom: '56px', justifyContent: 'center' })

    const { vm: oneToOne, component: oneToOneOptions } = previewHarness(previewComponents[0], {
      getSystemInfoSync: () => ({ windowWidth: 375, windowHeight: 812, safeAreaInsets: { top: 47, bottom: 34 } })
    })
    oneToOne.safeAreaTop = 47
    oneToOne.safeAreaBottom = 34
    oneToOne.windowWidth = 375
    oneToOne.windowHeight = 812
    oneToOne.remoteName = 'Alice'
    oneToOne.remoteAvatar = 'https://example.com/alice.png'
    expect(oneToOne.smallWindowY).toBe(109) // 47 + 56 + 6
    expect(oneToOne.smallWindowX).toBe(259) // 375 - 100 - 16
    expect(oneToOne.audioStageStyle).toEqual({ paddingBottom: '234px' }) // 34 + 200

    // 3) 真实头像与失败后首字母回退，更新头像 URL 自动清除失败标记
    expect(oneToOne.hasRemoteAvatar).toBe(true)
    expect(oneToOne.remoteInitial).toBe('A')
    oneToOne.callingAvatarFailed = true
    expect(oneToOne.hasRemoteAvatar).toBe(false)
    oneToOneOptions.watch.remoteAvatar.call(oneToOne)
    expect(oneToOne.hasRemoteAvatar).toBe(true)

    // 4) 小窗固定右上角不可拖动（点击仍可交换主/小窗），且小窗静音角标跟随当前小窗所属成员（本地/远端）
    oneToOne.remoteUid = 888
    oneToOne.audioMuted = true
    oneToOne.remoteAudioMuted = false
    expect(oneToOne.mainUid).toBe(888)
    expect(oneToOne.smallUid).toBe(0)
    expect(oneToOne.smallWindowAudioMuted).toBe(true)
    oneToOne.onSmallWindowTouchStart({ touches: [{ identifier: 1, pageX: 280, pageY: 120 }] })
    oneToOne.onSmallWindowTouchMove({ touches: [{ identifier: 1, pageX: 40, pageY: 400 }] })
    oneToOne.onSmallWindowTouchEnd()
    expect(oneToOne.smallWindowPosition).toBeNull()
    expect(oneToOne.smallWindowX).toBe(259)
    oneToOne.switchWindows()
    expect(oneToOne.mainUid).toBe(0)
    expect(oneToOne.smallUid).toBe(888)
    expect(oneToOne.smallWindowAudioMuted).toBe(false)
    oneToOne.remoteAudioMuted = true
    expect(oneToOne.smallWindowAudioMuted).toBe(true)
  })

  it('compiles every .nvue and .uvue template without Vue compiler errors (including unique v-if/else keys)', () => {
    const collectTemplates = (dirUrl: URL): URL[] => {
      const results: URL[] = []
      for (const entry of readdirSync(dirUrl, { withFileTypes: true })) {
        const child = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dirUrl)
        if (entry.isDirectory()) {
          results.push(...collectTemplates(child))
        } else if (entry.name.endsWith('.nvue') || entry.name.endsWith('.uvue')) {
          results.push(child)
        }
      }
      return results
    }

    const templateFiles = [
      ...collectTemplates(new URL('../../components/', import.meta.url)),
      ...collectTemplates(new URL('../../skills/', import.meta.url)),
      new URL('../../../../pages/call/call.nvue', import.meta.url),
      new URL('../../../../../callkit-uniappX-app/pages/call/call.uvue', import.meta.url)
    ]

    expect(templateFiles.length).toBeGreaterThanOrEqual(16)
    for (const fileUrl of templateFiles) {
      const source = readFileSync(fileUrl, 'utf8')
      const { descriptor, errors: parseErrors } = parseSfc(source, { filename: fileUrl.pathname })
      expect(parseErrors, `SFC parse error in ${fileUrl.pathname}`).toEqual([])
      expect(descriptor.template, `Missing <template> in ${fileUrl.pathname}`).not.toBeNull()
      const compiled = compileTemplate({
        id: fileUrl.pathname,
        filename: fileUrl.pathname,
        source: descriptor.template!.content
      })
      expect(
        compiled.errors.map((err) => (typeof err === 'object' && err && 'message' in err ? err.message : String(err))),
        `Template compile error in ${fileUrl.pathname}`
      ).toEqual([])
    }
  })
})

it('App X 单聊音视频计时与缩小按钮共用安全区和中心线', async () => {
  const ts = await import('typescript')
  const { ref, computed } = await import('vue')
  const single = readFileSync(new URL('../../components/agora-call-one-to-one/agora-call-one-to-one.uvue', import.meta.url), 'utf8')
  const duration = single.slice(single.indexOf('const durationStyle ='), single.indexOf('const canToggleChrome ='))
  const lineHeight = Number(single.match(/\.top-duration\s*\{[^}]*line-height:\s*(\d+)px/)?.[1])
  for (const file of ['../../../../../callkit-uniappX-app/pages/call/call.uvue', '../../skills/em-callkit-app-x-integration/templates/call.uvue']) {
    const page = readFileSync(new URL(file, import.meta.url), 'utf8')
    const buttonHeight = Number(page.match(/\.minimize\s*\{[^}]*height:\s*(\d+)px/)?.[1])
    const script = page.split('<script setup lang="ts">')[1].split('</script>')[0].replace(/^\s*import .*$/gm, '')
    const js = ts.transpileModule(script, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText
    for (const [top, statusBarHeight] of [[59, 54], [24, 24], [0, 24], [0, 0]]) {
      const ui = runInNewContext(js + '\n' + duration + '\n;({ view, stageStyle, minimizeStyle, durationStyle })', {
        ref, computed, provide: vi.fn(), watch: vi.fn(), onBackPress: vi.fn(), onUnload: vi.fn(),
        onLoad: (load: () => void) => load(), setTimeout: vi.fn(), safeAreaTop: ref(top), props: { durationPlacement: 'top' },
        uni: { getSystemInfoSync: () => ({ safeAreaInsets: { top }, statusBarHeight }), $on: vi.fn(), $emit: vi.fn() }
      }, { filename: file })
      for (const mediaType of ['audio', 'video']) {
        ui.view.value.mediaType = mediaType
        const center = parseInt(ui.stageStyle.value.paddingTop) + parseInt(ui.durationStyle.value.top) + lineHeight / 2
        expect(center).toBe((top || statusBarHeight) + 28)
        expect(center).toBe(parseInt(ui.minimizeStyle.value.top) + buttonHeight / 2)
      }
      ui.view.value.groupMode = true
      expect(parseInt(ui.minimizeStyle.value.top) + buttonHeight / 2).toBe(top + 26)
    }
  }
})

it('App X 舞台接听失败恢复，入房失败携带 callId，取消时不误报', async () => {
  const ts = await import('typescript')
  const vue = await import('vue')
  const path = new URL('../../components/em-call-stage/em-call-stage.uvue', import.meta.url)
  const script = readFileSync(path, 'utf8').split('<script setup lang="ts">')[1].split('</script>')[0]
    .replace(/^\s*import .*$/gm, '')
  const js = ts.transpileModule(script, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText
  const emit = vi.fn()
  const view = vue.reactive({ ...defaultView(), callId: 'app-x', acceptResetId: 0 })
  const exposed = vi.fn()
  const scope = vue.effectScope()
  const ui = scope.run(() => runInNewContext(js + '\n;({ accept, call, joinCall, groupStageTitle })', {
    provide: vi.fn(), zhCN, incomingMessage, formatMessage,
    ref: vue.ref, watch: vue.watch, computed: vue.computed, nextTick: vue.nextTick,
    onMounted: vi.fn(), onUpdated: vi.fn(), onBeforeUnmount: vi.fn(),
    defineExpose: exposed, defineProps: () => ({ view }), withDefaults: (props: unknown) => props,
    defineEmits: () => emit, incomingRingtone: '', outgoingRingtone: '', setTimeout, clearTimeout, console
  }, { filename: path.pathname }))
  try {
    expect(ui.groupStageTitle.value).toBe('多人音视频通话')
    Object.assign(view, { messages: resolveMessages('en') })
    expect(ui.groupStageTitle.value).toBe('Group video call')
    ui.accept()
    ui.accept()
    view.acceptResetId++
    await vue.nextTick()
    ui.accept()
    expect(emit.mock.calls.filter(([name]) => name === 'accept')).toHaveLength(2)
    expect(exposed).toHaveBeenCalledWith({ resetAccepting: expect.any(Function) })
    const error = { category: 'auth', code: 109 }
    ui.call.value = { join: vi.fn().mockRejectedValueOnce(error).mockRejectedValueOnce({ category: 'cancelled' }) }
    ui.joinCall()
    await flush()
    ui.joinCall()
    await flush()
    expect(emit.mock.calls.filter(([name]) => name === 'join-failed')).toEqual([
      ['join-failed', { callId: 'app-x', category: 'auth', error }]
    ])
  } finally {
    scope.stop()
  }
})

it('群视频选人期间按返回键只关闭面板，舞台操作带原通话 ID', () => {
  const vm = instance(stage, { view: { ...defaultView(), callId: 'group', groupMode: true } })
  vm.inviteAction('toggle', 'member')
  expect(vm.$emit).toHaveBeenCalledWith('invite-action', { op: 'toggle', userId: 'member', callId: 'group' })
  const pageVm = instance(page)
  pageVm.view = { visible: true, invitePicker: {} }
  pageVm.sendAction = vi.fn()
  expect(page.onBackPress.call(pageVm)).toBe(true)
  expect(pageVm.sendAction).toHaveBeenCalledWith('group-invite', { op: 'close' })
  expect(pageVm.ending).toBe(false)
})

it('传统端恢复全屏时加载另一个 JS 上下文不会抢走宿主的 RTC 原生监听器', async () => {
  const path = new URL('../../../em-agora-rtc-uts/index.js', import.meta.url)
  const script = readFileSync(path, 'utf8')
    .replace(/^import [\s\S]*?from '[^']+'$/gm, '')
    .replace(/^export \* from .*$/gm, '')
    .replace(/^export /gm, '')
  let dispatch!: (name: string, data: object) => void
  const native = { setEventListener: vi.fn(fn => { dispatch = fn }), createRtcEngine: () => 0 }
  const load = () => runInNewContext(script + '\n;({ on, initialize })', {
    native, RTC_EVENT: { JOIN_CHANNEL_SUCCESS: 'joinChannelSuccess' }, rtcLogger: { debug() {} }, traceRtcApi: (_name: string, _args: unknown, fn: Function) => fn()
  }, { filename: path.pathname })
  const host = load()
  const joined = vi.fn()
  host.on('userJoined', joined)
  await host.initialize('test')
  load()
  dispatch('userJoined', { uid: 8 })
  expect(joined).toHaveBeenCalledTimes(1)
  expect(native.setEventListener).toHaveBeenCalledTimes(1)
})

it.each(previewComponents)('live translations preserve RTC state in %s', path => {
  const { vm, session } = previewHarness(path, {})
  const stageVm = instance(stage, { view: defaultView() })
  vm.callMessages = stage.provide.call(stageVm).callMessages
  vm.statusKey = 'unstable'
  expect(vm.statusText).toContain('重连')
  stageVm.view.messages = resolveMessages('en')
  expect(vm.statusText).toContain('Reconnecting')
  expect(vm.m.mic).toBe('Mic')
  expect(session.join).not.toHaveBeenCalled()
})

it('keeps video edge-to-edge with one top inset and centers the timer on the minimize button', () => {
  const shell = instance(page, {})
  shell.view = { ...defaultView(), theme: { appearance: 'light' } }
  shell.safeTop = 62
  shell.topInset = 62
  expect(shell.stageStyle.paddingTop).toBe('0px')
  expect(shell.statusBarStyle).toBe('light')
  const { vm } = previewHarness(previewComponents[0], {})
  vm.safeAreaTop = 62
  vm.windowWidth = 402
  vm.mediaType = 'video'
  vm.theme = shell.view.theme
  expect(parseInt(vm.durationStyle.top) + 15).toBe(parseInt(shell.minimizeStyle.top) + 22)
  expect(vm.headerContainerStyle.backgroundColor).toBe('transparent')
  expect(vm.remoteMuteTop).toBeGreaterThan(parseInt(vm.durationStyle.top) + 30)
})

it.each([[62, 62], [59, 54], [24, 0], [0, 0]])('aligns audio timer with minimize (status=%i, inset=%i)', (status, inset) => {
  const shell = instance(page, {})
  shell.view = { ...defaultView(), mediaType: 'audio', theme: { appearance: 'light' } }
  shell.safeTop = status
  shell.topInset = inset
  const { vm } = previewHarness(previewComponents[0], {})
  vm.mediaType = 'audio'
  vm.safeAreaTop = inset
  const center = parseInt(shell.stageStyle.paddingTop) + parseInt(vm.durationStyle.top) + 10
  expect(center).toBe(parseInt(shell.minimizeStyle.top) + 22)
  expect(center).toBe((inset || status) + 28)
  expect(shell.statusBarStyle).toBe('dark')
  shell.view.groupMode = true
  expect(shell.stageStyle.paddingTop).toBe('0px')
  expect(parseInt(shell.minimizeStyle.top) + 22).toBe(inset + 26)
})
