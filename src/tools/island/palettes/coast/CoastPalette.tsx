import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import waterIcon from '@/tools/island/assets/icons/water.svg'
import { LEVEL_COLORS, SHORE_COLORS, WATER_COLORS } from '@/tools/island/render/levelColors'
import type { Category } from '@/tools/island/terrain/brush'
import { Tip } from '@/tools/island/ui/Tip'

const GROUPS = [
  { label: 'coast.terrain', items: [
    { category: 'terrain', label: 'terrain.island', color: LEVEL_COLORS[0] },
    { category: 'water', label: 'terrain.water', color: WATER_COLORS[1] },
    { category: 'sand', label: 'terrain.sand', color: SHORE_COLORS.beach },
  ] },
  { label: 'coast.rocks', items: [
    { category: 'rock', label: 'terrain.rock', color: SHORE_COLORS.rocks },
    { category: 'tallRock', label: 'terrain.tallRock', color: SHORE_COLORS.tallRocks },
    { category: 'rockSlope', label: 'terrain.rockSlope', color: SHORE_COLORS.rockSlope },
  ] },
] as const

type Props = { category: Category; level: number; onCategory: (category: Category) => void; onIsland: () => void }

export function CoastPalette({ category, level, onCategory, onIsland }: Props) {
  const { t } = useTranslation()
  return (
    <>
      {GROUPS.map((group) => (
        <section className="menu-section" key={group.label}>
          <h2 className="menu-label">{t(group.label)}</h2>
          <div className="levels tile-grid">
            {group.items.map((item) => (
              <button key={item.category} type="button" className="level" aria-pressed={category === item.category && (item.category !== 'terrain' || level === 0)} aria-label={t(item.label)}
                onClick={() => item.category === 'terrain' ? onIsland() : onCategory(item.category)}>
                <span className={`level-tile surface-tile${item.category === 'water' ? ' water-tile' : ''}`} style={{ background: item.color, '--level': 0, '--water-icon': item.category === 'water' ? `url("${waterIcon}")` : undefined } as CSSProperties} />
                <span className="level-label">{t(item.category === 'rock' ? 'coast.low' : item.category === 'tallRock' ? 'coast.high' : item.category === 'rockSlope' ? 'coast.slope' : item.label)}</span>
                <Tip label={t(item.category === 'terrain' ? 'terrain.islandDescription' : item.label)} shortcut={item.category === 'water' ? 'W' : undefined} />
              </button>
            ))}
          </div>
        </section>
      ))}
    </>
  )
}
