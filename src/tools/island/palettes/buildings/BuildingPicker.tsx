import { useTranslation } from 'react-i18next'
import type { ParseKeysWithoutVariables } from 'i18next'
import { BUILDING_ART } from '@/tools/island/render/buildingArt'
import { BUILDING_FILL, BUILDING_STROKE } from '@/tools/island/render/levelColors'
import {
  BUILDING_SHORTCUTS,
  BUILDING_TILES,
  BUILDING_TYPES,
  PLAYER_HOUSE_TILE,
  type Building,
  type BuildingSection,
  type BuildingType,
  type PlayerHouseType,
  footprintParts,
  groupOf,
  mirrorOf,
  placedCount,
} from '@/tools/island/terrain/buildings'
import { Tip } from '@/tools/island/ui/Tip'

const SECTIONS: { id: BuildingSection; title: ParseKeysWithoutVariables }[] = [
  { id: 'player', title: 'buildingPicker.player' },
  { id: 'movable', title: 'buildingPicker.movable' },
  { id: 'fixed', title: 'buildingPicker.fixed' },
]
// As tall as the level tiles of Remod'île. The width follows the footprint, so tiles do not compare across buildings.
const TILE_HEIGHT = 48
// Keep the centred row still when a taller house drawing takes less width at 48px high.
const HOUSE_TILE_WIDTH = 74
// Footprints up to 5:4 (homes, Resident Services) show as squares, like the tiles of the other tabs.
const SQUARE_RATIO = 5 / 4
// Hex alpha of the see-through part of a footprint: 0.45, like PLAZA_OPACITY in drawGrid.ts.
const SEE_THROUGH_ALPHA = '73'

type Props = {
  building: BuildingType
  house: PlayerHouseType
  buildings: Building[]
  free: boolean
  onChange: (building: BuildingType) => void
}

// Two tiles side by side across the 240px menu, inside its 18px padding and the 20px gap. Wider footprints (the pier) shrink.
const MAX_TILE_WIDTH = (240 - 2 * 18 - 20) / 2

function tileSize(type: BuildingType): [number, number] {
  const { width, height } = BUILDING_TYPES[type]
  if (width / height <= SQUARE_RATIO) return [TILE_HEIGHT, TILE_HEIGHT]
  const w = (width * TILE_HEIGHT) / height
  return w <= MAX_TILE_WIDTH ? [w, TILE_HEIGHT] : [MAX_TILE_WIDTH, (MAX_TILE_WIDTH * height) / width]
}

function tileBackground(type: BuildingType): string {
  const { width, height, inner, parts } = BUILDING_TYPES[type]
  if (!inner && !parts) return BUILDING_FILL
  const [tileWidth, tileHeight] = tileSize(type)
  const x = (n: number) => `${(n * tileWidth) / width}px`
  const y = (n: number) => `${(n * tileHeight) / height}px`
  const layers = (inner ? [inner] : footprintParts(type)).map(
    (r) => `linear-gradient(${BUILDING_FILL}, ${BUILDING_FILL}) ${x(r.x)} ${y(r.y)} / ${x(r.width)} ${y(r.height)} no-repeat`,
  )
  return [...layers, inner ? `${BUILDING_FILL}${SEE_THROUGH_ALPHA}` : 'transparent'].join(', ')
}

// A type of the section when all its types share one limit (the player homes), so the count goes by the title.
function sharedLimitType(types: BuildingType[]): BuildingType | undefined {
  const [first] = types
  const shared = types.length > 1 && types.every((t) => BUILDING_TYPES[t].max > 1 && groupOf(t) === groupOf(first))
  return shared ? first : undefined
}

function remaining(buildings: Building[], type: BuildingType): string {
  const { max } = BUILDING_TYPES[type]
  // Pro mode may go past the limit.
  return `${Math.max(0, max - placedCount(buildings, type))}/${max}`
}

export function BuildingPicker({ building, house, buildings, free, onChange }: Props) {
  const { t } = useTranslation()
  return SECTIONS.filter(({ id }) => free || id !== 'fixed').map(({ id, title }) => {
    const types = BUILDING_TILES.filter((type) => BUILDING_TYPES[type].section === id)
    const shared = sharedLimitType(types)
    return (
      <section key={id} className="menu-section">
        <h2 className="menu-label">
          {t(title)}
          {shared && <span className="section-count">{remaining(buildings, shared)}</span>}
        </h2>
        <div className="levels buildings">
          {types.map((tile) => {
            const isHouse = tile === PLAYER_HOUSE_TILE
            const type = isHouse ? house : mirrorOf(tile) === building ? building : tile
            const { nameKey, max } = BUILDING_TYPES[type]
            const label = t(isHouse ? 'buildingPicker.house' : nameKey)
            const shortcut = BUILDING_SHORTCUTS.indexOf(tile) + 1
            const art = BUILDING_ART[type]
            return (
              <button
                key={tile}
                type="button"
                className="level"
                aria-pressed={type === building}
                aria-label={label}
                onClick={() => onChange(isHouse ? tile : type)}
              >
                {/* A drawing shows whole, at its own ratio. A plain tile takes the ratio of the footprint. */}
                <span
                  className="level-tile building-tile"
                  style={
                    art
                      ? { width: isHouse ? HOUSE_TILE_WIDTH : 'auto', borderWidth: 0 }
                      : {
                          width: tileSize(type)[0],
                          height: tileSize(type)[1],
                          background: tileBackground(type),
                          borderColor: BUILDING_TYPES[type].parts ? 'transparent' : BUILDING_STROKE,
                        }
                  }
                >
                  {art && <img className="building-art" src={art} alt="" />}
                  {max > 1 && !shared && <span className="building-max">{remaining(buildings, type)}</span>}
                </span>
                <Tip label={label} shortcut={shortcut ? String(shortcut) : undefined} />
              </button>
            )
          })}
        </div>
      </section>
    )
  })
}
