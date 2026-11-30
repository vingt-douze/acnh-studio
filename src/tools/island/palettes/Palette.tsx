import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import waterIcon from '@/tools/island/assets/icons/water.svg'
import { LEVEL_COLORS, WATER_COLORS } from '@/tools/island/render/levelColors'
import type { Category } from '@/tools/island/terrain/brush'
import { Tip } from '@/tools/island/ui/Tip'
import { CoastPalette } from './coast/CoastPalette'

const LEVELS = [1, 2, 3]

type Props = {
  level: number
  category: Category
  free: boolean
  onChange: (level: number) => void
  onCategory: (category: Category) => void
}

export function Palette({ level, category, free, onChange, onCategory }: Props) {
  const { t } = useTranslation()
  return (
    <>
      <section className="menu-section">
        <h2 className="menu-label">{t('terrain.levels')}</h2>
        <div className="levels tile-grid">
          {LEVELS.map((value, i) => (
            <button
              key={value}
              type="button"
              className="level"
              aria-pressed={category === 'terrain' && i + 1 === level}
              aria-label={t('terrain.level', { level: value })}
              onClick={() => onChange(i + 1)}
            >
              <span
                className="level-tile"
                style={
                  { background: LEVEL_COLORS[i + 1], '--level': i + 1 } as CSSProperties
                }
              />
              <span className="level-label">{i + 1}</span>
              <Tip label={t('terrain.level', { level: value })} shortcut={String(i + 1)} />
            </button>
          ))}
        </div>
      </section>
      {free ? <CoastPalette level={level} category={category} onCategory={onCategory} onIsland={() => onChange(0)} /> : <section className="menu-section">
        <h2 className="menu-label">{t('coast.terrain')}</h2>
        <div className="levels tile-grid">
          <button type="button" className="level" aria-pressed={category === 'water'} aria-label={t('terrain.water')} onClick={() => onCategory('water')}>
            <span className="level-tile surface-tile water-tile" style={{ background: WATER_COLORS[1], '--water-icon': `url("${waterIcon}")` } as CSSProperties} />
            <span className="level-label">{t('terrain.water')}</span>
            <Tip label={t('terrain.water')} shortcut="W" />
          </button>
        </div>
      </section>}
    </>
  )
}
