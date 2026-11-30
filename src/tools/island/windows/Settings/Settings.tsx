import { useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { isLanguagePreference, LANGUAGES, type LanguagePreference } from '@/i18n/languages'
import { EditorDialog } from '@/tools/island/windows/EditorDialog/EditorDialog'
import { ResetIsland } from './ResetIsland'
import type { WheelZoomModifier } from '@/tools/island/canvas/IslandCanvas/IslandCanvas'
import { isApple } from '@/tools/island/ui/shortcutKeys'
import './Settings.css'

type Props = {
  languagePreference: LanguagePreference
  languageLoading: boolean
  onChangeLanguage: (language: LanguagePreference) => void
  open: boolean
  margins: boolean
  minimap: boolean
  free: boolean
  hasOverlay: boolean
  wheelZoomModifier: WheelZoomModifier
  onChangeMargins: (margins: boolean) => void
  onChangeMinimap: (minimap: boolean) => void
  onChangeFree: (free: boolean) => void
  onChangeWheelZoomModifier: (modifier: WheelZoomModifier) => void
  onImport: (file: File) => void
  onImportOverlay: (file: File) => void
  onExport: () => void
  onExportJson: () => void
  onReset: () => Promise<void>
  onClose: () => void
}

export function Settings({
  languagePreference,
  languageLoading,
  onChangeLanguage,
  open,
  margins,
  minimap,
  free,
  hasOverlay,
  wheelZoomModifier,
  onChangeMargins,
  onChangeMinimap,
  onChangeFree,
  onChangeWheelZoomModifier,
  onImport,
  onImportOverlay,
  onExport,
  onExportJson,
  onReset,
  onClose,
}: Props) {
  const { t } = useTranslation()
  const id = useId()
  const fileInput = useRef<HTMLInputElement>(null)
  const overlayInput = useRef<HTMLInputElement>(null)
  return (
    <EditorDialog title={t('common.settings')} className="settings-dialog" open={open} onClose={onClose}>
      <div className="settings-content" role="region" aria-label={t('common.settings')} tabIndex={0}>
        <section aria-labelledby={`${id}-preferences`}>
          <h3 id={`${id}-preferences`} className="menu-label">{t('settings.preferences')}</h3>
          <div className="settings-row" aria-busy={languageLoading}>
            <span>
              <span id={`${id}-language`}>{t(languageLoading ? 'common.loading' : 'settings.language')}</span>
              <small id={`${id}-language-description`} className="settings-description">{t('settings.languageDescription')}</small>
            </span>
            <select
              aria-labelledby={`${id}-language`}
              aria-describedby={`${id}-language-description`}
              value={languagePreference}
              disabled={languageLoading}
              onChange={(e) => {
                const language = e.currentTarget.value
                if (isLanguagePreference(language)) onChangeLanguage(language)
              }}
            >
              <option value="auto">{t('settings.automatic')}</option>
              {Object.entries(LANGUAGES).map(([code, { name }]) => (
                <option key={code} value={code} lang={code}>{name}</option>
              ))}
            </select>
          </div>
          <label className="settings-row">
            <span>
              <span id={`${id}-margins`}>{t('settings.margins')}</span>
              <small id={`${id}-margins-description`} className="settings-description">{t('settings.marginsDescription')}</small>
            </span>
            <input type="checkbox" aria-labelledby={`${id}-margins`} aria-describedby={`${id}-margins-description`} checked={margins} onChange={(e) => onChangeMargins(e.currentTarget.checked)} />
          </label>
          <label className="settings-row">
            <span>
              <span id={`${id}-minimap`}>{t('settings.minimap')}</span>
              <small id={`${id}-minimap-description`} className="settings-description">{t('settings.minimapDescription')}</small>
            </span>
            <input type="checkbox" aria-labelledby={`${id}-minimap`} aria-describedby={`${id}-minimap-description`} checked={minimap} onChange={(e) => onChangeMinimap(e.currentTarget.checked)} />
          </label>
          <label className="settings-row">
            <span>
              <span id={`${id}-pro`}>{t('settings.free')}</span>
              <small id={`${id}-pro-description`} className="settings-description">{t('settings.freeDescription')}</small>
            </span>
            <input type="checkbox" aria-labelledby={`${id}-pro`} aria-describedby={`${id}-pro-description`} checked={free} onChange={(e) => onChangeFree(e.currentTarget.checked)} />
          </label>
          <div className="settings-row">
            <span>
              <span id={`${id}-wheel-zoom`}>{t('settings.wheelZoom')}</span>
              <small id={`${id}-wheel-zoom-description`} className="settings-description">{t('settings.wheelZoomDescription')}</small>
            </span>
            <select
              aria-labelledby={`${id}-wheel-zoom`}
              aria-describedby={`${id}-wheel-zoom-description`}
              value={wheelZoomModifier}
              onChange={(e) => onChangeWheelZoomModifier(e.currentTarget.value === 'option' ? 'option' : 'command')}
            >
              <option value="command">{isApple ? t('settings.command') : t('common.ctrl')}</option>
              <option value="option">{isApple ? t('settings.option') : t('common.alt')}</option>
            </select>
          </div>
        </section>
        <section className="settings-island" aria-labelledby={`${id}-island`}>
          <h3 id={`${id}-island`} className="menu-label">{t('settings.island')}</h3>
          <p className="settings-storage">{t('settings.storage')}</p>
          <div className="settings-actions">
            <div>
              <button type="button" className="settings-action" aria-describedby={`${id}-import-description ${id}-import-replaces`} onClick={() => fileInput.current?.click()}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 3v12m-4-4 4 4 4-4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
                </svg>
                {t('settings.import')}
              </button>
              <p id={`${id}-import-description`} className="settings-description">{t('settings.importDescription')}</p>
              <p id={`${id}-import-replaces`} className="settings-import-replaces">{t('settings.importReplaces')}</p>
            </div>
            <div>
              <button type="button" className="settings-action" aria-describedby={`${id}-export-description`} onClick={onExport}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 15V3m-4 4 4-4 4 4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
                </svg>
                {t('settings.export')}
              </button>
              <p id={`${id}-export-description`} className="settings-description">{t('settings.exportDescription')}</p>
              <button type="button" className="settings-export-json" onClick={onExportJson}>{t('settings.exportJson')}</button>
            </div>
          </div>
          <div className="settings-reference">
            <div>
              <h4 id={`${id}-reference`} className="menu-label">{t('view.overlay')}</h4>
              <p id={`${id}-reference-description`} className="settings-description">{t('settings.referenceDescription')}</p>
            </div>
            <button type="button" aria-labelledby={`${id}-reference-action ${id}-reference`} aria-describedby={`${id}-reference-description`} onClick={() => overlayInput.current?.click()}>
              <span id={`${id}-reference-action`}>{t(hasOverlay ? 'settings.replace' : 'settings.add')}</span>
            </button>
          </div>
          <ResetIsland onReset={onReset} disabled={languageLoading} />
        </section>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="image/*,.json,application/json"
        hidden
        onChange={(e) => {
          const file = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (file) onImport(file)
        }}
      />
      <input
        ref={overlayInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (file) onImportOverlay(file)
        }}
      />
    </EditorDialog>
  )
}
