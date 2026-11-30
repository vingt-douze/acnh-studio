import { en } from './locales/en'

export const LANGUAGES = {
  en: { name: 'English', load: async () => en },
  fr: { name: 'Français', load: () => import('./locales/fr').then(({ fr }) => fr) },
} as const

export type Language = keyof typeof LANGUAGES
export type LanguagePreference = Language | 'auto'

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && Object.hasOwn(LANGUAGES, value)
}

export function isLanguagePreference(value: unknown): value is LanguagePreference {
  return value === 'auto' || isLanguage(value)
}

export function languageCode(locale: string): string {
  try {
    const parsed = new Intl.Locale(locale)
    return parsed.language === 'zh' ? (parsed.maximize().script === 'Hant' ? 'zh-TW' : 'zh-CN') : parsed.language
  } catch {
    return locale.toLowerCase().split('-')[0]
  }
}

export function browserLanguage(languages: readonly string[]): Language {
  for (const locale of languages) {
    const code = languageCode(locale)
    if (isLanguage(code)) return code
  }
  return 'en'
}
