/**
 * WebRtcService 发布时序保护测试
 *
 * core 的 shouldJoinRtc / shouldPublishTracks 是并发触发的，服务必须等 join 真正完成后再 publish，
 * 否则声网会抛 AgoraRTCError INVALID_OPERATION: Can't publish stream, haven't joined yet。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const createClientMock = vi.fn()

vi.mock('agora-rtc-sdk-ng', () => {
  const api = {
    createClient: (...args: unknown[]) => createClientMock(...args),
    createMicrophoneAudioTrack: vi.fn(),
    createCameraVideoTrack: vi.fn(),
    getCameras: vi.fn(async () => []),
    getMicrophones: vi.fn(async () => []),
  }
  return { default: api, ...api }
})

import { WebRtcService } from './WebRtcService'
import AgoraRTC from 'agora-rtc-sdk-ng'

function createJoinedClient() {
  const client = {
    join: vi.fn(async () => {}),
    leave: vi.fn(async () => {}),
    publish: vi.fn(async () => {}),
    unpublish: vi.fn(async () => {}),
    subscribe: vi.fn(async () => {}),
    setClientRole: vi.fn(async () => {}),
    on: vi.fn(),
    off: vi.fn(),
    removeAllListeners: vi.fn(),
    remoteUsers: [] as any[],
  }
  return client
}

function createFakeCameraTrack(id: string) {
  const mediaStreamTrack = { id, readyState: 'live' as MediaStreamTrackState }
  const track = {
    id,
    getMediaStreamTrack: () => mediaStreamTrack,
    setEnabled: vi.fn(async (enabled: boolean) => {
      // 模拟声网行为：关闭时终结底层 MediaStreamTrack
      if (!enabled) mediaStreamTrack.readyState = 'ended'
    }),
    close: vi.fn(),
    getCurrentFrameData: () => null,
  }
  return { track, mediaStreamTrack }
}

function createFakeClient() {
  let resolveJoin: () => void = () => {}
  let joinedAtAgora = false

  const client = {
    join: vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveJoin = () => {
            joinedAtAgora = true
            resolve()
          }
        })
    ),
    leave: vi.fn(async () => {
      joinedAtAgora = false
    }),
    publish: vi.fn(async () => {
      if (!joinedAtAgora) {
        const error = new Error("Can't publish stream, haven't joined yet!")
        error.name = 'AgoraRTCError'
        throw error
      }
    }),
    setClientRole: vi.fn(async () => {}),
    on: vi.fn(),
    off: vi.fn(),
    removeAllListeners: vi.fn(),
  }

  return { client, resolveJoin: () => resolveJoin() }
}

describe('WebRtcService 发布时序', () => {
  beforeEach(() => {
    createClientMock.mockReset()
  })

  it('join 在途时 publish 会等待 join 完成后再发布', async () => {
    const { client, resolveJoin } = createFakeClient()
    createClientMock.mockReturnValue(client)

    const service = new WebRtcService({ appId: 'test-app' })
    const track = { id: 'fake-audio-track' }

    const joinPromise = service.joinChannel({
      channel: 'channel-1',
      token: 'token-1',
      uid: 123,
    })
    const publishPromise = service.publishTracks([track as never])

    // 等 join 真正发起后再放行，避免在 join() 被调用前调用 resolveJoin（noop）
    await vi.waitFor(() => expect(client.join).toHaveBeenCalledTimes(1))
    expect(client.publish).not.toHaveBeenCalled()

    resolveJoin()
    await joinPromise
    await publishPromise

    expect(client.publish).toHaveBeenCalledTimes(1)
    expect(client.publish).toHaveBeenCalledWith([track])

    service.stopMediaInputMonitor()
    await service.leaveChannel()
  })

  it('从未加入频道时 publish 直接跳过，不抛错', async () => {
    const { client } = createFakeClient()
    createClientMock.mockReturnValue(client)

    const service = new WebRtcService({ appId: 'test-app' })

    await expect(service.publishTracks([{ id: 'fake-audio-track' } as never])).resolves.toBe(false)
    expect(client.publish).not.toHaveBeenCalled()
  })

  it('join 失败后 publish 跳过，不把失败伪装成成功发布', async () => {
    const { client } = createFakeClient()
    client.join.mockImplementation(async () => {
      throw new Error('join failed')
    })
    createClientMock.mockReturnValue(client)

    const service = new WebRtcService({ appId: 'test-app' })

    await expect(
      service.joinChannel({ channel: 'channel-1', token: 'token-1', uid: 123 })
    ).rejects.toThrow('join failed')
    await expect(service.publishTracks([{ id: 'fake-audio-track' } as never])).resolves.toBe(false)
    expect(client.publish).not.toHaveBeenCalled()
  })

  it('关闭摄像头销毁轨道后，重新开启会先取消发布旧轨再发布新轨', async () => {
    // ensureVideoTrack 会用 MediaStream 包装底层轨，node 环境补一个最小实现
    const originalMediaStream = globalThis.MediaStream
    ;(globalThis as any).MediaStream = class {
      constructor(public tracks: unknown[]) {}
      getTracks() {
        return this.tracks
      }
    }

    try {
      const client = createJoinedClient()
      createClientMock.mockReturnValue(client)

      const first = createFakeCameraTrack('video-1')
      const second = createFakeCameraTrack('video-2')
      const createCamera = (AgoraRTC as any).createCameraVideoTrack as ReturnType<typeof vi.fn>
      createCamera.mockResolvedValueOnce(first.track).mockResolvedValueOnce(second.track)

      const service = new WebRtcService({ appId: 'test-app' })
      await service.joinChannel({ channel: 'channel-1', token: 'token-1', uid: 123 })
      await service.setVideoEnabled(true)
      expect(client.publish).toHaveBeenNthCalledWith(1, first.track)

      // 关闭：底层 track 被声网终结，服务应取消发布并销毁旧轨
      await service.setVideoEnabled(false)
      expect(client.unpublish).toHaveBeenCalledWith(first.track)
      expect(first.track.close).toHaveBeenCalled()

      // 重新开启：必须发布新轨，不能被“旧视频轨仍在发布中”卡住
      await service.setVideoEnabled(true)
      expect(client.publish).toHaveBeenNthCalledWith(2, second.track)
      expect(service.isVideoEnabled()).toBe(true)

      service.stopMediaInputMonitor()
      await service.leaveChannel()
    } finally {
      ;(globalThis as any).MediaStream = originalMediaStream
    }
  })

  it('leave 会等待在途建轨结束并关闭新轨，避免挂断后摄像头常亮', async () => {
    const originalMediaStream = globalThis.MediaStream
    ;(globalThis as any).MediaStream = class {
      constructor(public tracks: unknown[]) {}
      getTracks() {
        return this.tracks
      }
    }

    try {
      const client = createJoinedClient()
      createClientMock.mockReturnValue(client)

      let releaseCreate: (track: unknown) => void = () => {}
      const createCamera = (AgoraRTC as any).createCameraVideoTrack as ReturnType<typeof vi.fn>
      createCamera.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            releaseCreate = resolve
          })
      )

      const service = new WebRtcService({ appId: 'test-app' })
      const togglePromise = service.setVideoEnabled(true)
      const leavePromise = service.leaveChannel()

      // 建轨任务在微任务中才真正开始，等它发起后再放行
      await vi.waitFor(() => expect(createCamera).toHaveBeenCalled())

      // leave 必须等在途建轨结束，不能先关闭再让建轨把新轨写回来
      const { track } = createFakeCameraTrack('video-late')
      releaseCreate(track)
      await Promise.all([togglePromise, leavePromise])

      expect(track.close).toHaveBeenCalled()
      expect(service.getLocalVideoTrack()).toBeNull()
    } finally {
      ;(globalThis as any).MediaStream = originalMediaStream
    }
  })

  it('join 后补发布响铃期间创建但未发布的轨道', async () => {
    const originalMediaStream = globalThis.MediaStream
    ;(globalThis as any).MediaStream = class {
      constructor(public tracks: unknown[]) {}
      getTracks() {
        return this.tracks
      }
    }

    try {
      const client = createJoinedClient()
      createClientMock.mockReturnValue(client)

      const { track } = createFakeCameraTrack('video-early')
      const createCamera = (AgoraRTC as any).createCameraVideoTrack as ReturnType<typeof vi.fn>
      createCamera.mockResolvedValueOnce(track)

      const service = new WebRtcService({ appId: 'test-app' })
      // 未入会：只建轨不发布
      await service.setVideoEnabled(true)
      expect(client.publish).not.toHaveBeenCalled()

      await service.joinChannel({ channel: 'channel-1', token: 'token-1', uid: 123 })
      expect(client.publish).toHaveBeenCalledWith([track])

      service.stopMediaInputMonitor()
      await service.leaveChannel()
    } finally {
      ;(globalThis as any).MediaStream = originalMediaStream
    }
  })

  it('并发 join 串行执行，被取代的请求不会真正入会', async () => {
    const client = createJoinedClient()
    createClientMock.mockReturnValue(client)

    const service = new WebRtcService({ appId: 'test-app' })
    const first = service.joinChannel({ channel: 'channel-1', token: 'token-1', uid: 123 })
    const second = service.joinChannel({ channel: 'channel-2', token: 'token-1', uid: 123 })

    await Promise.allSettled([first, second])

    expect(client.join).toHaveBeenCalledTimes(1)
    expect(client.join).toHaveBeenCalledWith('test-app', 'channel-2', 'token-1', 123)

    service.stopMediaInputMonitor()
    await service.leaveChannel()
  })

  it('语音入房、周期检测和设备刷新均跳过摄像头，开启视频后才检测', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('MediaStream', class {})
    createClientMock.mockReturnValue(createJoinedClient())
    vi.mocked(AgoraRTC.getCameras).mockClear()
    vi.mocked(AgoraRTC.getMicrophones).mockClear()
    const service = new WebRtcService({ appId: 'test-app' })
    const status = vi.fn()
    service.subscribeMediaInputStatus(status)
    try {
      await service.joinChannel({ channel: 'voice', token: 'token', uid: 123 })
      await vi.advanceTimersByTimeAsync(5000)
      expect(AgoraRTC.getMicrophones).toHaveBeenCalledTimes(2)
      expect(status).toHaveBeenLastCalledWith(expect.objectContaining({ hasCamera: null }))
      await expect(service.getDevices()).resolves.toMatchObject({ cameras: [] })
      expect(AgoraRTC.getMicrophones).toHaveBeenLastCalledWith(true)
      expect(AgoraRTC.getCameras).not.toHaveBeenCalled()

      vi.mocked(AgoraRTC.createCameraVideoTrack).mockResolvedValueOnce(createFakeCameraTrack('cam').track as never)
      await service.setVideoEnabled(true)
      await vi.advanceTimersByTimeAsync(5000)
      expect(AgoraRTC.getCameras).toHaveBeenCalledWith(true)
      await service.setVideoEnabled(false)
      await vi.advanceTimersByTimeAsync(5000)
      expect(AgoraRTC.getCameras).toHaveBeenCalledTimes(1)
      expect(status).toHaveBeenLastCalledWith(expect.objectContaining({ hasCamera: null }))
    } finally {
      vi.useRealTimers()
      vi.unstubAllGlobals()
      await service.leaveChannel()
    }
  })

  it('getDevices 返回规范化后的摄像头/麦克风列表', async () => {
    ;(AgoraRTC as any).getCameras.mockResolvedValueOnce([
      { deviceId: 'cam-1', label: 'FaceTime 摄像头' },
    ])
    ;(AgoraRTC as any).getMicrophones.mockResolvedValueOnce([
      { deviceId: 'mic-1', label: '内置麦克风' },
    ])

    const service = new WebRtcService({ appId: 'test-app' })
    await expect(service.getDevices()).resolves.toEqual({
      cameras: [{ deviceId: 'cam-1', label: 'FaceTime 摄像头', kind: 'videoinput' }],
      microphones: [{ deviceId: 'mic-1', label: '内置麦克风', kind: 'audioinput' }],
    })
  })

  it('user-published(audio) 在订阅完成后再播放，避免 UI 抢跑时听不到声音', async () => {
    const client = createJoinedClient()
    let resolveSubscribe: () => void = () => {}
    const audioMediaStreamTrack = { id: 'remote-audio', readyState: 'live' as MediaStreamTrackState }
    const remoteAudioTrack = {
      getMediaStreamTrack: () => audioMediaStreamTrack,
      play: vi.fn(),
      stop: vi.fn(),
    }
    const remoteUser: any = { uid: '1001', audioTrack: null }
    client.remoteUsers.push(remoteUser)
    client.subscribe.mockImplementation(async () => {
      await new Promise<void>((resolve) => {
        resolveSubscribe = resolve
      })
      // 声网契约：subscribe resolve 后 remoteUser.audioTrack 才可用
      remoteUser.audioTrack = remoteAudioTrack
    })
    createClientMock.mockReturnValue(client)

    const service = new WebRtcService({ appId: 'test-app' })
    const playSpy = vi.spyOn(service, 'playRemoteAudio').mockResolvedValue(undefined)
    await service.joinChannel({ channel: 'channel-1', token: 'token-1', uid: 123 })

    const handler = client.on.mock.calls.find(([name]) => name === 'user-published')?.[1] as any
    const publishTask = handler(remoteUser, 'audio')

    // 订阅未完成时不能播放（此时取不到音频轨）
    await Promise.resolve()
    expect(playSpy).not.toHaveBeenCalled()

    resolveSubscribe()
    await publishTask
    expect(playSpy).toHaveBeenCalledWith('1001')

    service.stopMediaInputMonitor()
    await service.leaveChannel()
  })

  it('replaceClient 空闲时立即替换并重新绑定事件', async () => {
    const first = createJoinedClient()
    createClientMock.mockReturnValue(first)

    const service = new WebRtcService({ appId: 'test-app' })
    await service.initialize()

    const second = createJoinedClient()
    await service.replaceClient(second as any)

    expect(first.removeAllListeners).toHaveBeenCalled()
    expect(second.setClientRole).toHaveBeenCalledWith('host')
    expect(second.on).toHaveBeenCalled()
    expect(service.getClient()).toBe(second)

    await service.destroy()
  })

  it('replaceClient 通话中挂起，挂断后才替换', async () => {
    const first = createJoinedClient()
    createClientMock.mockReturnValue(first)

    const service = new WebRtcService({ appId: 'test-app' })
    await service.joinChannel({ channel: 'channel-1', token: 'token-1', uid: 123 })

    const second = createJoinedClient()
    await service.replaceClient(second as any)
    expect(service.getClient()).toBe(first)

    await service.leaveChannel()
    expect(service.getClient()).toBe(second)

    await service.destroy()
  })

  it('远端 mute-audio/unmute-audio 映射为音频发布状态事件', async () => {
    const client = createJoinedClient()
    createClientMock.mockReturnValue(client)

    const service = new WebRtcService({ appId: 'test-app' })
    const events: Array<{ type: string; uid: string | number; mediaType: string }> = []
    service.subscribeRemoteEvents((event) => events.push(event as never))

    // 事件 handler 在入会时绑定到 Agora client
    await service.joinChannel({ channel: 'channel-1', token: 'token-1', uid: 123 })
    const handler = client.on.mock.calls.find(([name]) => name === 'user-info-updated')?.[1] as any
    expect(handler).toBeTypeOf('function')
    handler('1001', 'mute-audio')
    handler('1001', 'unmute-audio')
    handler('1001', 'mute-video')

    expect(events).toEqual([
      { type: 'userUnpublished', uid: '1001', mediaType: 'audio' },
      { type: 'userPublished', uid: '1001', mediaType: 'audio' },
      { type: 'userUnpublished', uid: '1001', mediaType: 'video' },
    ])

    service.stopMediaInputMonitor()
    await service.leaveChannel()
  })

  it('destroy 后解绑远端事件订阅并复位连接状态', async () => {
    const client = createJoinedClient()
    createClientMock.mockReturnValue(client)

    const service = new WebRtcService({ appId: 'test-app' })
    const events: unknown[] = []
    service.subscribeRemoteEvents((event) => events.push(event))
    await service.joinChannel({ channel: 'channel-1', token: 'token-1', uid: 123 })

    await service.destroy()

    // destroy 后即使旧 handler 被调用，也不应再通知订阅方
    const userJoined = client.on.mock.calls.find(([name]) => name === 'user-joined')?.[1] as any
    userJoined?.({ uid: '1002' })

    expect(events).toHaveLength(0)
    expect(service.getIsJoined()).toBe(false)
    expect(service.getClient()).toBeNull()
  })

  it('设备切换失败会回滚到原设备并抛出原始错误', async () => {
    const originalMediaStream = globalThis.MediaStream
    ;(globalThis as any).MediaStream = class {
      constructor(public tracks: unknown[]) {}
      getTracks() {
        return this.tracks
      }
    }

    try {
      const client = createJoinedClient()
      createClientMock.mockReturnValue(client)

      const mediaStreamTrack = {
        id: 'video-switch',
        readyState: 'live' as MediaStreamTrackState,
        getSettings: () => ({ deviceId: 'camera-1' }),
      }
      const track = {
        id: 'video-switch',
        getMediaStreamTrack: () => mediaStreamTrack,
        setEnabled: vi.fn(async () => {}),
        close: vi.fn(),
        getCurrentFrameData: () => null,
        setDevice: vi.fn(async (deviceId: string) => {
          if (deviceId === 'camera-bad') throw new Error('device unavailable')
        }),
      }
      const createCamera = (AgoraRTC as any).createCameraVideoTrack as ReturnType<typeof vi.fn>
      createCamera.mockResolvedValueOnce(track)

      const service = new WebRtcService({ appId: 'test-app' })
      await service.joinChannel({ channel: 'channel-1', token: 'token-1', uid: 123 })
      await service.setVideoEnabled(true)

      await expect(service.switchCamera('camera-bad')).rejects.toThrow('device unavailable')
      // 失败后必须尝试切回原设备
      expect(track.setDevice.mock.calls.map(([id]) => id)).toEqual(['camera-bad', 'camera-1'])

      service.stopMediaInputMonitor()
      await service.leaveChannel()
    } finally {
      ;(globalThis as any).MediaStream = originalMediaStream
    }
  })
})
