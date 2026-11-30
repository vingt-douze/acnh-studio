import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { get, set } from 'idb-keyval'
import i18n from './i18n'
import { changeLanguage, getLanguagePreference, initializeLanguage, LanguageLoadError } from './language'
import { browserLanguage, languageCode, LANGUAGES } from './languages'

vi.mock('idb-keyval', () => ({ get: vi.fn(), set: vi.fn() }))

beforeEach(async () => {
  vi.mocked(get).mockResolvedValue(undefined)
  vi.mocked(set).mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { languages: ['en-US', 'fr'] })
  vi.stubGlobal('document', { documentElement: { lang: 'en' } })
  await i18n.changeLanguage('en')
  i18n.removeResourceBundle('fr', 'translation')
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})

describe('language preference', () => {
  it.each([
    [['en-GB', 'fr'], 'en'],
    [['fr-CA', 'en'], 'fr'],
    [['de-DE', 'EN-us'], 'en'],
    [['ja-JP'], 'en'],
    [[], 'en'],
  ] as const)('detects the first supported browser language in %j', (languages, expected) => {
    expect(browserLanguage(languages)).toBe(expected)
  })

  it.each([
    ['es-MX', 'es'], ['zh-Hans', 'zh-CN'], ['zh-CN', 'zh-CN'],
    ['zh-Hant', 'zh-TW'], ['zh-TW', 'zh-TW'], ['zh-HK', 'zh-TW'],
  ])('recognizes the regional form %s before more languages are added', (locale, expected) => {
    expect(languageCode(locale)).toBe(expected)
  })

  it('keeps automatic detection instead of storing the detected language as a manual choice', async () => {
    await initializeLanguage()
    expect(getLanguagePreference()).toBe('auto')
    expect(set).not.toHaveBeenCalled()
    expect(i18n.hasResourceBundle('fr', 'translation')).toBe(false)
    vi.stubGlobal('navigator', { languages: ['fr-CA'] })
    await initializeLanguage()
    expect(i18n.resolvedLanguage).toBe('fr')
  })

  it('keeps an existing saved choice and only loads its catalog once', async () => {
    vi.mocked(get).mockResolvedValue('fr')
    const load = vi.spyOn(LANGUAGES.fr, 'load')
    await initializeLanguage()
    await initializeLanguage()
    expect(getLanguagePreference()).toBe('fr')
    expect(document.documentElement.lang).toBe('fr')
    expect(load).toHaveBeenCalledTimes(1)
    expect(set).not.toHaveBeenCalled()
  })

  it('falls back to English at startup and keeps the previous language if a later download fails', async () => {
    vi.mocked(get).mockResolvedValue('fr')
    vi.spyOn(LANGUAGES.fr, 'load').mockRejectedValue(new Error('Offline'))
    await initializeLanguage()
    expect(i18n.resolvedLanguage).toBe('en')
    await expect(changeLanguage('fr')).rejects.toBeInstanceOf(LanguageLoadError)
    expect(i18n.resolvedLanguage).toBe('en')
    expect(set).not.toHaveBeenCalled()
  })

  it('keeps the latest choice when an earlier catalog finishes loading later', async () => {
    await initializeLanguage()
    let finish: (catalog: Awaited<ReturnType<typeof LANGUAGES.fr.load>>) => void
    vi.spyOn(LANGUAGES.fr, 'load').mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
    const first = changeLanguage('fr')
    await changeLanguage('en')
    finish!((await import('./locales/fr')).fr)
    await first
    expect(i18n.resolvedLanguage).toBe('en')
    expect(document.documentElement.lang).toBe('en')
    expect(set).toHaveBeenCalledExactlyOnceWith('language', 'en')
    await changeLanguage('auto')
    expect(getLanguagePreference()).toBe('auto')
    expect(set).toHaveBeenLastCalledWith('language', 'auto')
  })

  it('continues without storage, reports manual save errors and recovers on the next choice', async () => {
    vi.mocked(get).mockRejectedValue(new Error('IndexedDB unavailable'))
    await initializeLanguage()
    vi.mocked(set).mockRejectedValueOnce(new Error('Storage full'))
    await expect(changeLanguage('fr')).rejects.toThrow('Storage full')
    expect(i18n.resolvedLanguage).toBe('fr')
    await changeLanguage('en')
    expect(set).toHaveBeenLastCalledWith('language', 'en')
  })
})
