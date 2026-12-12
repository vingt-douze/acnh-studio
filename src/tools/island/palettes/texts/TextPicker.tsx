import { useTranslation } from 'react-i18next'
import { TEXT_COLORS, type TextColor, type TextStyle } from '@/tools/island/terrain/texts'
import { Tip } from '@/tools/island/ui/Tip'

type Props = {
  style: TextStyle
  onChange: (style: Partial<TextStyle>) => void
}

export function TextPicker({ style, onChange }: Props) {
  const { t } = useTranslation()
  return (
    <section className="menu-section">
      <h2 className="menu-label">{t('textPicker.color')}</h2>
      <div className="levels tile-grid floors">
        {(Object.keys(TEXT_COLORS) as TextColor[]).map((color, i) => {
          const { fill, nameKey } = TEXT_COLORS[color]
          return (
            <button
              key={color}
              type="button"
              className="level"
              aria-pressed={color === style.color}
              aria-label={t(nameKey)}
              onClick={() => onChange({ color })}
            >
              <span className="level-tile floor-tile" style={{ backgroundColor: fill }} />
              <span className="level-label">{t(nameKey)}</span>
              <Tip label={t(nameKey)} shortcut={String(i + 1)} />
            </button>
          )
        })}
      </div>
    </section>
  )
}
