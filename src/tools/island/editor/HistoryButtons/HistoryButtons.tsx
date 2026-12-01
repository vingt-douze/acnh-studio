import { useTranslation } from 'react-i18next'
import { BubbleDrops } from '@/shared/BubbleDrops/BubbleDrops'
import { Tip } from '@/tools/island/ui/Tip'
import { shortcutKeys } from '@/tools/island/ui/shortcutKeys'
import './HistoryButtons.css'

type Props = {
  opening: boolean
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
}

export function HistoryButtons({ opening, canUndo, canRedo, onUndo, onRedo }: Props) {
  const { t } = useTranslation()
  return (
    <div className="pill history" data-map-panel>
      {opening && <BubbleDrops />}
      <button type="button" className="pill-button" aria-label={t('common.undo')} disabled={!canUndo} onClick={onUndo}>
        <svg className="pill-icon" viewBox="0 0 24 24" aria-hidden="true">
          <polygon points="4,9.5 10.5,4 10.5,15" />
          <path d="M10 9.5h4.5a5 5 0 0 1 0 10H10" />
        </svg>
        <Tip label={t('common.undo')} shortcut={shortcutKeys('⌘Z')} />
      </button>
      <button type="button" className="pill-button" aria-label={t('common.redo')} disabled={!canRedo} onClick={onRedo}>
        <svg className="pill-icon" viewBox="0 0 24 24" aria-hidden="true">
          <polygon points="20,9.5 13.5,4 13.5,15" />
          <path d="M14 9.5H9.5a5 5 0 0 0 0 10H14" />
        </svg>
        <Tip label={t('common.redo')} shortcut={shortcutKeys('⇧⌘Z')} />
      </button>
    </div>
  )
}
