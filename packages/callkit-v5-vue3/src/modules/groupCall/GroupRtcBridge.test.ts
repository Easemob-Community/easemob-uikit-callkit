import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GroupParticipant, GroupSessionState } from '@easemob-community/callkit-core-v5'
import type { RemoteUserEvent } from '../../platform/rtc/types'
import { useGroupCallStore } from '../../store/groupCall'
import { useChatClientStore } from '../../store/chatClient'
import {
  startGroupRtcBridge,
  stopGroupRtcBridge,
  getRemoteVideoTrack,
} from './GroupRtcBridge'

function makeSession(): GroupSessionState {
  return {
    sessionId: 'session-1',
    groupId: 'group-1',
    groupName: '测试群',
    callType: 'video',
    status: 'inCall',
    callerUserId: 'caller',
    startTime: 1000,
  }
}

function makeParticipant(
  userId: string,
  overrides: Partial<GroupParticipant> = {}
): GroupParticipant {
  return {
    userId,
    nickname: userId,
    state: 'joinedRtc',
    isLocal: false,
    isMuted: false,
    isCameraOn: false,
    isSpeaking: false,
    ...overrides,
  }
}

function createFakeService() {
  let notify: ((event: RemoteUserEvent) => void) | null = null
  const remoteTrack = { play: vi.fn(), stop: vi.fn() }
  return {
    remoteTrack,
    service: {
      subscribeRemoteEvents: (cb: (event: RemoteUserEvent) => void) => {
        notify = cb
        return () => {
          notify = null
        }
      },
      getRemoteVideoTrack: vi.fn(() => remoteTrack),
      getLocalVideoTrack: vi.fn(() => null),
    },
    emit(event: RemoteUserEvent) {
      notify?.(event)
    },
  }
}

async function flush(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

describe('GroupRtcBridge', () => {
  const store = useGroupCallStore()
  let fake: ReturnType<typeof createFakeService>
  let resolveCalls: Array<Array<number | string>>

  beforeEach(() => {
    resolveCalls = []
    fake = createFakeService()
    useChatClientStore().setClient({
      user: 'me',
      getUserIdsWithRTCUids: async (uids: Array<number | string>) => {
        resolveCalls.push(uids)
        const result: Record<string, string> = {}
        // SDK 契约：入参必须是数字 UID，返回 RTC UID → IM userId
        for (const uid of uids) result[String(uid)] = Number(uid) === 1001 ? 'remote-1' : ''
        return result
      },
    } as any)

    store.syncFromCore(makeSession(), [
      makeParticipant('me', { isLocal: true, isCameraOn: true }),
      makeParticipant('remote-1'),
    ])
    startGroupRtcBridge(fake.service as any)
  })

  afterEach(() => {
    stopGroupRtcBridge()
    store.reset()
    useChatClientStore().setClient(null)
    vi.useRealTimers()
  })

  it('userPublished(video) 解析 uid 并写入 track 与摄像头状态', async () => {
    fake.emit({ type: 'userPublished', uid: '1001', mediaType: 'video' })
    await flush()

    expect(store.getParticipant('remote-1')?.uid).toBe('1001')
    expect(store.getParticipant('remote-1')?.isCameraOn).toBe(true)
    expect(getRemoteVideoTrack('remote-1')).toBe(fake.remoteTrack)
  })

  it('userUnpublished(video) 清除 track 并关闭摄像头状态', async () => {
    fake.emit({ type: 'userPublished', uid: '1001', mediaType: 'video' })
    await flush()
    fake.emit({ type: 'userUnpublished', uid: '1001', mediaType: 'video' })
    await flush()

    expect(store.getParticipant('remote-1')?.isCameraOn).toBe(false)
    expect(getRemoteVideoTrack('remote-1')).toBeNull()
  })

  it('userPublished/Unpublished(audio) 更新静音状态', async () => {
    fake.emit({ type: 'userPublished', uid: '1001', mediaType: 'audio' })
    await flush()
    expect(store.getParticipant('remote-1')?.isMuted).toBe(false)

    fake.emit({ type: 'userUnpublished', uid: '1001', mediaType: 'audio' })
    await flush()
    expect(store.getParticipant('remote-1')?.isMuted).toBe(true)
  })

  it('userLeft 标记离开并在延迟后移除', async () => {
    vi.useFakeTimers()
    fake.emit({ type: 'userLeft', uid: '1001', reason: 'Quit' })
    await flush()

    expect(store.getParticipant('remote-1')?.state).toBe('left')

    await vi.advanceTimersByTimeAsync(2100)
    expect(store.getParticipant('remote-1')).toBeNull()
  })

  it('并发事件复用同一次 uid 解析，避免重复请求', async () => {
    fake.emit({ type: 'userPublished', uid: '1001', mediaType: 'video' })
    fake.emit({ type: 'userPublished', uid: '1001', mediaType: 'audio' })
    await flush()

    expect(resolveCalls).toHaveLength(1)
  })

  it('未知 uid 不创建幽灵成员', async () => {
    fake.emit({ type: 'userPublished', uid: '9999', mediaType: 'video' })
    await flush()

    expect(store.getParticipant('9999')).toBeNull()
    expect(store.participantList).toHaveLength(2)
  })
})
