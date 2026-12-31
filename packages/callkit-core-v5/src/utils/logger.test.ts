import { it, expect, vi } from 'vitest'
import { redactLogger, type Logger } from './logger'
import { EventBus } from '../events/EventBus'

it('keeps RTC credentials in the delivered event only', () => {
  const debug = vi.fn()
  const bus = new EventBus<{ callKitEvent: any }>({ debug } as unknown as Logger)
  const handler = vi.fn()
  bus.on('callKitEvent', handler)
  const event = { type: 'shouldJoinRtc', payload: { token: 'private-rtc' } }
  bus.emit('callKitEvent', event)
  expect(handler.mock.calls[0][0]).toBe(event)
  expect(event.payload.token).toBe('private-rtc')
  expect(JSON.stringify(debug.mock.calls)).not.toContain('private-rtc')
})

it('redacts nested credentials in custom loggers without changing input', () => {
  const log = vi.fn()
  const logger = redactLogger({ debug: log, signal: log, error: log } as unknown as Logger)
  const data = { uid: 7, nested: [{ RTCToken: 'secret1', accessToken: 'secret2' }] }
  logger.signal?.('recv', 'invite', data)
  logger.error('failed', new Error('Authorization: Bearer secret3'))
  logger.debug('request', 'url?token=secret4&uid=7', JSON.stringify(data))
  expect(JSON.stringify(log.mock.calls)).not.toContain('secret')
  expect(log.mock.calls[0][2].uid).toBe(7)
  expect(data.nested[0].RTCToken).toBe('secret1')
})
