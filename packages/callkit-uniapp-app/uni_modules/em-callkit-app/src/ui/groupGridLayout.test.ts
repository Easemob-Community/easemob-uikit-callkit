import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGroupMeasurements, createGridMeasure, groupGridLayout } from './groupGridLayout'

describe('group video viewport', () => {
  it.each([
    [3, 2, 162, 216, 108, 224],
    [4, 2, 162, 216, 193, 224],
    [5, 3, 120, 160, 193, 224],
    [6, 3, 120, 160, 257, 224],
    [9, 3, 106, 141, 250, 298]
  ])('centers %i members within the padded viewport', (count, columns, width, height, x, y) => {
    const layout = groupGridLayout(402, 456, count, columns, 3 / 4, 8)!
    expect(layout.gridStyle).toEqual({ width: '378px', height: '440px' })
    expect(layout.cardWidth).toBe(width)
    expect(layout.cardHeight).toBe(height)
    expect(layout.positions[count - 1]).toEqual({ left: x + 'px', top: y + 'px' })
    layout.positions.forEach(({ left, top }, i) => {
      expect(parseInt(left) + width).toBeLessThanOrEqual(378)
      expect(parseInt(top) + height).toBeLessThanOrEqual(440)
      if (i % columns) expect(parseInt(left) - parseInt(layout.positions[i - 1].left)).toBe(width + 8)
    })
  })

  it('keeps a custom landscape ratio and scrolls to the last row without a trailing gap', () => {
    const layout = groupGridLayout(344, 150, 23, 3, 16 / 9, 8)!
    expect(layout.cardWidth).toBe(101)
    expect(layout.cardHeight).toBe(56)
    expect(layout.positions[22]).toEqual({ left: '164px', top: '448px' })
    expect(layout.gridStyle.height).toBe('504px')
    expect(layout.metrics.avatar.size + 13 + 16).toBeLessThanOrEqual(layout.cardHeight)
    expect(layout.metrics.avatar.size).toBeGreaterThan(0)
    expect(layout.metrics.compact).toBe(true)
    const wide = groupGridLayout(424, 150, 23, 3, 16 / 9, 8)!
    expect([wide.cardWidth, wide.cardHeight]).toEqual([114, 64])
    expect(groupGridLayout(144, 150, 23, 3, 3 / 4, 8)?.cardWidth).toBe(34)
  })

  it('falls back until a valid measurement is available', () => {
    for (const size of [0, -1, 16, NaN, Infinity]) {
      expect(groupGridLayout(402, size, 3, 2, 0.75, 8)).toBeNull()
    }
  })

  it('coalesces updates and ignores callbacks after resizing or unmounting', () => {
    const queue: Array<() => void> = []
    const callbacks: Array<(w: number, h: number) => void> = []
    const apply = vi.fn()
    const measure = createGridMeasure(fn => queue.push(fn), done => callbacks.push(done), apply)
    measure.schedule()
    measure.schedule()
    queue.splice(0).forEach(fn => fn())
    expect(callbacks).toHaveLength(1)
    measure.schedule()
    queue.shift()!()
    callbacks[1](402, 456)
    callbacks[0](456, 402)
    measure.cancel()
    callbacks[1](456, 402)
    expect(apply.mock.calls).toEqual([[402, 456]])
  })
})

describe('native group layout measurements', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('times out a missing callback, retries errors and rejects the late first response', () => {
    vi.useFakeTimers()
    const apply = vi.fn()
    const read = vi.fn((_done: (w: number, h: number) => void) => {})
      .mockImplementationOnce(() => {})
      .mockImplementationOnce(() => { throw new Error('not ready') })
      .mockImplementationOnce(done => done(0, 0))
      .mockImplementationOnce(done => done(402, 456))
    const measure = createGridMeasure(fn => fn(), read, apply)
    measure.schedule()
    vi.advanceTimersByTime(800)
    read.mock.calls[0][0](100, 100)
    expect(apply.mock.calls).toEqual([[402, 456]])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('invalidates stale dimensions once and recovers after the renderer is ready', () => {
    vi.useFakeTimers()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const apply = vi.fn()
    let ready = true
    const monitor = createGroupMeasurements(fn => fn(), (_, done) => {
      if (ready) done(402, 456)
    }, apply, vi.fn())
    monitor.update(true, false)
    ready = false
    vi.advanceTimersByTime(5500)
    expect(apply).toHaveBeenLastCalledWith(0, 0)
    expect(warn).toHaveBeenCalledTimes(1)
    ready = true
    vi.advanceTimersByTime(500)
    expect(apply).toHaveBeenLastCalledWith(402, 456)
    monitor.stop()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('recovers after a failed query even when the observer emits no further events', () => {
    vi.useFakeTimers()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const apply = vi.fn()
    let ready = false
    const monitor = createGroupMeasurements(fn => fn(), (_, done) => {
      if (ready) done(402, 456)
    }, apply, vi.fn())
    monitor.update(true, false, () => () => {})
    vi.advanceTimersByTime(1500)
    expect(apply).toHaveBeenCalledWith(0, 0)
    ready = true
    vi.advanceTimersByTime(2000)
    expect(apply).toHaveBeenLastCalledWith(402, 456)
    monitor.stop()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('remeasures the actual viewport on expansion and restore in Vapor', () => {
    let width = 360
    const apply = vi.fn()
    const read = vi.fn((target: string, done: (w: number, h: number) => void) => {
      expect(target).toBe('grid')
      done(width, 450)
    })
    const monitor = createGroupMeasurements(fn => fn(), read, apply)
    const observe = () => () => {}
    monitor.update(true, false, observe)
    monitor.update(true, true, observe)
    width = 402
    monitor.update(true, false, observe)
    expect(apply.mock.calls).toEqual([[360, 450], [360, 450], [402, 450]])
    monitor.stop()
  })

  it('observes slot changes without polling and disconnects on switching to audio', () => {
    vi.useFakeTimers()
    let notify = () => {}
    const disconnect = vi.fn()
    const observe = vi.fn(fn => { notify = fn; return disconnect })
    const apply = vi.fn()
    const controls = vi.fn()
    let height = 456
    const monitor = createGroupMeasurements(fn => fn(), (target, done) => {
      done(402, target === 'grid' ? height : 220)
    }, apply, controls)
    monitor.update(true, false, observe)
    height = 396
    notify()
    expect(apply).toHaveBeenLastCalledWith(402, 396)
    monitor.update(true, true, observe)
    expect(controls).toHaveBeenCalledWith(220)
    expect(observe).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
    monitor.update(false, false)
    notify()
    expect(disconnect).toHaveBeenCalledOnce()
    expect(apply).toHaveBeenCalledTimes(2)
  })
})
