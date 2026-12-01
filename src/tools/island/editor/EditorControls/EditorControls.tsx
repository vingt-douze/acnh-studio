import { useTranslation } from 'react-i18next'
import { BubbleDrops } from '@/shared/BubbleDrops/BubbleDrops'
import { Tip } from '@/tools/island/ui/Tip'
import { shortcutKeys } from '@/tools/island/ui/shortcutKeys'
import './EditorControls.css'

export function EditorControls({ opening, onSettings, onHelp }: { opening: boolean; onSettings: () => void; onHelp: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="pill editor-controls" data-map-panel>
      {opening && <BubbleDrops />}
      <button type="button" className="pill-button" aria-label={t('common.settings')} aria-haspopup="dialog" onClick={onSettings}>
        <svg className="pill-icon" viewBox="0 0 24 24" aria-hidden="true" style={{ strokeWidth: 2 }}>
          <path d="M10 3h4l.6 2.6 2 .9L19 5l2 3.5-1.8 1.9v2.2l1.8 1.9-2 3.5-2.4-.8-2 .9L14 21h-4l-.6-2.9-2-.9-2.4.8-2-3.5 1.8-1.9v-2.2L3 8.5 5 5l2.4 1.5 2-.9Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
        <Tip label={t('common.settings')} shortcut={shortcutKeys('⌘,')} />
      </button>
      <button type="button" className="pill-button" aria-label={t('common.help')} aria-haspopup="dialog" onClick={onHelp}>
        <svg className="pill-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M8.5 9a3.5 3.5 0 1 1 5 3.17c-.9.42-1.5 1.17-1.5 2.17V15M12 19.5v.01" />
        </svg>
        <Tip label={t('common.help')} shortcut="?" />
      </button>
    </div>
  )
}
