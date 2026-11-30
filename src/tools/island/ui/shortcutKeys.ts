import i18n from '@/i18n/i18n'

export const isApple = /Mac|iPhone|iPad/.test(navigator.userAgent)

const MODIFIERS = { '⌘': 'common.ctrl', '⌥': 'common.alt', '⇧': 'common.shift' } as const

// Shortcuts are written with Apple symbols. Elsewhere ⌘ is Ctrl, as in the key handlers.
export function shortcutKeys(keys: string): string {
  if (isApple) return keys
  const chars = [...keys]
  const modifiers = (Object.keys(MODIFIERS) as (keyof typeof MODIFIERS)[]).filter((key) => chars.includes(key)).map((key) => i18n.t(MODIFIERS[key]))
  return [...modifiers, chars.filter((char) => !(char in MODIFIERS)).join('')].filter(Boolean).join('+')
}
