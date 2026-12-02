import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GroupParticipant, GroupSessionState } from '@easemob-community/callkit-core-v5'
import { useGroupCallStore } from './groupCall'

function makeSession(overrides: Partial<GroupSessionState> = {}): GroupSessionState {
  return {
    sessionId: 'session-1',
    groupId: 'group-1',
    groupName: '测试群',
    callType: 'video',
    status: 'inCall',
    callerUserId: 'caller',
    startTime: 1000,
    ...overrides,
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
    isCameraOn: true,
    isSpeaking: false,
    ...overrides,
  }
}

describe('groupCall store', () => {
  const store = useGroupCallStore()

  beforeEach(() => {
    store.reset()
  })

  afterEach(() => {
    store.reset()
    vi.useRealTimers()
  })

  it('syncFromCore 投影会话与参与者，本地成员排在最前', () => {
    store.syncFromCore(makeSession(), [
      makeParticipant('remote-1'),
      makeParticipant('me', { isLocal: true }),
    ])

    expect(store.session?.groupId).toBe('group-1')
    expect(store.session?.groupName).toBe('测试群')
    expect(store.participantList.map((p) => p.userId)).toEqual(['me', 'remote-1'])
    expect(store.localParticipant?.userId).toBe('me')
    expect(store.isActive).toBe(true)
  })

  it('再次同步保留已有成员的 uid 与实时媒体标志，只新增新成员', () => {
    store.syncFromCore(makeSession(), [makeParticipant('remote-1'), makeParticipant('me', { isLocal: true })])
    store.setRemoteUid('remote-1', 1001)
    store.setRemoteMedia('remote-1', { isCameraOn: false, isMuted: true })

    store.syncFromCore(makeSession(), [
      makeParticipant('remote-1', { isCameraOn: true, isMuted: false }),
      makeParticipant('me', { isLocal: true }),
      makeParticipant('remote-2'),
    ])

    const remote1 = store.getParticipant('remote-1')
    expect(remote1?.uid).toBe(1001)
    expect(remote1?.isCameraOn).toBe(false)
    expect(remote1?.isMuted).toBe(true)
    expect(store.getParticipant('remote-2')).not.toBeNull()
  })

  it('applyProfile 只更新资料字段', () => {
    store.syncFromCore(makeSession(), [makeParticipant('remote-1')])
    store.applyProfile('remote-1', { nickname: '张三', avatarUrl: 'https://a/b.png' })

    const remote = store.getParticipant('remote-1')
    expect(remote?.nickname).toBe('张三')
    expect(remote?.avatarUrl).toBe('https://a/b.png')
    expect(remote?.state).toBe('joinedRtc')
  })

  it('scheduleRemove 可取消：成员在定时器触发前重新加入则保留', () => {
    vi.useFakeTimers()
    store.syncFromCore(makeSession(), [makeParticipant('remote-1')])

    store.markLeft('remote-1')
    store.scheduleRemove('remote-1', 2000)

    // 重新加入：core 快照状态回到 joinedRtc
    store.syncFromCore(makeSession(), [makeParticipant('remote-1', { state: 'joinedRtc' })])

    vi.advanceTimersByTime(2100)
    expect(store.getParticipant('remote-1')).not.toBeNull()
  })

  it('scheduleRemove 到期后移除仍处于 left 的成员', () => {
    vi.useFakeTimers()
    store.syncFromCore(makeSession(), [makeParticipant('remote-1')])

    store.markLeft('remote-1')
    store.scheduleRemove('remote-1', 2000)

    vi.advanceTimersByTime(2100)
    expect(store.getParticipant('remote-1')).toBeNull()
  })

  it('scheduleRemove 在 callId 变化后放弃（跨通话残留）', () => {
    vi.useFakeTimers()
    store.syncFromCore(makeSession(), [makeParticipant('remote-1')])
    store.setCallId('call-A')

    store.markLeft('remote-1')
    store.scheduleRemove('remote-1', 2000)
    store.setCallId('call-B')

    vi.advanceTimersByTime(2100)
    expect(store.getParticipant('remote-1')).not.toBeNull()
  })

  it('reset 清空会话与参与者，并清理延迟移除定时器', () => {
    vi.useFakeTimers()
    store.syncFromCore(makeSession(), [makeParticipant('remote-1')])
    store.markLeft('remote-1')
    store.scheduleRemove('remote-1', 2000)

    store.reset()

    expect(store.session).toBeNull()
    expect(store.participantList).toHaveLength(0)
    expect(store.isActive).toBe(false)

    // 定时器已清理，不会再抛错或写入
    vi.advanceTimersByTime(2100)
    expect(store.session).toBeNull()
  })

  it('已结束的群会话不会被投影为活跃会话', () => {
    store.syncFromCore(makeSession(), [makeParticipant('remote-1')])
    expect(store.isActive).toBe(true)

    // core 结束后仍保留 groupId，只把 status 置为 ended
    store.syncFromCore({ ...makeSession(), status: 'ended' } as any, [])

    expect(store.isActive).toBe(false)
    expect(store.session).toBeNull()
  })

  it('时长格式化为 mm:ss 或 hh:mm:ss', () => {
    store.syncFromCore(makeSession(), [makeParticipant('me', { isLocal: true })])
    store.setDuration(65)
    expect(store.formattedDuration).toBe('01:05')
    store.setDuration(3661)
    expect(store.formattedDuration).toBe('01:01:01')
  })

  it('会话切换时清空旧参与者', () => {
    store.syncFromCore(makeSession(), [makeParticipant('remote-1')])
    store.syncFromCore(makeSession({ sessionId: 'session-2', groupName: '另一个群' }), [
      makeParticipant('remote-2'),
    ])

    expect(store.session?.groupName).toBe('另一个群')
    expect(store.getParticipant('remote-1')).toBeNull()
    expect(store.getParticipant('remote-2')).not.toBeNull()
  })

  it('applyGroupName 只补全展示名称，不改变会话身份', () => {
    store.syncFromCore(makeSession({ groupName: '' }), [makeParticipant('me', { isLocal: true })])
    expect(store.session?.groupName).toBe('group-1')

    store.applyGroupName('产品讨论群')

    expect(store.session?.groupName).toBe('产品讨论群')
    expect(store.session?.groupId).toBe('group-1')
    expect(store.session?.sessionId).toBe('session-1')

    // 再次同步仍以 core 为准，由外层再补缓存名
    store.syncFromCore(makeSession({ groupName: '' }), [makeParticipant('me', { isLocal: true })])
    expect(store.session?.groupName).toBe('group-1')
  })

  it('setGroupAvatar 仅更新头像展示字段', () => {
    store.syncFromCore(makeSession(), [makeParticipant('me', { isLocal: true })])
    store.setGroupAvatar('https://example.com/group.png')

    expect(store.session?.groupAvatar).toBe('https://example.com/group.png')
    expect(store.session?.groupId).toBe('group-1')
  })
})
