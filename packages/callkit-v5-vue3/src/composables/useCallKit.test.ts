import { afterEach, describe, expect, it, vi } from 'vitest'
import { CALL_STATUS, CALL_TYPE, type CallKitEvent } from '@easemob-community/callkit-core-v5'
import { WebRtcService } from '../platform/rtc/WebRtcService'
import { useMediaDevices } from './useMediaDevices'
import { useCallKit } from './useCallKit'
import { useCallKitCore } from './useCallKitCore'
import { useChatClientStore } from '../store/chatClient'
import { useSingleCallStore } from '../store/singleCall'
import { useGroupCallStore } from '../store/groupCall'
import { useGlobalCallStore } from '../store/globalCall'

vi.mock('agora-rtc-sdk-ng', () => ({ default: {} }))

function attachStub(opts: {
  singleState?: Record<string, any> | null
  groupSession?: Record<string, any> | null
  groupParticipants?: any[]
  rtcService?: WebRtcService
}): (event: Record<string, any>) => void {
  let handler: ((event: CallKitEvent) => void) | null = null
  const core = {
    onEvent: vi.fn((next: (event: CallKitEvent) => void) => {
      handler = next
      return () => {
        if (handler === next) handler = null
      }
    }),
    getSingleCallState: () => opts.singleState ?? null,
    getGroupCallSession: () => opts.groupSession ?? null,
    getGroupCallParticipants: () => opts.groupParticipants ?? [],
    toggleAudio: vi.fn(),
    toggleVideo: vi.fn(),
    hangup: vi.fn(async () => undefined),
  }
  useCallKitCore().attach({ core, imAdapter: {}, updateClient: vi.fn(), dispose: vi.fn() } as any, opts.rtcService)
  return (event: Record<string, any>) => handler?.(event as CallKitEvent)
}

afterEach(() => {
  useCallKitCore().detach()
  useChatClientStore().destroy()
  useSingleCallStore().reset()
  useGroupCallStore().reset()
  useGlobalCallStore().reset()
})

describe('useCallKit.getState', () => {
  it('单聊：返回对端、媒体状态与时长', () => {
    useChatClientStore().setClient({ user: 'me' } as any)
    attachStub({
      singleState: {
        status: CALL_STATUS.IN_CALL,
        callId: 'call-1',
        type: CALL_TYPE.VIDEO_1V1,
        callerUserId: 'me',
        calleeUserId: 'peer',
        callerDevId: 'dev-me',
        calleeDevId: 'dev-peer',
        audioEnabled: true,
        videoEnabled: false,
        startTime: Date.now(),
      },
    })
    useSingleCallStore().setDuration(12)

    expect(useCallKit().getState()).toMatchObject({
      isGroup: false,
      isInCall: true,
      status: CALL_STATUS.IN_CALL,
      callId: 'call-1',
      callType: 'video',
      peerUserId: 'peer',
      groupId: '',
      audioEnabled: true,
      videoEnabled: false,
      duration: 12,
    })
  })

  it('群聊：返回群会话与本地成员媒体状态', () => {
    const emit = attachStub({
      groupSession: {
        sessionId: 's-1',
        callId: 'gcall-1',
        groupId: 'g-1',
        groupName: '测试群',
        callType: 'audio',
        status: 'inCall',
        callerUserId: 'me',
        startTime: Date.now(),
      },
      groupParticipants: [
        {
          userId: 'me',
          nickname: '我',
          state: 'joinedRtc',
          isLocal: true,
          isMuted: true,
          isCameraOn: false,
          isSpeaking: false,
        },
      ],
    })
    emit({ type: 'callDurationUpdated', payload: { duration: 8000 } })

    expect(useCallKit().getState()).toMatchObject({
      isGroup: true,
      isInCall: true,
      status: CALL_STATUS.IN_CALL,
      callId: 's-1',
      callType: 'audio',
      peerUserId: '',
      groupId: 'g-1',
      audioEnabled: false,
      videoEnabled: false,
      duration: 8,
    })
  })

  it('空闲：返回 IDLE 快照', () => {
    attachStub({})

    expect(useCallKit().getState()).toMatchObject({
      isGroup: false,
      isInCall: false,
      status: CALL_STATUS.IDLE,
      callId: '',
      groupId: '',
    })
  })
})

describe('useCallKit 设备 API', () => {
  it.each([
    { singleState: { callId: 'voice', status: CALL_STATUS.IN_CALL, type: CALL_TYPE.AUDIO_1V1 } },
    { groupSession: { sessionId: 'group', groupId: 'g', callType: 'audio', status: 'inCall' } },
  ])('语音通话入房前，公开 API 和设备选择器都只获取麦克风 %o', async (state) => {
    const rtcService = new WebRtcService({ appId: 'test-app' })
    const devices = vi.spyOn(rtcService, 'getDevices').mockResolvedValue({ cameras: [], microphones: [] })
    attachStub({ ...state, rtcService })
    await useCallKit().getDevices()
    await useMediaDevices().refresh()
    expect(devices.mock.calls).toEqual([[false], [false]])
  })

  it('getDevices/switchCamera/switchMicrophone 透传到 RTC 服务', async () => {
    const rtcService = {
      getDevices: vi.fn(async () => ({
        cameras: [{ deviceId: 'cam-1', label: '摄像头 1', kind: 'videoinput' }],
        microphones: [{ deviceId: 'mic-1', label: '麦克风 1', kind: 'audioinput' }],
      })),
      switchCamera: vi.fn(async () => undefined),
      switchMicrophone: vi.fn(async () => undefined),
      // attach 时会订阅媒体状态，提供最小实现
      subscribeAudioEnabledChange: vi.fn(() => () => {}),
      subscribeVideoEnabledChange: vi.fn(() => () => {}),
      subscribeLocalStreamChange: vi.fn(() => () => {}),
      subscribeMediaInputStatus: vi.fn(() => () => {}),
      subscribeAutoplayStatus: vi.fn(() => () => {}),
      getAutoplayStatus: () => ({ blocked: false }),
      getLocalVideoStream: () => null,
      isAudioEnabled: () => true,
      isVideoEnabled: () => false,
    }
    const core = {
      onEvent: vi.fn(() => () => {}),
      getSingleCallState: () => null,
      getGroupCallSession: () => null,
      getGroupCallParticipants: () => [],
    }
    useCallKitCore().attach(
      { core, imAdapter: {}, updateClient: vi.fn(), dispose: vi.fn() } as any,
      rtcService as any
    )

    const kit = useCallKit()
    await expect(kit.getDevices()).resolves.toMatchObject({
      cameras: [{ deviceId: 'cam-1' }],
      microphones: [{ deviceId: 'mic-1' }],
    })

    await kit.switchCamera('cam-2')
    await kit.switchMicrophone('mic-2')

    expect(rtcService.switchCamera).toHaveBeenCalledWith('cam-2')
    expect(rtcService.switchMicrophone).toHaveBeenCalledWith('mic-2')
  })
})
