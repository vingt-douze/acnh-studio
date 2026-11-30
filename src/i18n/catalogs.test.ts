import { beforeEach, afterEach, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import i18n, { loadLanguage } from './i18n'
import { LANGUAGES } from './languages'
import { en } from './locales/en'
import { Settings } from '@/tools/island/windows/Settings/Settings'
import { Help } from '@/tools/island/windows/Help/Help'
import { TREE_TYPES, FRUITS, CROPS, FLOWER_COLORS } from '@/tools/island/terrain/trees'
import { BUILDING_TYPES, PLAYER_HOUSE_SIZES } from '@/tools/island/terrain/buildings'
import { BRIDGE_TYPES, INCLINE_TYPES } from '@/tools/island/terrain/infrastructure'
import { FLOORS } from '@/tools/island/palettes/floor/floorTypes'

beforeEach(async () => { await loadLanguage('fr') })
afterEach(() => i18n.changeLanguage('en'))

function flatten(node: object, prefix = ''): Record<string, string> {
  return Object.fromEntries(Object.entries(node).flatMap(([key, value]) => {
    const path = `${prefix}${key}`
    return typeof value === 'string' ? [[path, value]] : Object.entries(flatten(value, `${path}.`))
  }))
}

it('provides the same nonempty messages and interpolation variables in every language', async () => {
  const source = flatten(en)
  const message = (key: string) => key.replace(/_(zero|one|two|few|many|other)$/, '')
  const variables = (text: string) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1]).sort()
  for (const catalog of Object.values(LANGUAGES)) {
    const translated = flatten(await catalog.load())
    expect([...new Set(Object.keys(translated).map(message))].sort()).toEqual([...new Set(Object.keys(source).map(message))].sort())
    for (const [key, text] of Object.entries(translated)) {
      expect(text.trim(), key).not.toBe('')
      const original = source[key] ?? source[`${message(key)}_other`]
      expect(variables(text), key).toEqual(variables(original))
    }
  }
})

it.each(['fr', 'en'])('translates every palette label in %s', (language) => {
  const specs = [...Object.values(BUILDING_TYPES), ...Object.values(TREE_TYPES), ...Object.values(BRIDGE_TYPES), ...Object.values(INCLINE_TYPES)]
  const keys = [
    ...specs.map((spec) => spec.nameKey),
    ...Object.values(TREE_TYPES).map((spec) => spec.shortKey),
    ...[...Object.values(BRIDGE_TYPES), ...Object.values(INCLINE_TYPES)].map((spec) => spec.shortKey),
    ...Object.values(FRUITS), ...Object.values(CROPS), ...Object.values(FLOWER_COLORS), ...Object.values(PLAYER_HOUSE_SIZES),
    ...FLOORS.flatMap((floor) => [floor.nameKey, floor.pathKey]),
  ]
  for (const key of keys) expect(i18n.getResource(language, 'translation', key), key).toBeTypeOf('string')
})

it('uses each language’s plural rules', async () => {
  await i18n.changeLanguage('en')
  expect(i18n.t('refusals.limits.bridge', { count: 1 })).toBe('Limit reached: the game allows up to 1 bridge.')
  expect(i18n.t('refusals.limits.bridge', { count: 2 })).toBe('Limit reached: the game allows up to 2 bridges.')
  await i18n.changeLanguage('fr')
  expect(i18n.t('refusals.limits.bridge', { count: 1 })).toBe('Limite atteinte : le jeu permet 1 pont au maximum.')
  expect(i18n.t('refusals.limits.bridge', { count: 2 })).toBe('Limite atteinte : le jeu permet 2 ponts au maximum.')
})

it.each([
  ['fr', 'Réglages', 'Langue', 'Fermer', 'Bon à savoir'],
  ['en', 'Settings', 'Language', 'Close', 'Good to know'],
] as const)('renders settings and help in %s', async (language, settings, label, close, tips) => {
  await i18n.changeLanguage(language)
  const noop = () => {}
  const html = renderToStaticMarkup(createElement(Settings, {
    open: false, margins: true, minimap: true, free: false, hasOverlay: false, wheelZoomModifier: 'command',
    languagePreference: language, languageLoading: false,
    onChangeLanguage: noop, onChangeMargins: noop, onChangeMinimap: noop, onChangeFree: noop, onChangeWheelZoomModifier: noop,
    onImport: noop, onImportOverlay: noop, onExport: noop, onExportJson: noop, onReset: async () => {}, onClose: noop,
  }))
  expect(html).toContain(settings)
  expect(html).toContain(label)
  expect(html).toContain(close)
  const help = renderToStaticMarkup(createElement(Help, { open: false, wheelZoomModifier: 'command', free: false, onClose: noop }))
  expect(help).toContain(tips)
})
