import { useTranslation } from 'react-i18next'
import { floorSwatch } from '@/tools/island/render/floorPatterns'
import { FLOOR_COLORS } from '@/tools/island/render/levelColors'
import type { Floor } from '@/tools/island/terrain/grid'
import { FLOORS } from './floorTypes'
import { Tip } from '@/tools/island/ui/Tip'

type Props = {
  floor: Floor
  onChange: (floor: Floor) => void
}

export function FloorPicker({ floor, onChange }: Props) {
  const { t } = useTranslation()
  return (
    <div className="levels tile-grid floors">
      {FLOORS.map((type, i) => (
        <button
          key={type.nameKey}
          type="button"
          className="level"
          aria-pressed={type.floor === floor}
          aria-label={t(type.nameKey)}
          onClick={() => onChange(type.floor)}
        >
          <span
            className="level-tile floor-tile"
            style={{ backgroundColor: FLOOR_COLORS[type.floor][1], backgroundImage: floorSwatch(type.floor) }}
          />
          <span className="level-label">{t(type.nameKey)}</span>
          <Tip label={t(type.pathKey)} shortcut={String(i + 1)} />
        </button>
      ))}
    </div>
  )
}
