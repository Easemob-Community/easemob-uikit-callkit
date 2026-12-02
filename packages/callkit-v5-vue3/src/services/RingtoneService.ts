/**
 * RingtoneService — 来电/去电提示音
 *
 * 包内不携带音频资源，使用 WebAudio 合成音，零静态资源依赖。
 * - 非 Vue 响应式：只被 Provider 事件驱动，UI 不直接持有
 * - 音频上下文按需创建；不支持或被浏览器拦截时只记录 lastError，不干扰通话
 */
import { logger } from '../utils/logger'

export type RingtoneKind = 'incoming' | 'outgoing'

export interface RingtoneServiceOptions {
  /** 便于测试注入；默认使用浏览器 AudioContext */
  audioContextFactory?: () => AudioContext | null
  volume?: number
}

const RING_INTERVAL_MS: Record<RingtoneKind, number> = {
  incoming: 2000,
  outgoing: 4000,
}

const DEFAULT_VOLUME = 0.12

interface ToneStep {
  frequency: number
  duration: number
  offset: number
}

const INCOMING_PATTERN: ToneStep[] = [
  { frequency: 480, duration: 0.16, offset: 0 },
  { frequency: 620, duration: 0.16, offset: 0.24 },
]

const OUTGOING_PATTERN: ToneStep[] = [{ frequency: 440, duration: 0.8, offset: 0 }]

function defaultAudioContextFactory(): AudioContext | null {
  const scope = globalThis as any
  const Ctor = scope.AudioContext || scope.webkitAudioContext
  if (!Ctor) return null
  try {
    return new Ctor() as AudioContext
  } catch (err) {
    logger.warn('[RingtoneService] 创建 AudioContext 失败', err)
    return null
  }
}

export class RingtoneService {
  private enabled = true
  private kind: RingtoneKind | null = null
  private context: AudioContext | null = null
  private timer: ReturnType<typeof setInterval> | null = null
  private oscillators = new Set<OscillatorNode>()
  private lastError: string | null = null
  private warnedUnsupported = false

  private readonly audioContextFactory: () => AudioContext | null
  private readonly volume: number

  constructor(options: RingtoneServiceOptions = {}) {
    this.audioContextFactory = options.audioContextFactory || defaultAudioContextFactory
    this.volume = typeof options.volume === 'number' ? options.volume : DEFAULT_VOLUME
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
    if (!enabled) this.stop()
    logger.info('[RingtoneService] 铃声开关', { enabled })
  }

  isEnabled(): boolean {
    return this.enabled
  }

  isPlaying(): boolean {
    return this.kind !== null && this.timer !== null
  }

  getKind(): RingtoneKind | null {
    return this.kind
  }

  getLastError(): string | null {
    return this.lastError
  }

  play(kind: RingtoneKind): void {
    if (!this.enabled) return
    if (this.kind === kind && this.timer) return

    this.stop()

    const context = this.ensureContext()
    if (!context) return

    this.kind = kind
    this.playPattern(kind)
    this.timer = setInterval(() => this.playPattern(kind), RING_INTERVAL_MS[kind])
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
    for (const osc of Array.from(this.oscillators)) {
      try {
        osc.stop()
      } catch (err) {
        logger.debug('[RingtoneService] 停止振荡器失败', err)
      }
      try {
        osc.disconnect()
      } catch (err) {
        logger.debug('[RingtoneService] 断开振荡器失败', err)
      }
    }
    this.oscillators.clear()
    this.kind = null
  }

  /** 用户手势后恢复被浏览器挂起的音频上下文 */
  async resume(): Promise<boolean> {
    const context = this.context
    if (!context) return false
    if (context.state === 'running') return true
    if (context.state === 'closed') return false

    try {
      await context.resume()
      const state: string = context.state
      return state === 'running'
    } catch (err) {
      this.lastError = (err as any)?.message || String(err)
      logger.warn('[RingtoneService] 恢复 AudioContext 失败', err)
      return false
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.context) return this.context

    const context = this.audioContextFactory()
    if (!context) {
      this.lastError = 'AudioContext 不可用'
      if (!this.warnedUnsupported) {
        this.warnedUnsupported = true
        logger.warn('[RingtoneService] 当前环境不支持 AudioContext，铃声不可用')
      }
      return null
    }

    this.context = context
    return context
  }

  private playPattern(kind: RingtoneKind): void {
    const context = this.context
    if (!context || context.state === 'closed') return

    if (context.state === 'suspended') {
      void this.resume()
    }

    const pattern = kind === 'incoming' ? INCOMING_PATTERN : OUTGOING_PATTERN
    for (const step of pattern) {
      this.playTone(context, step)
    }
  }

  private playTone(context: AudioContext, step: ToneStep): void {
    try {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const startTime = context.currentTime + step.offset
      const endTime = startTime + step.duration

      oscillator.type = 'sine'
      oscillator.frequency.value = step.frequency
      gain.gain.setValueAtTime(0, startTime)
      gain.gain.linearRampToValueAtTime(this.volume, startTime + 0.02)
      gain.gain.setValueAtTime(this.volume, Math.max(startTime + 0.02, endTime - 0.05))
      gain.gain.linearRampToValueAtTime(0, endTime)

      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(startTime)
      oscillator.stop(endTime + 0.01)

      this.oscillators.add(oscillator)
      oscillator.onended = () => {
        this.oscillators.delete(oscillator)
        try {
          oscillator.disconnect()
          gain.disconnect()
        } catch (err) {
          logger.debug('[RingtoneService] 清理振荡器失败', err)
        }
      }
    } catch (err) {
      this.lastError = (err as any)?.message || String(err)
      logger.warn('[RingtoneService] 播放提示音失败', err)
    }
  }
}

let singleton: RingtoneService | null = null

export function getRingtoneService(): RingtoneService {
  if (!singleton) singleton = new RingtoneService()
  return singleton
}

/** 仅供测试/销毁时重置单例 */
export function resetRingtoneService(): void {
  singleton?.stop()
  singleton = null
}
