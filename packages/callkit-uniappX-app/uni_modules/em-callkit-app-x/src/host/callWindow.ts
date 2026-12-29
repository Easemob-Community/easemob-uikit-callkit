import { attachCallStageHost, CALL_STAGE_ACTION, CALL_STAGE_VIEW, type CallStageHostOptions } from '../ui/callStageHost'
import type { CallViewProps } from '../ui/callUiBridge'
import type { AgoraSessionFactory } from '../rtc/types'
import { createWindowSession } from '../rtc/windowSession'
import type { AgoraCallTheme } from '../ui/ui'
import { createCallLanguage } from '../ui/language'
import { incomingMessage, formatMessage, type CallLanguage, type CallLanguagePacks } from '../ui/messages'
import { createCallTheme, type CallThemeMode } from '../ui/callTheme'

export type WindowMode = 'hidden' | 'incoming-banner' | 'fullscreen' | 'minimized'
export interface CallWindowOptions {
  language?: CallLanguage
  languagePacks?: CallLanguagePacks
  themeMode?: CallThemeMode
  theme?: AgoraCallTheme
  incomingCallMode?: 'fullscreen' | 'banner'
  incomingRingtone?: string
  miniWindow?: {
    enabled: boolean
    draggable?: boolean
    snapToEdge?: boolean
    backToMinimize?: boolean
    defaultPosition?: 'top-right' | 'top-left'
    createSession?: AgoraSessionFactory
    /** 业务音量监听提供发言者 RTC UID，返回退订函数。0 表示无人发言。 */
    subscribeActiveSpeaker?: (callId: string, update: (uid: number) => void) => () => void
  }
  callPageUrl?: string
  onNavigationFailed?: (error: unknown, callId: string) => void
  onNavigate?: (url: string) => void | Promise<void>
}

const overlayEvent = 'em-callkit:overlay'
const controlEvent = 'em-callkit:window'
let sequence = 0

export function attachCallWindow(options: CallStageHostOptions & CallWindowOptions) {
  const { callUi, core, miniWindow: mini } = options
  const banner = options.incomingCallMode === 'banner'
  if (mini?.enabled && !mini.createSession) options.logger?.('[CallWindow] 小窗缺少 createSession，保留全屏')
  const enabled = banner || !!(mini?.enabled && mini.createSession)
  const log = (error: unknown) => options.logger?.('[CallWindow]', error)
  let mode: WindowMode = 'hidden'
  let view = callUi.getView()
  let callId = ''
  let pageId = ''
  let collapsing = false
  let busy = ''
  let foreground = true
  let disposed = false
  let player: any
  let rtc: ReturnType<typeof createWindowSession> | undefined
  let cleanup = Promise.resolve()
  let fallback: ReturnType<typeof setTimeout> | undefined
  let navigationFailures = 0
  let surface = ''
  let generation = 0
  let releasing: { surface: string; generation: number; timer: ReturnType<typeof setTimeout> } | undefined
  function cancelRelease() {
    if (releasing) clearTimeout(releasing.timer)
    releasing = undefined
  }
  let position: { x: number; y: number } | undefined
  const incoming = () => view.callDirection === 'incoming' && view.ringing && !view.shouldJoin
  const floating = () => mode === 'incoming-banner' || mode === 'minimized'
  function ring(play: boolean) {
    if (!banner || !!player === play) return
    try {
      if (!play) {
        const old = player
        player = null
        try { old.stop() } finally { old.destroy() }
        return
      }
      player = uni.createInnerAudioContext()
      player.loop = true
      player.src = options.incomingRingtone || '/uni_modules/em-callkit-app/static/ringtones/incoming.mp3'
      player.play()
    } catch (error) { log(error) }
  }
  function hideOverlay() {
    clearTimeout(fallback)
    fallback = undefined
    surface = ''
    const release = releasing && { surface: releasing.surface, generation: releasing.generation, callId }
    uni.$emit(overlayEvent, { mode: 'hidden', generation: ++generation, release })
  }
  function reset() {
    cancelRelease()
    if (pageId) uni.$emit(CALL_STAGE_VIEW, { visible: false, callId, pageId })
    if (enabled) hideOverlay()
    ring(false)
    mode = 'hidden'
    pageId = callId = busy = ''
    collapsing = false
    position = undefined
    navigationFailures = 0
    if (rtc) {
      cleanup = Promise.all([cleanup, rtc.dispose()]).then(() => undefined).catch(log)
      rtc = undefined
    }
  }
  function render() {
    if (disposed || !callId) return
    ring(foreground && incoming() && !busy)
    const media = rtc?.snapshot()
    if (pageId) {
      uni.$emit(CALL_STAGE_VIEW, {
        ...view, messages: language.current(), theme: theme.stage(),
        audioMuted: media?.audioMuted ?? view.audioMuted,
        videoMuted: media?.videoMuted ?? view.videoMuted,
        // The host executes all media commands, including those issued during navigation.
        ...(rtc ? { audioCommandId: 0, videoCommandId: 0 } : {}),
        pageId, hostRinging: banner, accepting: busy === 'accept',
        windowSession: rtc ? { callId, pageId, ...media } : undefined,
        canMinimize: !busy && !(view as any).invitePicker && (incoming() ? banner : !!media?.connected),
        backToMinimize: incoming() || mini?.backToMinimize !== false,
        collapse: collapsing
      })
    } else if (floating() && foreground && !releasing && busy !== 'hangup') {
      const video = view.mediaType === 'video'
      const m = language.current()
      const caller = view.remoteName || view.callerId || m.unknown
      const profile = view.groupRtcProfiles?.[String(media?.featured)]
      uni.$emit(overlayEvent, {
        theme: theme.current(), mode, callId, generation, surface, video, group: view.groupMode, position,
        title: view.groupMode ? (view.groupName && view.groupName !== view.groupId ? view.groupName : m.group) : caller,
        subtitle: incomingMessage(m, video, view.groupMode ? caller : undefined),
        labels: { accept: m.accept, decline: m.decline, connecting: m.connecting, declining: m.declining,
          restore: m.restore, reconnecting: m.reconnecting, shortConnecting: m.shortConnecting,
          count: formatMessage(m.miniCount, media?.count ?? 0) },
        avatar: view.groupMode ? profile?.avatarURL || view.groupAvatar || view.remoteAvatar : view.remoteAvatar,
        busy, muted: media?.audioMuted ?? view.audioMuted, camera: video && !(media?.videoMuted ?? view.videoMuted),
        reconnecting: media?.reconnecting, uid: media?.featured || 0, count: media?.count, startedAt: media?.startedAt,
        draggable: mini?.draggable !== false, snap: mini?.snapToEdge !== false, left: mini?.defaultPosition === 'top-left'
      })
      if (!surface && !fallback && navigationFailures < 3) fallback = setTimeout(() => {
        fallback = undefined
        if (floating() && !surface && foreground && !busy) open()
      }, 800)
    }
  }
  function open() {
    if (!callId || disposed || pageId || (enabled && !foreground)) return
    if (releasing) return
    // Cross-context unbind must finish before a restored page binds the same UID.
    if (mode === 'minimized' && surface && rtc?.snapshot().featured) {
      const old = surface
      const stamp = generation
      releasing = { surface: old, generation: stamp, timer: setTimeout(() => {
        cancelRelease()
        render()
      }, 600) }
      hideOverlay()
      return
    }
    if (enabled) hideOverlay()
    mode = 'fullscreen'
    const id = pageId = Date.now() + '-' + ++sequence
    const route = options.callPageUrl || '/pages/call/call'
    const url = enabled ? route + (route.includes('?') ? '&' : '?') + 'ckPage=' + id : route
    const fail = (error: unknown) => {
      if (pageId !== id || disposed) return
      log(error)
      navigationFailures++
      pageId = ''
      try { options.onNavigationFailed?.(error, callId) } catch (callbackError) { log(callbackError) }
      if (!callId || pageId || disposed) return
      if (enabled) {
        mode = incoming() ? 'incoming-banner' : 'minimized'
        render()
      }
    }
    try {
      if (options.onNavigate) options.onNavigate(url)?.catch(fail)
      else uni.navigateTo({ url, fail })
    } catch (error) { fail(error) }
  }
  function minimize() {
    if (!pageId || collapsing || busy || (view as any).invitePicker ||
        !(incoming() ? banner : rtc?.snapshot().connected)) return false
    collapsing = true
    render()
    return true
  }
  function present(next: CallViewProps) {
    if (disposed) return
    view = next
    if (!view.visible) {
      if (callId) reset()
      return
    }
    const id = view.callId || (!enabled && core.getCurrentCallId())
    if (!id || (enabled && !view.ringing && !view.shouldJoin && !callId)) return
    if (enabled && view.callDirection !== 'incoming' && view.callDirection !== 'outgoing') return
    if (callId !== id) {
      if (callId) reset()
      callId = id
      if (mini?.enabled && mini.createSession) {
        rtc = createWindowSession(id, mini.createSession, callUi, render, log, uid => {
          const userId = view.groupMode && view.groupRtcProfiles?.[String(uid)]?.userId
          return !!userId && core.getGroupCallParticipants().some(p => p.userId === userId && p.isSpeaking)
        }, () => {
          if (!disposed && callId === id && !busy) uni.$emit(CALL_STAGE_ACTION, { type: 'hangup', callId: id })
        }, mini.subscribeActiveSpeaker, options.logger)
        rtc.setForeground(foreground)
      }
      mode = incoming() && banner ? 'incoming-banner' : 'fullscreen'
      generation++
    }
    if (!incoming() && busy === 'accept') busy = ''
    if (mode === 'incoming-banner' && !incoming()) mode = 'fullscreen'
    rtc?.syncMedia(view)
    // Outgoing 1:1 video waits for the stage to hand off its local preview first.
    if (rtc && view.shouldJoin && view.uid && view.appId && view.channelName &&
        (view.callDirection === 'incoming' || view.groupMode || view.mediaType === 'audio')) {
      const owner = rtc
      void cleanup.then(async () => {
        if (!disposed && owner === rtc && !busy) await owner.ensureJoined()
      }).catch(log)
    }
    if (mode === 'fullscreen' && !pageId && !busy) open()
    render()
  }

  const language = createCallLanguage(options.language, options.languagePacks, render)
  const theme = createCallTheme(options.themeMode, options.theme, render)
  const detach = attachCallStageHost({
    ...options, present, getMessages: language.current,
    onAttempt(action, id) {
      if (enabled && id === callId) {
        busy = action
        if (action === 'hangup' && rtc) {
          cancelRelease()
          hideOverlay()
          cleanup = Promise.all([cleanup, rtc.dispose()]).then(() => undefined).catch(log)
        }
        render()
      }
    },
    onAcceptFailed(id, error) {
      if (id === callId && incoming()) { busy = ''; render() }
      options.onAcceptFailed?.(id, error)
    },
    onEndFailed(id, error) {
      if (id === callId) { busy = ''; render() }
      options.onEndFailed?.(id, error)
    },
    consume(action) {
      if (!enabled) return false
      if (action.pageId && action.pageId !== pageId) {
        if (action.type === 'ready') uni.$emit(CALL_STAGE_VIEW, { pageId: action.pageId, visible: false, expired: true })
        return true
      }
      if (action.type === 'ready') {
        navigationFailures = 0
        return !pageId
      }
      if (action.callId !== callId) return true
      if (action.type === 'closed') {
        if (!pageId || action.pageId !== pageId) return true
        pageId = ''
        rtc?.detachPage()
        if (!collapsing) return false
        collapsing = false
        mode = incoming() ? 'incoming-banner' : 'minimized'
        generation++
        render()
        return true
      }
      if (action.type === 'hangup') return busy === 'hangup'
      if (busy && action.type === 'back') return true
      if (collapsing) return true
      if (rtc && (action.type === 'audio-muted' || action.type === 'video-muted' || action.type === 'media-command-failed')) return true
      if (action.type === 'rtc-event' && rtc && action.report.type !== 'error' && !action.report.type.startsWith('localPreview')) return true
      if (action.type === 'accept' || action.type === 'refuse') return !!busy || !incoming()
      return false
    },
    onClosed() { pageId = ''; options.onClosed?.() }
  })

  function control(event: any) {
    if (disposed || !enabled || !event) return
    if (event.type === 'probe') {
      navigationFailures = 0
      if (floating() && !pageId) render()
      return
    }
    if (event.callId !== callId || !callId) return
    if ((event.type === 'released' || event.type === 'release-failed') && releasing && releasing.surface === event.surface &&
        releasing.generation === event.generation) {
      cancelRelease()
      if (event.type === 'released') open()
      else {
        log(new Error('视频画布解绑失败，保留小窗'))
        surface = event.surface
        generation = event.generation
        render()
      }
      return
    }
    if (event.pageId && event.pageId === pageId) {
      if (event.type === 'minimize') minimize()
      if (event.type === 'cancel-collapse') { collapsing = false; render() }
      return
    }
    if (!floating() || pageId || event.generation !== generation || !foreground) return
    if (event.type === 'shown') {
      if (surface && surface !== event.surface) { render(); return }
      navigationFailures = 0
      surface = event.surface
      clearTimeout(fallback)
      fallback = undefined
      return
    }
    if (event.surface !== surface || !surface) return
    if (event.type === 'hidden') { surface = ''; generation++; render(); return }
    if (event.type === 'move') position = { x: event.x, y: event.y }
    if (busy) return
    if (event.type === 'restore') open()
    if (incoming() && (event.type === 'accept' || event.type === 'refuse')) {
      uni.$emit(CALL_STAGE_ACTION, { type: event.type, callId })
    }
  }
  async function command(request: any) {
    if (!pageId || request?.pageId !== pageId || collapsing || busy || !rtc) return
    const owner = rtc
    await cleanup
    if (owner !== rtc || disposed || busy) return
    // Once accepted, a device command survives page teardown. A stale attach never does.
    if (request.method === 'join' && (request.pageId !== pageId || collapsing)) return
    await owner.command(request)
  }
  function hide() {
    foreground = false
    rtc?.setForeground(false)
    cancelRelease()
    hideOverlay()
    ring(false)
  }
  function show() {
    navigationFailures = 0
    foreground = true
    rtc?.setForeground(true)
    if (mode === 'fullscreen' && !pageId && !busy) open()
    render()
  }
  if (enabled) {
    uni.$on(controlEvent, control)
    uni.$on('em-callkit:rtc', command)
    uni.onAppHide?.(hide)
    uni.onAppShow?.(show)
  }
  return {
    minimize, restore() { if (floating() && !busy) open() },
    getMessages: language.current,
    setLanguage: language.setLanguage, getLanguage: language.getLanguage,
    setThemeMode: theme.setThemeMode, getThemeMode: theme.getThemeMode,
    getWindowMode: () => mode,
    markCallPageClosed() { if (!enabled) pageId = '' },
    async dispose() {
      if (disposed) return
      disposed = true
      language.dispose()
      theme.dispose()
      detach()
      if (enabled) {
        uni.$off(controlEvent, control)
        uni.$off('em-callkit:rtc', command)
        uni.offAppHide?.(hide)
        uni.offAppShow?.(show)
      }
      reset()
      await cleanup
    }
  }
}

// A delayed subNVue load must be able to request the current business page again.
let activeSurface = ''
export function registerCallSurface(id: string) {
  const announce = () => { if (activeSurface === id) uni.$emit('em-callkit:surface', id) }
  function hide() {
    if (activeSurface !== id) return
    activeSurface = ''
    uni.$emit('em-callkit:surface', '')
  }
  uni.$on('em-callkit:surface-ready', announce)
  return {
    show() { activeSurface = id; announce() },
    hide,
    dispose() { hide(); uni.$off('em-callkit:surface-ready', announce) }
  }
}
