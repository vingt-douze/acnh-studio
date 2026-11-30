import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import type { fr } from './locales/fr'
import { en } from './locales/en'
import { LANGUAGES } from './languages'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation'
    resources: { translation: typeof fr }
  }
}

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en } },
  lng: 'en',
  fallbackLng: 'en',
  supportedLngs: Object.keys(LANGUAGES),
  initAsync: false,
  interpolation: { escapeValue: false },
})

export default i18n

export async function loadLanguage(language: keyof typeof LANGUAGES): Promise<void> {
  if (!i18n.hasResourceBundle(language, 'translation')) {
    i18n.addResourceBundle(language, 'translation', await LANGUAGES[language].load())
  }
}
