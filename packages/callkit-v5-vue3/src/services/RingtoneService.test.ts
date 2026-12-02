import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RingtoneService } from './RingtoneService'

class FakeGainNode {
  gain = {
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
  }
  connect = vi.fn()
  disconnect = vi.fn()
}

class FakeOscillatorNode {
  type = 'sine'
  frequency = { value: 0 }
  onended: (() => void) | null = null
  connect = vi.fn()
  disconnect = vi.fn()
  start = vi.fn()
  stop = vi.fn(() => {
    this.onended?.()
  })
}

class FakeAudioContext {
  state: AudioContextState = 'running'
  currentTime = 0
  destination = {}
  oscillators: FakeOscillatorNode[] = []
  resume = vi.fn(async () => {
    this.state = 'running'
  })

  createOscillator(): FakeOscillatorNode {
    const oscillator = new FakeOscillatorNode()
    this.oscillators.push(oscillator)
    return oscillator
  }

  createGain(): FakeGainNode {
    return new FakeGainNode()
  }
}

function createService(context: FakeAudioContext | null): RingtoneService {
  return new RingtoneService({
    audioContextFactory: () => context as unknown as AudioContext | null,
  })
}

describe('RingtoneService', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('禁用时不创建振荡器', () => {
    const context = new FakeAudioContext()
    const service = createService(context)

    service.setEnabled(false)
    service.play('incoming')

    expect(context.oscillators).toHaveLength(0)
    expect(service.isPlaying()).toBe(false)
  })

  it('来电按图案播放并循环', () => {
    const context = new FakeAudioContext()
    const service = createService(context)

    service.play('incoming')

    expect(service.isPlaying()).toBe(true)
    expect(service.getKind()).toBe('incoming')
    expect(context.oscillators).toHaveLength(2)

    vi.advanceTimersByTime(2000)
    expect(context.oscillators).toHaveLength(4)
  })

  it('同类型重复 play 幂等', () => {
    const context = new FakeAudioContext()
    const service = createService(context)

    service.play('incoming')
    service.play('incoming')

    expect(context.oscillators).toHaveLength(2)
  })

  it('切换到去电会先停止上一段', () => {
    const context = new FakeAudioContext()
    const service = createService(context)

    service.play('incoming')
    service.play('outgoing')

    expect(service.getKind()).toBe('outgoing')
    expect(context.oscillators).toHaveLength(3)

    vi.advanceTimersByTime(2000)
    expect(context.oscillators).toHaveLength(3)

    vi.advanceTimersByTime(2000)
    expect(context.oscillators).toHaveLength(4)
  })

  it('stop 清理定时器与状态', () => {
    const context = new FakeAudioContext()
    const service = createService(context)

    service.play('incoming')
    service.stop()

    expect(service.isPlaying()).toBe(false)
    expect(service.getKind()).toBeNull()

    vi.advanceTimersByTime(4000)
    expect(context.oscillators).toHaveLength(2)
  })

  it('无 AudioContext 时记录错误且不进入播放态', () => {
    const service = createService(null)

    service.play('incoming')

    expect(service.isPlaying()).toBe(false)
    expect(service.getKind()).toBeNull()
    expect(service.getLastError()).toBe('AudioContext 不可用')
  })

  it('resume 恢复 suspended 上下文', async () => {
    const context = new FakeAudioContext()
    context.state = 'suspended'
    const service = createService(context)

    service.play('incoming')
    await expect(service.resume()).resolves.toBe(true)
    expect(context.resume).toHaveBeenCalledTimes(1)
  })
})
