import { useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { type Brush, squareBrush } from '@/tools/island/terrain/brush'
import { BrushIcon } from './BrushIcon'
import { Tip } from '@/tools/island/ui/Tip'
import { useAnimatedPopover } from '@/tools/island/ui/useAnimatedPopover'

type Props = {
  brush: Brush
  onChange: (brush: Brush) => void
  // Greyed out rather than hidden, so the row does not jump: the mouth has no brush.
  disabled?: boolean
}

export function BrushPicker({ brush, onChange, disabled = false }: Props) {
  const { t } = useTranslation()
  const popoverId = useId()
  const popover = useRef<HTMLDivElement>(null)
  const { open, close } = useAnimatedPopover(popover)

  return (
    <div className="brush-picker" role="group" aria-label={t('brush.sizeShape')}>
      <button
        type="button"
        className="shape brush-size"
        aria-label={t('brush.smaller')}
        disabled={disabled || brush.size === 1}
        onClick={() => onChange(squareBrush(brush.size - 1, brush.rounded))}
      >
        <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h14" />
        </svg>
        <Tip label={t('brush.smaller')} shortcut="^ / [" />
      </button>
      <button
        type="button"
        className="shape brush-current"
        aria-label={t('brush.current', { size: brush.size, shape: t(brush.rounded ? 'brush.roundedDescription' : 'brush.squareDescription') })}
        popoverTarget={popoverId}
        disabled={disabled}
      >
        <BrushIcon brush={brush} />
        <span className="brush-dimensions">{brush.size}×{brush.size}</span>
        <Tip label={t('common.chooseShape')} />
      </button>
      <button
        type="button"
        className="shape brush-size"
        aria-label={t('brush.larger')}
        disabled={disabled}
        onClick={() => onChange(squareBrush(brush.size + 1, brush.rounded))}
      >
        <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h14M12 5v14" />
        </svg>
        <Tip label={t('brush.larger')} shortcut="$ / ]" />
      </button>
      <div ref={popover} id={popoverId} popover="manual" className={open ? 'brush-shapes' : 'brush-shapes closing'} aria-label={t('brush.shape')}>
        {[false, true].map((rounded) => (
          <button
            key={String(rounded)}
            type="button"
            className="shape brush-option"
            aria-pressed={brush.rounded === rounded}
            onClick={() => {
              onChange(squareBrush(brush.size, rounded))
              close()
            }}
          >
            <BrushIcon brush={squareBrush(3, rounded)} />
            {t(rounded ? 'brush.rounded' : 'brush.square')}
          </button>
        ))}
      </div>
    </div>
  )
}
