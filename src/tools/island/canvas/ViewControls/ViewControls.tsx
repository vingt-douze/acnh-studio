import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { GridLines, RenderMode } from '@/tools/island/render/drawGrid'
import { BubbleDrops } from '@/shared/BubbleDrops/BubbleDrops'
import { Tip } from '@/tools/island/ui/Tip'
import './ViewControls.css'

type Props = {
  opening: boolean
  islands: ReactNode
  minimap?: ReactNode
  lines: GridLines
  onToggleLines: (name: keyof GridLines) => void
  mode: RenderMode
  onToggleMode: () => void
  // Undefined while no screenshot was imported.
  overlay: boolean | undefined
  onToggleOverlay: () => void
  onZoomIn: () => void
  onZoomOut: () => void
  onFit: () => void
}

export function ViewControls({ opening, islands, minimap, lines, onToggleLines, mode, onToggleMode, overlay, onToggleOverlay, onZoomIn, onZoomOut, onFit }: Props) {
  const { t } = useTranslation()
  return (
    <div className="view-dock" data-map-panel>
      {minimap && <div className="pill minimap-pill">{minimap}{opening && <BubbleDrops />}</div>}
      <div className="pill view-controls">
        {opening && <BubbleDrops />}
        {islands}
        <span className="pill-divider" aria-hidden="true" />
        <button
          type="button"
          className="pill-button"
          aria-label={t('view.map')}
          aria-pressed={mode === 'map'}
          onClick={onToggleMode}
        >
          <svg className="pill-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 4.5 4 6.5v13l5-2 6 2 5-2v-13l-5 2-6-2ZM9 4.5v13M15 6.5v13" />
          </svg>
          <Tip label={t('view.map')} shortcut="M" />
        </button>
        <button
          type="button"
          className="pill-button"
          aria-label={t('view.overlay')}
          aria-pressed={overlay === true}
          disabled={overlay === undefined}
          onClick={onToggleOverlay}
        >
          <svg className="pill-icon" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="4" y="5" width="16" height="14" rx="3" />
            <path d="m4.5 16.5 4.5-4.5 4 4 2.5-2.5 4 4" />
            <circle cx="15.5" cy="9.5" r="1.5" />
          </svg>
          <Tip label={t('view.overlay')} shortcut="O" />
        </button>
        <button
          type="button"
          className="pill-button"
          aria-label={t('view.grid')}
          aria-pressed={lines.cells}
          onClick={() => onToggleLines('cells')}
        >
          <svg className="pill-icon" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="4" y="4" width="16" height="16" rx="3" />
            <path d="M9.33 4v16M14.67 4v16M4 9.33h16M4 14.67h16" />
          </svg>
          <Tip label={t('view.grid')} shortcut="G" />
        </button>
        <button
          type="button"
          className="pill-button"
          aria-label={t('view.acres')}
          aria-pressed={lines.acres}
          onClick={() => onToggleLines('acres')}
        >
          <svg className="pill-icon" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="4" y="4" width="16" height="16" rx="3" />
            <path d="M12 4v16M4 12h16" />
          </svg>
          <Tip label={t('view.acres')} shortcut="P" />
        </button>
        <span className="pill-divider" aria-hidden="true" />
        <button type="button" className="pill-button zoom-button" aria-label={t('view.zoomOut')} onClick={onZoomOut}>
          <svg className="pill-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14" />
          </svg>
          <Tip label={t('view.zoomOut')} shortcut="−" />
        </button>
        <button type="button" className="pill-button" aria-label={t('view.fit')} onClick={onFit}>
          <svg className="pill-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 4H7a3 3 0 0 0-3 3v2M15 4h2a3 3 0 0 1 3 3v2M20 15v2a3 3 0 0 1-3 3h-2M4 15v2a3 3 0 0 0 3 3h2" />
          </svg>
          <Tip label={t('view.fit')} shortcut="0" />
        </button>
        <button type="button" className="pill-button zoom-button" aria-label={t('view.zoomIn')} onClick={onZoomIn}>
          <svg className="pill-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14M12 5v14" />
          </svg>
          <Tip label={t('view.zoomIn')} shortcut="+" />
        </button>
      </div>
    </div>
  )
}
