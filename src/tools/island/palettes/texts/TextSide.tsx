import { useTranslation } from 'react-i18next'
import { TEXT_COLORS, TEXT_SIZE_ORDER, type TextStyle, stepTextSize } from '@/tools/island/terrain/texts'
import { Tip } from '@/tools/island/ui/Tip'
import './TextSide.css'

const SAMPLE_SIZES = [10, 13, 17]

type Props = {
  style: TextStyle
  onChange: (style: Partial<TextStyle>) => void
}

// The text size, where the other tabs have their brush.
export function TextSide({ style, onChange }: Props) {
  const { t } = useTranslation()
  const index = TEXT_SIZE_ORDER.indexOf(style.size)
  const sizeName = t(`textPicker.sizes.${style.size}`)
  return (
    <div className="brush-picker" role="group" aria-label={t('textPicker.size')}>
      <button
        type="button"
        className="shape brush-size"
        aria-label={t('textPicker.smaller')}
        disabled={index === 0}
        onClick={() => onChange({ size: stepTextSize(style.size, -1) })}
      >
        <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h14" />
        </svg>
        <Tip label={t('textPicker.smaller')} shortcut="^ / [" />
      </button>
      <span className="shape brush-current building-side" role="img" aria-label={t('textPicker.currentSize', { size: sizeName })}>
        <span className="text-sample" style={{ background: TEXT_COLORS[style.color].fill, fontSize: SAMPLE_SIZES[index] }}>Aa</span>
        <span className="brush-dimensions">{sizeName}</span>
      </span>
      <button
        type="button"
        className="shape brush-size"
        aria-label={t('textPicker.larger')}
        disabled={index === TEXT_SIZE_ORDER.length - 1}
        onClick={() => onChange({ size: stepTextSize(style.size, 1) })}
      >
        <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h14M12 5v14" />
        </svg>
        <Tip label={t('textPicker.larger')} shortcut="$ / ]" />
      </button>
    </div>
  )
}
