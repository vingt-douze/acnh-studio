import { type ReactNode, useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { applyGuideChoice, basicIsland, completeGuide, GUIDE_SLOTS } from '@/tools/island/terrain/coastGuide'
import { COAST_SLOTS } from '@/tools/island/terrain/coastCatalog'
import { ACRE_SIZE, type Grid } from '@/tools/island/terrain/grid'
import { BubbleDrops } from '@/shared/BubbleDrops/BubbleDrops'
import { useCloseAfterAnimations } from '@/tools/island/ui/useCloseAfterAnimations'
import { IslandThumbnail } from '@/tools/island/windows/IslandThumbnail'
import './StartWindow.css'

export type StartChoice = 'basic' | 'guide'

type Props = {
  open: boolean
  free: boolean
  busy?: boolean
  onStart: (choice: StartChoice) => void
  onImport: (file: File) => void
  onCancel: () => void
}

type Column = StartChoice | 'import'

const COLUMNS: Column[] = ['basic', 'guide', 'import']

// The guide picture: the west and south acres already have a game piece, the others still wait, one under the pointer
// in the middle of the east side.
const OPEN_SLOTS = GUIDE_SLOTS.filter((slot) => COAST_SLOTS[slot][0] !== 0 && COAST_SLOTS[slot][1] !== 5)

function guidePicture(): Grid {
  const grid = basicIsland()
  completeGuide(grid, () => 0)
  applyGuideChoice(grid, { pieces: {}, resets: OPEN_SLOTS })
  return grid
}

const PREVIEWS = { basic: basicIsland(), guide: guidePicture() }

// Opens on each new island and comes back until a choice is made, even after a reload. A game bubble with its
// droplets and 3 columns, each one a single button with the hover of the rows of "Vos îles".
// The window itself has the focus, so no column has a ring until Tab: Enter starts the guide, Escape cancels.
export function StartWindow({ open, free, busy = false, onStart, onImport, onCancel }: Props) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const titleId = useId()

  // Like EditorDialog: it closes once its fade ends, and a failed import opens it again.
  useEffect(() => {
    const d = dialog.current
    if (!d || !open) return
    if (!d.open) d.showModal()
    d.focus({ preventScroll: true })
  }, [open])
  useCloseAfterAnimations(dialog, !open)

  function choose(column: Column) {
    if (!open || busy) return
    if (column === 'import') file.current?.click()
    else onStart(column)
  }

  const art = (grid: Grid, width: number) => <IslandThumbnail grid={grid} width={width} />

  const pictures: Record<Column, ReactNode> = {
    basic: art(PREVIEWS.basic, 168),
    guide: (
      <div className="start-guide-art">
        {art(PREVIEWS.guide, 168)}
        <svg viewBox={`0 0 ${7 * ACRE_SIZE} ${6 * ACRE_SIZE}`} aria-hidden="true">
          {OPEN_SLOTS.map((slot) => {
            const [x, y] = COAST_SLOTS[slot]
            return (
              <rect
                key={slot}
                className={x === 6 && y === 2 ? 'hovered' : undefined}
                x={x * ACRE_SIZE + 1}
                y={y * ACRE_SIZE + 1}
                width={ACRE_SIZE - 2}
                height={ACRE_SIZE - 2}
                rx={2}
              />
            )
          })}
        </svg>
      </div>
    ),
    import: (
      <div className="start-photos" aria-hidden="true">
        <span className="start-photo" />
        <span className="start-photo">{art(PREVIEWS.basic, 112)}</span>
        <svg className="start-photo-badge" viewBox="0 0 24 24">
          <path d="M12 16V5m-4.5 4.5L12 5l4.5 4.5M5 19h14" />
        </svg>
      </div>
    ),
  }
  const texts: Record<Column, [string, string]> = {
    basic: [t('start.blank'), t('start.blankDescription')],
    guide: [t('start.guide'), t('start.guideDescription')],
    import: [t('start.import'), t('start.importDescription')],
  }

  return (
    <dialog
      ref={dialog}
      className={open ? 'start-window' : 'start-window closing'}
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget && open && !busy) onStart('guide')
      }}
      onCancel={(e) => {
        // A file picker closed without a file sends `cancel` too, and it bubbles up here.
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        if (open && !busy) onCancel()
      }}
    >
      <div className="start-window-content">
        <h2 id={titleId} className="start-title">{t('start.title')}</h2>
        <div className="start-cards">
          {COLUMNS.map((column) => (
            <button
              key={column}
              type="button"
              className="start-card"
              disabled={busy}
              onClick={() => choose(column)}
            >
              <span className="start-art">{pictures[column]}</span>
              <span className="start-card-title">{texts[column][0]}</span>
              <span className="start-card-text">{texts[column][1]}</span>
              <span className="start-card-foot">{column === 'basic' && !free && t('start.turnsPro')}</span>
            </button>
          ))}
        </div>
        <button type="button" className="start-button start-cancel" disabled={busy} onClick={() => open && !busy && onCancel()}>
          {t('naming.cancel')}
        </button>
        <input
          ref={file}
          type="file"
          accept="image/*,.json,application/json"
          hidden
          onChange={(e) => {
            const picked = e.target.files?.[0]
            e.target.value = ''
            if (picked) onImport(picked)
          }}
        />
      </div>
      <BubbleDrops />
    </dialog>
  )
}
