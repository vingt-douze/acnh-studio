import { get, set } from 'idb-keyval'
import i18n, { loadLanguage } from './i18n'
import { browserLanguage, isLanguagePreference, type LanguagePreference } from './languages'

let preference: LanguagePreference = 'auto'
let latestChange = 0
let pendingSave: Promise<void> = Promise.resolve()

export class LanguageLoadError extends Error {}

export function getLanguagePreference(): LanguagePreference {
  return preference
}

function resolveLanguage(value: LanguagePreference) {
  return value === 'auto' ? browserLanguage(navigator.languages) : value
}

export async function initializeLanguage(): Promise<void> {
  const saved: unknown = await get('language').catch(() => undefined)
  preference = isLanguagePreference(saved) ? saved : 'auto'
  let language = resolveLanguage(preference)
  try {
    await loadLanguage(language)
  } catch {
    language = 'en'
  }
  await i18n.changeLanguage(language)
  document.documentElement.lang = language
}

export async function changeLanguage(value: LanguagePreference): Promise<void> {
  const change = ++latestChange
  const language = resolveLanguage(value)
  try {
    await loadLanguage(language)
  } catch {
    if (change === latestChange) throw new LanguageLoadError()
    return
  }
  if (change !== latestChange) return
  preference = value
  await i18n.changeLanguage(language)
  document.documentElement.lang = language
  pendingSave = pendingSave.catch(() => {}).then(() => set('language', value))
  await pendingSave
}
