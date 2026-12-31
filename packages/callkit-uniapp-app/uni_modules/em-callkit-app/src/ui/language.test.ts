import { afterEach, expect, it, vi } from 'vitest'
import { createCallLanguage, resolveMessages } from './language'
import { formatMessage, incomingMessage, rtcErrorKey, zhCN } from './messages'

afterEach(() => vi.unstubAllGlobals())

it.each([
  ['zh-CN', '接听'], ['zh_Hans_HK', '接听'], ['zh-Hant', '接聽'], ['zh-TW', '接聽'],
  ['zh_HK', '接聽'], ['zh-MO', '接聽'], ['EN_us', 'Answer'], ['en-GB', 'Answer'], ['fr-FR', '接听']
])('resolves %s and checks all localized placeholders', (locale, answer) => {
  const messages = resolveMessages(locale)
  expect(messages.accept).toBe(answer)
  for (const key of Object.keys(zhCN) as (keyof typeof zhCN)[]) {
    expect(messages[key].length).toBeGreaterThan(0)
    expect(messages[key].match(/\{\w+\}/g)).toEqual(zhCN[key].match(/\{\w+\}/g))
    if (answer === 'Answer') expect(messages[key]).not.toMatch(/[一-鿿]/)
  }
})

it('allows custom regional packs, literal names, and partial overrides without affecting defaults', () => {
  const packs = { en: { accept: 'Pick up' }, 'en-US': { count: 'People: {count}' }, ja: { cancel: 'キャンセル' } }
  const m = resolveMessages('en_us', packs)
  expect(m.accept).toBe('Pick up')
  expect(formatMessage(m.count, 12)).toBe('People: 12')
  expect(incomingMessage(m, true, '$&{count}')).toBe('$&{count} invited you to a group video call')
  expect(resolveMessages('ja-JP', packs).cancel).toBe('キャンセル')
  expect(resolveMessages('en').accept).toBe('Answer')
  expect(m[rtcErrorKey({ category: 'permission' })]).toContain('permissions')
})

it('updates on locale change and resume, ignores events in fixed mode and disposes listeners', () => {
  let osLanguage = 'zh-Hant-HK'
  const api = {
    getSystemInfoSync: () => ({ osLanguage, language: 'en-US' }),
    onLocaleChange: vi.fn(), offLocaleChange: vi.fn(), onAppShow: vi.fn(), offAppShow: vi.fn()
  }
  vi.stubGlobal('uni', api)
  const refresh = vi.fn()
  const language = createCallLanguage('system', {}, refresh)
  const changed = api.onLocaleChange.mock.calls[0][0]
  const resume = api.onAppShow.mock.calls[0][0]
  expect(language.current().accept).toBe('接聽')
  changed({ locale: 'en' })
  expect(language.current().accept).toBe('Answer')
  osLanguage = 'zh-CN'
  resume()
  expect(language.current().accept).toBe('接听')
  language.setLanguage('en')
  expect(api.offLocaleChange).toHaveBeenCalledWith(changed)
  expect(api.offAppShow).toHaveBeenCalledWith(resume)
  changed({ locale: 'zh-TW' })
  expect(language.current().accept).toBe('Answer')
  language.setLanguage('system')
  language.dispose()
  changed({ locale: 'en' })
  expect(language.current().accept).toBe('接听')
  expect(refresh).toHaveBeenCalledTimes(4)
})
