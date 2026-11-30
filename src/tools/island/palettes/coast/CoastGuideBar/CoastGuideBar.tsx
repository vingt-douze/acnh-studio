import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { type CoastGuide, GUIDE_SLOTS } from '@/tools/island/terrain/coastGuide'
import type { CoastSlot } from '@/tools/island/terrain/coastCatalog'
import { BubbleDrops } from '@/shared/BubbleDrops/BubbleDrops'
import { useBubbleChange } from '@/tools/island/ui/useBubbleChange'
import './CoastGuideBar.css'

type Props = { guide: CoastGuide; drawn: CoastSlot[] | undefined; onComplete: () => void; onFinish: () => void }

// Shown while the guide runs. Once every edge acre has its piece, it can end, or draw again the acres of the last
// random draw.
export function CoastGuideBar({ guide, drawn, onComplete, onFinish }: Props) {
  const { t } = useTranslation()
  const chosen = GUIDE_SLOTS.filter((slot) => guide[slot]).length
  const done = chosen === GUIDE_SLOTS.length
  const ref = useRef<HTMLElement>(null)
  const drops = useBubbleChange(ref, done)
  return (
    <section ref={ref} className={done ? 'guide-bar done' : 'guide-bar'} aria-label={t('guide.title')}>
      {done && (
        <svg className="guide-bar-check" viewBox="0 0 24 24" aria-hidden="true">
          <path d="m6 12.5 4 4L18 8" />
        </svg>
      )}
      <div className="guide-bar-text">
        <strong>{t('guide.title')}</strong>
        <span>{done ? t('guide.done') : t('guide.hint', { chosen, total: GUIDE_SLOTS.length })}</span>
      </div>
      {(!done || drawn?.length) && (
        <button type="button" className="guide-bar-button" onClick={onComplete}>
          <svg className="pill-icon" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="4" y="4" width="16" height="16" rx="4" />
            <circle cx="9" cy="9" r="1.4" />
            <circle cx="15" cy="15" r="1.4" />
            <circle cx="15" cy="9" r="1.4" />
            <circle cx="9" cy="15" r="1.4" />
          </svg>
          {done ? t('guide.redraw') : t('guide.complete')}
        </button>
      )}
      {done && <button type="button" className="guide-bar-button guide-finish" onClick={onFinish}>{t('guide.finish')}</button>}
      {drops > 0 && <BubbleDrops key={drops} />}
    </section>
  )
}
