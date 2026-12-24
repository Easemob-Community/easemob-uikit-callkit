import { expect, it } from 'vitest'
import { formatLog } from './logStorage'

it('保留诊断字段，忽略信令正文、敏感字段和循环引用', () => {
  const meta = { callId: 'abc', token: 'private', ext: { text: 'private' }, get type() { throw Error() } }
  Object.assign(meta, { self: meta })
  const line = formatLog('ERROR', 'rtcToken=private', [meta, new Error('Authorization: Bearer private'), 'https://example.org/private'])
  expect(line).toContain('"callId":"abc"')
  expect(line).toContain('Authorization')
  expect(line).not.toContain('private')
})

it('限制单条日志大小，避免多行混淆', () => {
  const line = formatLog('INFO', 'hello\nworld', ['a'.repeat(50000)])
  expect(line).not.toContain('\n')
  expect(line.length).toBeLessThan(3100)
})
