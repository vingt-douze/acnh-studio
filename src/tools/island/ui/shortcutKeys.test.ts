import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function load(userAgent: string) {
  vi.stubGlobal('navigator', { userAgent })
  return (await import('./shortcutKeys')).shortcutKeys
}

it('keeps the Apple symbols on a Mac', async () => {
  const shortcutKeys = await load('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')
  expect(shortcutKeys('⇧⌘Z')).toBe('⇧⌘Z')
})

it('names Ctrl, Alt and Shift elsewhere', async () => {
  const shortcutKeys = await load('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')
  expect(shortcutKeys('⌘Z')).toBe('Ctrl+Z')
  expect(shortcutKeys('⇧⌘Z')).toBe('Ctrl+Shift+Z')
  expect(shortcutKeys('⌘,')).toBe('Ctrl+,')
  expect(shortcutKeys('⌥↑↓')).toBe('Alt+↑↓')
  expect(shortcutKeys('⌥')).toBe('Alt')
})
