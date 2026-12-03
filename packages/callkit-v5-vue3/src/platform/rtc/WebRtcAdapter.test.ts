import { describe, it, expect, vi, beforeEach } from 'vitest'
import { WebRtcAdapter, CallKitRtcCancelledError } from './WebRtcAdapter'
import type { RtcReport } from '@easemob-community/callkit-core-v5'

function createMockService() {
  const audioTrack = { getMediaStreamTrack: () => ({ readyState: 'live' }) }
  const videoTrack = { getMediaStreamTrack: () => ({ readyState: 'live' }) }
  return {
    setEventHandlers: vi.fn(),
    joinChannel: vi.fn(async () => undefined),
    leaveChannel: vi.fn(async () => undefined),
    createAudioTrack: vi.fn(async () => audioTrack),
    createVideoTrack: vi.fn(async () => videoTrack),
    publishTracks: vi.fn(async () => true),
    unpublishTracks: vi.fn(async () => undefined),
    getLocalAudioTrack: vi.fn(() => audioTrack),
    getLocalVideoTrack: vi.fn(() => videoTrack),
    getClient: vi.fn(() => ({ remoteUsers: [], subscribe: vi.fn() })),
    setAudioEnabled: vi.fn(async () => undefined),
    setVideoEnabled: vi.fn(async () => undefined),
    isAudioEnabled: vi.fn(() => true),
    isVideoEnabled: vi.fn(() => true),
    switchCamera: vi.fn(async () => undefined),
    switchMicrophone: vi.fn(async () => undefined),
    audioTrack,
    videoTrack,
  }
}

describe('WebRtcAdapter', () => {
  let service: any
  let reports: RtcReport[]

  beforeEach(() => {
    service = createMockService()
    reports = []
  })

  function createAdapter() {
    return new WebRtcAdapter({
      service: service as any,
      onReport: (r) => reports.push(r),
    })
  }

  it('joinChannel 校验 uid 并回报 rtcJoined', async () => {
    const adapter = createAdapter()
    await expect(
      adapter.joinChannel({ channel: 'c1', token: 't1', uid: 0 })
    ).rejects.toThrow(/uid/)
    expect(service.joinChannel).not.toHaveBeenCalled()

    await adapter.joinChannel({ channel: 'c1', token: 't1', uid: 123 })
    expect(service.joinChannel).toHaveBeenCalledWith({
      channel: 'c1',
      token: 't1',
      uid: 123,
      appId: undefined,
    })
    expect(reports.some((r) => r.type === 'rtcJoined')).toBe(true)
  })

  it('publishLocalTracks 幂等：重复调用不重复建轨/发布', async () => {
    const adapter = createAdapter()
    await adapter.joinChannel({ channel: 'c1', token: 't1', uid: 123 })

    await adapter.publishLocalTracks(['audio', 'video'])
    await adapter.publishLocalTracks(['audio', 'video'])

    expect(service.createAudioTrack).toHaveBeenCalledTimes(1)
    expect(service.createVideoTrack).toHaveBeenCalledTimes(1)
    expect(service.publishTracks).toHaveBeenCalledTimes(1)
  })

  it('服务未真正发布时不标记为已发布，后续调用仍会重试发布', async () => {
    service.publishTracks.mockResolvedValueOnce(false)
    const adapter = createAdapter()
    await adapter.joinChannel({ channel: 'c1', token: 't1', uid: 123 })

    await adapter.publishLocalTracks(['audio'])
    // 未被标记已发布：再次调用仍会尝试发布
    await adapter.publishLocalTracks(['audio'])

    expect(service.publishTracks).toHaveBeenCalledTimes(2)
    expect(service.createAudioTrack).toHaveBeenCalledTimes(2)
  })

  it('leaveChannel 重复调用安全', async () => {
    const adapter = createAdapter()
    await adapter.joinChannel({ channel: 'c1', token: 't1', uid: 123 })
    await adapter.leaveChannel()
    await expect(adapter.leaveChannel()).resolves.toBeUndefined()
    expect(service.leaveChannel).toHaveBeenCalledTimes(2)
  })

  it('旧代际的 join 完成后抛出取消错误', async () => {
    let releaseFirst: any = null
    service.joinChannel = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          releaseFirst = resolve
        })
    )

    const adapter = createAdapter()
    const first = adapter.joinChannel({ channel: 'c1', token: 't1', uid: 1 })

    // 第二次 join 使第一次的代际过期
    service.joinChannel = vi.fn(async () => undefined)
    await adapter.joinChannel({ channel: 'c2', token: 't2', uid: 2 })

    releaseFirst?.()
    await expect(first).rejects.toBeInstanceOf(CallKitRtcCancelledError)
  })

  it('旧频道 UID 异步解析完成后不再上报，也不污染新通话映射', async () => {
    let resolveOld!: (value: string) => void
    const resolveUserId = vi.fn((uid: string | number) => {
      if (uid === 9) return new Promise<string>((resolve) => { resolveOld = resolve })
      return `user_${uid}`
    })
    const adapter = new WebRtcAdapter({ service: service as any, onReport: (r) => reports.push(r), resolveUserId })
    const handlers = service.setEventHandlers.mock.calls[0][0]

    await adapter.joinChannel({ channel: 'old', token: 't1', uid: 1 })
    handlers.onUserJoined({ uid: 9 })
    await adapter.joinChannel({ channel: 'new', token: 't2', uid: 2 })
    resolveOld('old_user')
    await Promise.resolve()
    await Promise.resolve()

    expect(reports.some((r) => r.type === 'userJoined' && r.payload.userId === 'old_user')).toBe(false)

    handlers.onUserJoined({ uid: 10 })
    await Promise.resolve()
    await Promise.resolve()
    expect(reports.some((r) => r.type === 'userJoined' && r.payload.userId === 'user_10')).toBe(true)
  })

  it('setAudioEnabled 实际状态与目标不一致时抛错（供 core 回滚）', async () => {
    const adapter = createAdapter()
    await adapter.joinChannel({ channel: 'c1', token: 't1', uid: 123 })

    service.setAudioEnabled = vi.fn(async () => undefined)
    service.isAudioEnabled = vi.fn(() => true)

    await expect(adapter.setAudioEnabled(false)).rejects.toThrow(/不一致/)
  })
})
