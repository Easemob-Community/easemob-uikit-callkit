import { afterEach, expect, it, vi } from 'vitest'
import { createCallTheme } from './callTheme'

afterEach(() => { vi.unstubAllGlobals() })

it('falls back to dark for legacy settings without reading or tracking the OS theme', () => {
  const api = { getSystemInfoSync: vi.fn(), onThemeChange: vi.fn(), onOsThemeChange: vi.fn(), onAppShow: vi.fn() }
  vi.stubGlobal('uni', api)
  const refresh = vi.fn()
  // @ts-expect-error Legacy JavaScript callers may still supply the removed option.
  const theme = createCallTheme('system', { accentColor: '#123456' }, refresh)
  expect(theme.getThemeMode()).toBe('dark')
  theme.setThemeMode('light')
  theme.setThemeMode('light')
  expect(theme.current()).toMatchObject({ appearance: 'light', accentColor: '#123456' })
  // @ts-expect-error The setter only accepts fixed themes.
  theme.setThemeMode('system')
  expect(theme.getThemeMode()).toBe('dark')
  theme.dispose()
  theme.setThemeMode('light')
  expect(refresh).toHaveBeenCalledTimes(2)
  for (const fn of Object.values(api)) expect(fn).not.toHaveBeenCalled()
})

it('keeps calls dark across theme switches while overlays and invitation sheets follow the theme', () => {
  vi.stubGlobal('uni', {})
  const theme = createCallTheme('light', {}, vi.fn())
  const call = {
    backgroundColor: '#0b0b0f', callingBackgroundColor: '#0b0b0f', textColor: '#ffffff',
    cardBackgroundColor: '#1b1e25', placeholderBackgroundColor: '#1b1e25',
    surfaceAppearance: 'dark', accentColor: '#4d7cfe'
  }
  for (const mode of ['light', 'dark', 'light'] as const) {
    theme.setThemeMode(mode)
    expect(theme.stage()).toMatchObject({
      ...call, appearance: mode, sheetTextColor: theme.current().textColor,
      sheetBackgroundColor: theme.current().sheetBackgroundColor, linkColor: theme.current().linkColor
    })
    expect(theme.stage()).not.toHaveProperty('backgroundImage')
    expect(theme.current().overlayBackgroundColor).toBe(mode === 'light' ? '#ffffff' : '#202634')
  }
  theme.dispose()
})

it('preserves custom solid backgrounds and foreground colors', () => {
  vi.stubGlobal('uni', {})
  const theme = createCallTheme('light', { backgroundColor: '#bcdcdd', callingBackgroundColor: '#decfab' }, vi.fn())
  expect(theme.stage()).toMatchObject({
    backgroundColor: '#bcdcdd', callingBackgroundColor: '#decfab', surfaceAppearance: 'light', textColor: '#162844'
  })
  theme.dispose()
})
