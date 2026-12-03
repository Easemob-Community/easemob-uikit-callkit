import { describe, expect, it, vi } from 'vitest'
import type { Message } from 'easemob-websdk'
import {
  CALL_STATUS,
  CALL_TYPE,
  HANGUP_REASON,
  type CallKitEvent,
} from '@easemob-community/callkit-core-v5'
import { createCallKitV5 } from './factory'
import type { SDK5ChatClient } from './im/SDK5IMConnectionAdapter'

type HandlerMap = Record<string, (...args: any[]) => void>

interface MockClient extends SDK5ChatClient {
  __handlers: Map<string, HandlerMap>
  __sent: Message[]
}

let messageSeq = 0

function makeMessage(from: string, params: any): Message {
  const isCmd = typeof params.action === 'string'
  return {
    msgLocalId: `local_${++messageSeq}`,
    msgServerId: `server_${messageSeq}`,
    from,
    to: params.conversationId,
    sender: { userId: from },
    conversationId: params.conversationId,
    conversationType: params.conversationType,
    type: isCmd ? 'cmd' : 'text',
    sendStatus: 'sent',
    timestamp: Date.now(),
    ext: params.ext || {},
    body: isCmd ? { action: params.action } : { content: params.content },
  } as unknown as Message
}

/**
 * 最小 IM 总线：按 message.to 把消息投递给目标账号注册的 handler。
 * 用于在 Node 环境验证 Headless 信令闭环，不依赖真实环信服务。
 */
function createMockClient(
  userId: string,
  deviceId: string,
  registry: Map<string, MockClient>,
): MockClient {
  const handlers = new Map<string, HandlerMap>()
  const sent: Message[] = []

  const client = {
    __handlers: handlers,
    __sent: sent,
    getCurrentUserId: () => userId,
    getClientResource: () => deviceId,
    chatManager: {
      createTextMessage: vi.fn((params: any) => makeMessage(userId, params)),
      createCmdMessage: vi.fn((params: any) => makeMessage(userId, params)),
      sendMessage: vi.fn(async (message: Message) => {
        sent.push(message)
        const target = registry.get(message.to as string)
        if (!target) return message
        // 模拟网络序列化，避免两端共享同一对象引用
        const wire = JSON.parse(JSON.stringify(message)) as Message
        for (const handler of target.__handlers.values()) {
          await handler.onMessage?.(wire)
        }
        return message
      }),
    },
    userInfoManager: {
      getUserInfoByAttribute: vi.fn(async () => []),
    },
    addEventHandler: vi.fn((id: string, value: HandlerMap) => {
      handlers.set(id, value)
    }),
    removeEventHandler: vi.fn((id: string) => {
      handlers.delete(id)
    }),
    getRTCTokenInfo: vi.fn(async (params: { channelName: string }) => ({
      appId: 'agora_app',
      rtcToken: `token_${params.channelName}`,
      channelName: params.channelName,
      rtcUid: userId === 'alice' ? 1001 : 1002,
      expireAt: Date.now() + 60_000,
    })),
    getUserIdsWithRTCUids: vi.fn(async (uids: number[]) => {
      const result: Record<number, string> = {}
      uids.forEach((uid) => {
        result[uid] = uid === 1001 ? 'alice' : 'bob'
      })
      return result
    }),
  } as unknown as MockClient

  registry.set(userId, client)
  return client
}

async function flush(times = 6): Promise<void> {
  for (let index = 0; index < times; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

function eventTypes(events: CallKitEvent[]): string[] {
  return events.map((event) => event.type)
}

describe('createCallKitV5（P0 Headless 信令）', () => {
  it('完成单聊 邀请 → 接听 → 挂断 的信令闭环，并正确回传 calleeInfo', async () => {
    const registry = new Map<string, MockClient>()
    const alice = createMockClient('alice', 'dev-a', registry)
    const bob = createMockClient('bob', 'dev-b', registry)

    const aliceEvents: CallKitEvent[] = []
    const bobEvents: CallKitEvent[] = []

    const aliceKit = createCallKitV5({
      client: alice,
      userProfile: { userId: 'alice', nickname: 'Alice' },
      onEvent: (event) => aliceEvents.push(event),
    })
    const bobKit = createCallKitV5({
      client: bob,
      userProfile: { userId: 'bob', nickname: 'Bob' },
      onEvent: (event) => bobEvents.push(event),
    })

    try {
      await aliceKit.core.inviteCall({
        calleeUserId: 'bob',
        callType: CALL_TYPE.AUDIO_1V1,
        callerInfo: { nickname: 'Alice' },
      })
      await flush()

      expect(eventTypes(aliceEvents)).toContain('singleCallInvited')
      expect(eventTypes(bobEvents)).toContain('incomingCall')

      const aliceInvited = aliceEvents.find((event) => event.type === 'singleCallInvited')
      expect(aliceInvited?.payload).toMatchObject({
        callId: aliceKit.core.getCurrentCallId(),
        callerUserId: 'alice',
        calleeUserId: 'bob',
        isCaller: true,
      })

      const incoming = bobEvents.find((event) => event.type === 'incomingCall')
      expect(incoming?.payload).toMatchObject({
        callId: aliceKit.core.getCurrentCallId(),
        callerUserId: 'alice',
        calleeUserId: 'bob',
        callerInfo: { nickname: 'Alice' },
      })

      const bobState = bobKit.core.getSingleCallState()
      // 被叫回 alert 后主叫会下发 confirmRing，因此此时可能处于 ALERTING 或 RECEIVED_CONFIRM_RING
      expect([CALL_STATUS.ALERTING, CALL_STATUS.RECEIVED_CONFIRM_RING]).toContain(bobState.status)
      expect(bobKit.core.isWaitingCalleeAction()).toBe(true)
      expect(bobState.callId).toBe(aliceKit.core.getCurrentCallId())

      await bobKit.core.answerCall({
        callId: bobState.callId,
        result: 'accept',
        calleeInfo: { nickname: 'Bobby' },
      })
      await flush(10)

      expect(aliceKit.core.getSingleCallState().status).toBe(CALL_STATUS.IN_CALL)
      expect(bobKit.core.getSingleCallState().status).toBe(CALL_STATUS.IN_CALL)

      const accepted = aliceEvents.find((event) => event.type === 'singleCallAccepted')
      expect(accepted?.payload).toMatchObject({
        callId: bobState.callId,
        isCaller: true,
        calleeInfo: { nickname: 'Bobby' },
      })

      await aliceKit.core.hangup()
      await flush(10)

      expect(aliceKit.core.getSingleCallState().status).toBe(CALL_STATUS.IDLE)
      expect(bobKit.core.getSingleCallState().status).toBe(CALL_STATUS.IDLE)

      const bobEnded = bobEvents.find((event) => event.type === 'singleCallEnded')
      expect(bobEnded?.payload).toMatchObject({ callId: bobState.callId })
      expect(bobEnded?.payload.reason).toBe(HANGUP_REASON.HANGUP)

      // 关键事件顺序：邀请 → 接听 → 结束
      const aliceTypes = eventTypes(aliceEvents)
      expect(aliceTypes.indexOf('singleCallInvited'))
        .toBeLessThan(aliceTypes.indexOf('singleCallAccepted'))
      expect(aliceTypes.indexOf('singleCallAccepted'))
        .toBeLessThan(aliceTypes.indexOf('singleCallEnded'))
    } finally {
      await aliceKit.dispose()
      await bobKit.dispose()
    }
  })

  it('被叫拒绝后主叫收到 singleCallRefused，双方回到 IDLE', async () => {
    const registry = new Map<string, MockClient>()
    const alice = createMockClient('alice', 'dev-a', registry)
    const bob = createMockClient('bob', 'dev-b', registry)
    const aliceEvents: CallKitEvent[] = []
    const bobEvents: CallKitEvent[] = []
    const aliceKit = createCallKitV5({
      client: alice,
      userProfile: { userId: 'alice' },
      onEvent: (event) => aliceEvents.push(event),
    })
    const bobKit = createCallKitV5({
      client: bob,
      userProfile: { userId: 'bob' },
      onEvent: (event) => bobEvents.push(event),
    })

    try {
      await aliceKit.core.inviteCall({ calleeUserId: 'bob', callType: CALL_TYPE.AUDIO_1V1 })
      await flush()
      const bobState = bobKit.core.getSingleCallState()

      await bobKit.core.answerCall({ callId: bobState.callId, result: 'refuse' })
      await flush(10)

      expect(eventTypes(aliceEvents)).toContain('singleCallRefused')
      expect(aliceEvents.find((event) => event.type === 'singleCallRefused')?.payload)
        .toMatchObject({ callId: bobState.callId, isRemote: true })
      expect(aliceKit.core.getSingleCallState().status).toBe(CALL_STATUS.IDLE)
      expect(bobKit.core.getSingleCallState().status).toBe(CALL_STATUS.IDLE)
    } finally {
      await aliceKit.dispose()
      await bobKit.dispose()
    }
  })

  it('主叫取消后双方结束，被叫收到 singleCallCanceled', async () => {
    const registry = new Map<string, MockClient>()
    const alice = createMockClient('alice', 'dev-a', registry)
    const bob = createMockClient('bob', 'dev-b', registry)
    const aliceEvents: CallKitEvent[] = []
    const bobEvents: CallKitEvent[] = []
    const aliceKit = createCallKitV5({
      client: alice,
      userProfile: { userId: 'alice' },
      onEvent: (event) => aliceEvents.push(event),
    })
    const bobKit = createCallKitV5({
      client: bob,
      userProfile: { userId: 'bob' },
      onEvent: (event) => bobEvents.push(event),
    })

    try {
      await aliceKit.core.inviteCall({ calleeUserId: 'bob', callType: CALL_TYPE.AUDIO_1V1 })
      await flush()
      const callId = bobKit.core.getSingleCallState().callId

      // 被叫尚未接听时主叫挂断 = 取消
      await aliceKit.core.hangup()
      await flush(10)

      expect(eventTypes(bobEvents)).toContain('singleCallCanceled')
      expect(bobEvents.find((event) => event.type === 'singleCallCanceled')?.payload)
        .toMatchObject({ callId, isRemote: true })
      // 主叫本地取消只产生 CALL_ENDED（reason=hangup），不会产生 CALL_CANCELED
      const aliceEnded = aliceEvents.find((event) => event.type === 'singleCallEnded')
      expect(aliceEnded?.payload).toMatchObject({ callId, reason: HANGUP_REASON.HANGUP })
      expect(aliceKit.core.getSingleCallState().status).toBe(CALL_STATUS.IDLE)
      expect(bobKit.core.getSingleCallState().status).toBe(CALL_STATUS.IDLE)
    } finally {
      await aliceKit.dispose()
      await bobKit.dispose()
    }
  })

  it('账号切换时移除旧 client 的 handler，并保持 dispose 幂等', async () => {
    const registry = new Map<string, MockClient>()
    const first = createMockClient('alice', 'dev-a', registry)
    const second = createMockClient('alice_new', 'dev-a2', registry)
    const kit = createCallKitV5({ client: first, userProfile: { userId: 'alice' } })

    try {
      expect(first.__handlers.size).toBe(1)

      kit.updateClient(second)

      expect(first.__handlers.size).toBe(0)
      expect(second.__handlers.size).toBe(1)

      await kit.dispose()
      await kit.dispose()
      expect(kit.imAdapter.connection.user).toBe('alice_new')
    } finally {
      await kit.dispose()
    }
  })

  it('缺少 client 时立即失败', () => {
    expect(() => createCallKitV5({} as any)).toThrow('client 必传')
  })
})
