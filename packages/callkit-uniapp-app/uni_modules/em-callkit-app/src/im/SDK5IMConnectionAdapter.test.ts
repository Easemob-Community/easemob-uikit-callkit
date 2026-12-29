import { describe, expect, it, vi } from 'vitest'
import type { Message } from 'easemob-websdk'
import { createSDK5IMAdapter, type SDK5ChatClient } from './SDK5IMConnectionAdapter'

function createFakeMessage(overrides: Partial<Message>): Message {
  return {
    msgServerId: 'server_1',
    msgLocalId: 'local_1',
    from: 'user_a',
    to: 'user_local',
    sender: { userId: 'user_a' } as any,
    conversationId: 'user_local',
    conversationType: 'singleChat',
    type: 'text',
    sendStatus: 'sent',
    ext: {},
    timestamp: Date.now(),
    body: { content: 'hello' },
    ...overrides
  } as Message
}

function createMockClient() {
  const handlers = new Map<string, Record<string, (...args: any[]) => void>>()
  const createTextMessage = vi.fn((params: any) => createFakeMessage({
    type: 'text',
    body: { content: params.content }
  }))
  const createCmdMessage = vi.fn((params: any) => createFakeMessage({
    type: 'cmd',
    body: { action: params.action }
  }))
  const sendMessage = vi.fn(async (message: Message) => message)
  const removeEventHandler = vi.fn((id: string) => handlers.delete(id))
  const getUserInfoByAttribute = vi.fn(async () => [
    { userId: 'user_a', nickname: 'Alice', avatarUrl: 'https://avatar/a.png' }
  ])

  const client = {
    getCurrentUserId: () => 'user_local',
    getClientResource: () => 'device_app',
    chatManager: {
      createTextMessage,
      createCmdMessage,
      sendMessage
    },
    userInfoManager: {
      getUserInfoByAttribute
    },
    addEventHandler: vi.fn((id: string, value: Record<string, (...args: any[]) => void>) => {
      handlers.set(id, value)
    }),
    removeEventHandler,
    getRTCTokenInfo: vi.fn(async (params: { channelName?: string }) => ({
      appId: 'agora_app',
      rtcToken: `token_${params.channelName}`,
      channelName: params.channelName,
      rtcUid: 123,
      expireAt: Date.now() + 60_000
    })),
    getUserIdsWithRTCUids: vi.fn(async (uids: number[]) => {
      const result: Record<number, string> = { 123: 'user_a' }
      if (uids[0] !== 123) result[uids[0]] = 'user_a'
      return result
    })
  } as unknown as SDK5ChatClient

  return {
    client,
    handlers,
    createTextMessage,
    createCmdMessage,
    sendMessage,
    removeEventHandler,
    getUserInfoByAttribute
  }
}

describe('createSDK5IMAdapter', () => {
  it('创建单聊文本消息并映射 SDK5 参数', () => {
    const { client, createTextMessage } = createMockClient()
    const adapter = createSDK5IMAdapter(client)

    adapter.createMessage({
      type: 'txt',
      to: 'user_b',
      chatType: 'singleChat',
      msg: 'hello',
      ext: { action: 'invite', callId: 'call_1' }
    })

    expect(createTextMessage).toHaveBeenCalledWith({
      conversationId: 'user_b',
      conversationType: 'singleChat',
      content: 'hello',
      ext: { action: 'invite', callId: 'call_1' }
    })
  })

  it('创建群聊 CMD 消息并携带 receiverList', () => {
    const { client, createCmdMessage } = createMockClient()
    const adapter = createSDK5IMAdapter(client)

    adapter.createMessage({
      type: 'cmd',
      to: 'group_1',
      chatType: 'groupChat',
      action: 'rtcCall',
      ext: { action: 'alert' },
      receiverList: ['user_b', 'user_c']
    })

    expect(createCmdMessage).toHaveBeenCalledWith({
      conversationId: 'group_1',
      conversationType: 'groupChat',
      action: 'rtcCall',
      ext: { action: 'alert' },
      receiverList: ['user_b', 'user_c']
    })
  })

  it('send 委托 chatManager.sendMessage', async () => {
    const { client, sendMessage } = createMockClient()
    const adapter = createSDK5IMAdapter(client)
    const message = createFakeMessage({})

    await adapter.connection.send(message)

    expect(sendMessage).toHaveBeenCalledWith(message)
  })

  it('把 onMessage 文本消息归一化为 onTextMessage', async () => {
    const { client, handlers } = createMockClient()
    const adapter = createSDK5IMAdapter(client)
    const onTextMessage = vi.fn()
    const onCmdMessage = vi.fn()

    adapter.connection.addEventHandler('test', { onTextMessage, onCmdMessage })
    await handlers.get('test')!.onMessage(createFakeMessage({
      isOnline: true,
      ext: { action: 'invite', callId: 'call_1', ts: 105935806 },
      body: { content: 'call me' }
    }))

    expect(onTextMessage).toHaveBeenCalledWith(expect.objectContaining({
      id: 'local_1',
      from: 'user_a',
      msg: 'call me',
      time: expect.any(Number),
      ext: { action: 'invite', callId: 'call_1', ts: expect.any(Number) }
    }))
    const [normalized] = onTextMessage.mock.calls[0]
    expect(normalized.time).toBe(normalized.timestamp)
    expect(normalized.ext.ts).toBe(normalized.timestamp)
    expect(onCmdMessage).not.toHaveBeenCalled()
  })

  it('把 onMessage CMD 消息归一化为 onCmdMessage', async () => {
    const { client, handlers } = createMockClient()
    const adapter = createSDK5IMAdapter(client)
    const onTextMessage = vi.fn()
    const onCmdMessage = vi.fn()

    adapter.connection.addEventHandler('test', { onTextMessage, onCmdMessage })
    await handlers.get('test')!.onMessage(createFakeMessage({
      type: 'cmd',
      ext: { action: 'alert', callId: 'call_1', ts: Date.now() },
      body: { action: 'rtcCall' }
    }))

    expect(onCmdMessage).toHaveBeenCalledWith(expect.objectContaining({
      id: 'local_1',
      action: 'rtcCall',
      time: expect.any(Number),
      ext: { action: 'alert', callId: 'call_1', ts: expect.any(Number) }
    }))
    expect(onTextMessage).not.toHaveBeenCalled()
  })

  it('保留较早的有效时间，不因新的信封时间放过旧信令', async () => {
    const { client, handlers } = createMockClient()
    const adapter = createSDK5IMAdapter(client)
    const onTextMessage = vi.fn()
    adapter.connection.addEventHandler('test', { onTextMessage })
    const timestamp = Date.now()
    const senderTime = timestamp - 90_000
    const message = createFakeMessage({
      timestamp, isOnline: false,
      ext: { action: 'invite', callId: 'call_1', ts: String(senderTime) }
    })
    await handlers.get('test')!.onMessage(message)

    expect(onTextMessage).toHaveBeenCalledWith(expect.objectContaining({
      timestamp, time: senderTime, ext: { action: 'invite', callId: 'call_1', ts: senderTime }
    }))
    expect(message.ext?.ts).toBe(String(senderTime))
  })

  it('离线信令有独立的有效时间时仍交给 Core 判定', async () => {
    const { client, handlers } = createMockClient()
    const adapter = createSDK5IMAdapter(client)
    const onCmdMessage = vi.fn()
    adapter.connection.addEventHandler('test', { onCmdMessage })
    const timestamp = Date.now()
    const time = timestamp - 5_000
    const message = {
      ...createFakeMessage({
        type: 'cmd', body: { action: 'rtcCall' }, ext: { action: 'cancelCall', ts: 105949675 },
        timestamp, isOnline: false
      }),
      time
    }
    await handlers.get('test')!.onMessage(message)
    expect(onCmdMessage).toHaveBeenCalledWith(expect.objectContaining({ time, ext: { action: 'cancelCall', ts: time } }))
  })

  it('只用同一通邀请的推送扩展恢复截断的发送时间', async () => {
    const { client, handlers } = createMockClient()
    const adapter = createSDK5IMAdapter(client)
    const onTextMessage = vi.fn()
    adapter.connection.addEventHandler('test', { onTextMessage })
    const timestamp = Date.now()
    const ts = timestamp - 90_000
    const onMessage = handlers.get('test')!.onMessage
    const ext = { action: 'invite', callId: 'call_group', ts: 105935806 }
    await onMessage(createFakeMessage({ timestamp, isOnline: false, ext: {
      ...ext, em_push_ext: { custom: { action: 'invite', callId: 'other_call', ts } }
    } }))
    expect(onTextMessage).not.toHaveBeenCalled()
    await onMessage(createFakeMessage({ timestamp, isOnline: false, ext: {
      ...ext, em_push_ext: { custom: { action: 'invite', callId: ext.callId, ts } }
    } }))
    expect(onTextMessage).toHaveBeenCalledWith(expect.objectContaining({ time: ts, ext: expect.objectContaining({ ts }) }))
  })

  it.each([0, 105935806, 1_795_402_266, NaN, Infinity, 'invalid'])('不转发没有有效时间的呼叫信令（%s）', async (ts) => {
    const { client, handlers } = createMockClient()
    const adapter = createSDK5IMAdapter(client)
    const onTextMessage = vi.fn()
    const onCmdMessage = vi.fn()
    adapter.connection.addEventHandler('test', { onTextMessage, onCmdMessage })
    const onMessage = handlers.get('test')!.onMessage
    const timestamp = Date.now() + 120_000
    await onMessage(createFakeMessage({ timestamp, isOnline: true, ext: { action: 'invite', ts } }))
    await onMessage(createFakeMessage({ timestamp, isOnline: true, type: 'cmd', body: { action: 'rtcCall' }, ext: { action: 'cancelCall', ts } }))
    expect(onTextMessage).not.toHaveBeenCalled()
    expect(onCmdMessage).not.toHaveBeenCalled()
  })

  it('普通文本和非通话 CMD 不做信令时间适配', async () => {
    const { client, handlers } = createMockClient()
    const adapter = createSDK5IMAdapter(client)
    const onTextMessage = vi.fn()
    const onCmdMessage = vi.fn()
    adapter.connection.addEventHandler('test', { onTextMessage, onCmdMessage })
    const onMessage = handlers.get('test')!.onMessage
    const ext = { ts: 105935806 }
    await onMessage(createFakeMessage({ ext }))
    await onMessage(createFakeMessage({ type: 'cmd', body: { action: 'other' }, ext }))
    expect(onTextMessage.mock.calls[0][0]).toMatchObject({ msg: 'hello', ext })
    expect(onCmdMessage.mock.calls[0][0]).toMatchObject({ action: 'other', ext })
    expect(onTextMessage.mock.calls[0][0]).not.toHaveProperty('time')
    expect(onCmdMessage.mock.calls[0][0]).not.toHaveProperty('time')
  })

  it('忽略非文本/CMD 消息', async () => {
    const { client, handlers } = createMockClient()
    const adapter = createSDK5IMAdapter(client)
    const onTextMessage = vi.fn()
    const onCmdMessage = vi.fn()

    adapter.connection.addEventHandler('test', { onTextMessage, onCmdMessage })
    await handlers.get('test')!.onMessage(createFakeMessage({ type: 'image' }))

    expect(onTextMessage).not.toHaveBeenCalled()
    expect(onCmdMessage).not.toHaveBeenCalled()
  })

  it.each([
    [1800000060000, 60000], [1800000060, 60000], [3600, 3600000],
    [1799999999000, 0], [1799999999, 0], [0, 0], [-1, 0], [NaN, 0]
  ])('RTC expireAt %s 转换为剩余毫秒 %s', async (expireAt, expected) => {
    const { client } = createMockClient()
    const logger = vi.fn()
    const adapter = createSDK5IMAdapter(client, undefined, logger)
    vi.mocked(client.getRTCTokenInfo).mockResolvedValueOnce({
      appId: 'app', channelName: 'test', rtcToken: 'secret-token', rtcUid: 123, expireAt
    })
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1800000000000)
    try {
      const result = await adapter.connection.getRTCToken('test')
      expect(result.data?.expireIn).toBe(expected)
      expect(JSON.stringify(logger.mock.calls)).not.toContain('secret-token')
    } finally {
      clock.mockRestore()
    }
  })

  it('归一化 SDK5 RTC Token', async () => {
    const { client } = createMockClient()
    const adapter = createSDK5IMAdapter(client)

    const result = await adapter.connection.getRTCToken('channel_1')

    expect(result.data).toEqual(expect.objectContaining({
      RTCToken: 'token_channel_1',
      appId: 'agora_app',
      RTCUId: 123
    }))
    expect(result.data?.expireIn).toBeGreaterThan(0)
  })

  it('归一化 RTC UID → userId 映射', async () => {
    const { client } = createMockClient()
    const adapter = createSDK5IMAdapter(client)

    const result = await adapter.connection.getUserIdByRTCUIds(['123'])

    expect(client.getUserIdsWithRTCUids).toHaveBeenCalledWith([123])
    expect(result.data).toEqual({ '123': 'user_a' })
  })

  it('拒绝非法 RTC UID', async () => {
    const { client } = createMockClient()
    const adapter = createSDK5IMAdapter(client)

    await expect(adapter.connection.getUserIdByRTCUIds(['abc'])).rejects.toThrow('非法 RTC UID')
  })

  it('映射用户昵称和头像字段', async () => {
    const { client } = createMockClient()
    const adapter = createSDK5IMAdapter(client)

    const users = await adapter.fetchUserInfoById(['user_a'])

    expect(users).toEqual([
      { userId: 'user_a', nickname: 'Alice', avatarURL: 'https://avatar/a.png' }
    ])
  })

  it('使用当前 ChatClient 动态读取用户和设备信息', () => {
    const first = createMockClient()
    const adapter = createSDK5IMAdapter(first.client)
    const second = {
      ...createMockClient().client,
      getCurrentUserId: () => 'user_new',
      getClientResource: () => 'device_new'
    } as unknown as SDK5ChatClient

    adapter.updateClient(second)

    expect(adapter.connection.user).toBe('user_new')
    expect(adapter.connection.context.userId).toBe('user_new')
    expect(adapter.connection.context.jid.clientResource).toBe('device_new')
  })

  it('removeEventHandler 透传 handler id', () => {
    const { client, removeEventHandler } = createMockClient()
    const adapter = createSDK5IMAdapter(client)

    adapter.connection.removeEventHandler('handler_1')

    expect(removeEventHandler).toHaveBeenCalledWith('handler_1')
  })

  // ─── 回归：C-4 deliverOnlineOnly / M-7 账号切换 ───

  it('C-4: CMD 消息透传 deliverOnlineOnly', () => {
    const { client, createCmdMessage } = createMockClient()
    const adapter = createSDK5IMAdapter(client)

    adapter.createMessage({
      type: 'cmd',
      to: 'user_b',
      chatType: 'singleChat',
      action: 'rtcCall',
      ext: { action: 'alert' },
      deliverOnlineOnly: true
    })

    expect(createCmdMessage).toHaveBeenCalledWith(
      expect.objectContaining({ deliverOnlineOnly: true })
    )
  })

  it('C-4: 未指定 deliverOnlineOnly 时不注入该字段', () => {
    const { client, createCmdMessage } = createMockClient()
    const adapter = createSDK5IMAdapter(client)

    adapter.createMessage({
      type: 'cmd',
      to: 'user_b',
      chatType: 'singleChat',
      action: 'rtcCall',
      ext: { action: 'cancelCall' }
    })

    const params = createCmdMessage.mock.calls[0][0] as Record<string, unknown>
    expect('deliverOnlineOnly' in params).toBe(false)
  })

  it('M-7: 切换账号时先摘掉旧 client 的 handler，再注册到新 client', () => {
    const first = createMockClient()
    const second = createMockClient()
    const adapter = createSDK5IMAdapter(first.client)

    adapter.connection.addEventHandler('handler_a', {})
    expect(first.handlers.has('handler_a')).toBe(true)

    adapter.updateClient(second.client)

    // 旧实例上的 handler 必须被移除，否则旧账号消息会继续进入新实例
    expect(first.removeEventHandler).toHaveBeenCalledWith('handler_a')
    expect(first.handlers.has('handler_a')).toBe(false)
    expect(second.handlers.has('handler_a')).toBe(false)

    // Core 之后的重挂只注册到新 client
    adapter.connection.addEventHandler('handler_a', {})
    expect(second.handlers.has('handler_a')).toBe(true)
  })
})
