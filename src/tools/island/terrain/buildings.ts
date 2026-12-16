import type { ParseKeysWithoutVariables } from 'i18next'
import { SandKind, sandKindAt } from './coast'
import { Cover, type Grid, Shape, Water } from './grid'
import { infraMask, isUnderInfra } from './infrastructure'
import { OPPOSITE_CORNER } from './rules'
import { needsSpace } from './trees'

type Rect = { x: number; y: number; width: number; height: number }

// `player`: the players' homes. `movable`: Tom Nook can move them. `fixed`: they never move once placed.
export type BuildingSection = 'player' | 'movable' | 'fixed'

// `width`, `height`: footprint in cells. `max`: how many the island can hold, counted over all types of
// the same `group` (the type itself by default). `inner`: the building itself inside a larger footprint,
// relative to its top-left cell. `parts`: the cells it takes when not the whole footprint, the rest keeps its ground.
// `frontClearance`: rows at the front reserved for placement but left visible on the map.
// `offshore`: built over the sea, it may leave the grid sideways and skips the ground rules.
// `coastal`: on the coast, its footprint may mix grass, sand, rocks and sea, and it has no front row.
// `mapIconY`: row of the centre of the game map icon from the top, the middle of the rows before `frontClearance` by default.
export type BuildingSpec = {
  nameKey: ParseKeysWithoutVariables
  section: BuildingSection
  width: number
  height: number
  max: number
  group?: string
  inner?: Rect
  frontClearance?: number
  parts?: Rect[]
  offshore?: boolean
  coastal?: boolean
  mapIconY?: number
}

// Kapp'n's pier with the 3.0 hotel, measured in game: a 19×2 walkway, a 6×8 platform, 4 walkway cells past it.
// The fence columns are left out so they do not look free.
const PIER = { width: 19, height: 10, walkway: { x: 0, y: 8, width: 19, height: 2 } }
const HOTEL_PLATFORM = { x: 9, y: 0, width: 6, height: 8 }
const HOTEL = { ...HOTEL_PLATFORM, height: 4 }
const westOf = (r: Rect): Rect => ({ ...r, x: PIER.width - r.x - r.width })

// The deck lies on the rock of the pieces S_Airport_L_00 and S_Airport_R_00.
const AIRPORT_WALKWAY = { x: 0, y: 0, width: 2, height: 3 }
const AIRPORT_DECK = { x: 0, y: 3, width: 10, height: 6 }

// Resident Services: its 12×10 plaza.
// The first player house has the footprint of the upgraded one. Key order is the menu order.
const SPECS = {
  playerTent: {
    nameKey: 'buildings.playerTent',
    section: 'player',
    width: 5,
    height: 4,
    max: 8,
    group: 'playerHouse',
    frontClearance: 1,
  },
  playerHouseTiny: {
    nameKey: 'buildings.playerHouseTiny',
    section: 'player',
    width: 5,
    height: 4,
    max: 8,
    group: 'playerHouse',
    frontClearance: 1,
  },
  playerHouseSmall: {
    nameKey: 'buildings.playerHouseSmall',
    section: 'player',
    width: 5,
    height: 4,
    max: 8,
    group: 'playerHouse',
    frontClearance: 1,
  },
  playerHouse: {
    nameKey: 'buildings.playerHouse',
    section: 'player',
    width: 5,
    height: 4,
    max: 8,
    group: 'playerHouse',
    frontClearance: 1,
  },
  // The museum has no free row in front: paths cannot go on any of its 4 rows (tested in game).
  museum: { nameKey: 'buildings.museum', section: 'movable', width: 7, height: 4, max: 1 },
  nookShop: { nameKey: 'buildings.nookShop', section: 'movable', width: 7, height: 4, max: 1 },
  ableSisters: {
    nameKey: 'buildings.ableSisters',
    section: 'movable',
    width: 5,
    height: 4,
    max: 1,
    frontClearance: 1,
    // The map centres this icon on all 4 rows, the free row too (measured in game).
    mapIconY: 2,
  },
  campsite: {
    nameKey: 'buildings.campsite',
    section: 'movable',
    width: 4,
    height: 4,
    max: 1,
    frontClearance: 1,
    mapIconY: 2,
  },
  villagerHouse: {
    nameKey: 'buildings.villagerHouse',
    section: 'movable',
    width: 4,
    height: 4,
    max: 10,
    frontClearance: 1,
  },
  residentServices: {
    nameKey: 'buildings.residentServices',
    section: 'fixed',
    width: 12,
    height: 10,
    max: 1,
    inner: { x: 3, y: 1, width: 6, height: 4 },
  },
  airport: {
    nameKey: 'buildings.airport',
    section: 'fixed',
    width: 10,
    height: 9,
    max: 1,
    inner: { ...AIRPORT_DECK, height: 5.5 },
    parts: [AIRPORT_WALKWAY, AIRPORT_DECK],
    coastal: true,
  },
  hotelPierEast: {
    nameKey: 'buildings.hotelPierEast',
    section: 'fixed',
    width: PIER.width,
    height: PIER.height,
    max: 1,
    group: 'hotelPier',
    inner: HOTEL,
    parts: [PIER.walkway, HOTEL_PLATFORM],
    offshore: true,
  },
  hotelPierWest: {
    nameKey: 'buildings.hotelPierWest',
    section: 'fixed',
    width: PIER.width,
    height: PIER.height,
    max: 1,
    group: 'hotelPier',
    inner: westOf(HOTEL),
    parts: [PIER.walkway, westOf(HOTEL_PLATFORM)],
    offshore: true,
  },
} satisfies Record<string, BuildingSpec>
export type BuildingType = keyof typeof SPECS
export const BUILDING_TYPES: Record<BuildingType, BuildingSpec> = SPECS

export const PLAYER_HOUSE_SIZES = {
  playerHouseTiny: 'houseSizes.playerHouseTiny',
  playerHouseSmall: 'houseSizes.playerHouseSmall',
  playerHouse: 'houseSizes.playerHouse',
} as const satisfies Partial<Record<BuildingType, string>>

export type PlayerHouseType = keyof typeof PLAYER_HOUSE_SIZES
export const PLAYER_HOUSE_TILE = 'playerHouseTiny'
export const PLAYER_HOUSES = Object.keys(PLAYER_HOUSE_SIZES) as PlayerHouseType[]

export function isBuildingType(value: unknown): value is BuildingType {
  return typeof value === 'string' && Object.hasOwn(BUILDING_TYPES, value)
}

export function isPlayerHouse(value: unknown): value is PlayerHouseType {
  return typeof value === 'string' && Object.hasOwn(PLAYER_HOUSE_SIZES, value)
}

export function stepHouseSize(type: PlayerHouseType, step: -1 | 1): PlayerHouseType {
  const count = PLAYER_HOUSES.length
  return PLAYER_HOUSES[(PLAYER_HOUSES.indexOf(type) + step + count) % count]
}

// The two sides of the pier share one palette tile, and R swaps them while placing.
const MIRRORS: Partial<Record<BuildingType, BuildingType>> = { hotelPierEast: 'hotelPierWest', hotelPierWest: 'hotelPierEast' }

export function mirrorOf(type: BuildingType): BuildingType {
  return MIRRORS[type] ?? type
}

export const BUILDING_TILES = (Object.keys(BUILDING_TYPES) as BuildingType[]).filter(
  (type, index, all) => (type === PLAYER_HOUSE_TILE || !isPlayerHouse(type)) && all.indexOf(mirrorOf(type)) >= index,
)

// Fixed buildings are placed once, so they get no digit shortcut.
export const BUILDING_SHORTCUTS = BUILDING_TILES.filter((type) => BUILDING_TYPES[type].section !== 'fixed')

export type Building = { type: BuildingType; x: number; y: number }

export function footprintParts(type: BuildingType): Rect[] {
  const { width, height, parts } = BUILDING_TYPES[type]
  return parts ?? [{ x: 0, y: 0, width, height }]
}

export function buildingSurfaceParts(type: BuildingType): Rect[] {
  const { width, height, frontClearance } = BUILDING_TYPES[type]
  return frontClearance ? [{ x: 0, y: 0, width, height: height - frontClearance }] : footprintParts(type)
}

export function mapIconY(type: BuildingType): number {
  const { height, frontClearance = 0, mapIconY: y } = BUILDING_TYPES[type]
  return y ?? (height - frontClearance) / 2
}

// Top-left cell range of a footprint: inside the grid, or sideways out of it down to one column for offshore types.
export function clampOrigin(grid: Grid, type: BuildingType, x: number, y: number): [number, number] {
  const { width, height, offshore } = BUILDING_TYPES[type]
  const [minX, maxX] = offshore ? [1 - width, grid.width - 1] : [0, grid.width - width]
  return [Math.min(maxX, Math.max(minX, x)), Math.min(grid.height - height, Math.max(0, y))]
}

// Odd sizes centre on the cell under the pointer, even sizes on the nearest grid line.
export function buildingOrigin(grid: Grid, type: BuildingType, px: number, py: number): [number, number] {
  const { width, height } = BUILDING_TYPES[type]
  const start = (p: number, size: number) => (size % 2 === 1 ? Math.floor(p) : Math.round(p)) - Math.floor(size / 2)
  return clampOrigin(grid, type, start(px, width), start(py, height))
}

// With `gap` 1, footprints that touch with no cell between them are too close. With 0, only overlapping ones.
function tooClose(a: Building, b: Building, gap: number): boolean {
  return footprintParts(a.type).some((pa) =>
    footprintParts(b.type).some(
      (pb) =>
        a.x + pa.x < b.x + pb.x + pb.width + gap &&
        b.x + pb.x < a.x + pa.x + pa.width + gap &&
        a.y + pa.y < b.y + pb.y + pb.height + gap &&
        b.y + pb.y < a.y + pa.y + pa.height + gap,
    ),
  )
}

// A building never covers a bridge or an incline.
function onInfrastructure(grid: Grid, { type, x, y }: Building): boolean {
  const mask = infraMask(grid)
  if (!mask) return false
  return footprintParts(type).some((p) => {
    for (let cy = Math.max(0, y + p.y); cy < Math.min(grid.height, y + p.y + p.height); cy++) {
      for (let cx = Math.max(0, x + p.x); cx < Math.min(grid.width, x + p.x + p.width); cx++) {
        if (isUnderInfra(mask[cy * grid.width + cx])) return true
      }
    }
    return false
  })
}

// No tree on the row in front of a land building. None on the footprint or next to it. A bush may be next to it.
// `free`: only none on the footprint.
function onTree(grid: Grid, { type, x, y }: Building, free: boolean): boolean {
  const { width, height, offshore } = BUILDING_TYPES[type]
  const covers = (tx: number, ty: number, r: number) =>
    footprintParts(type).some((p) => tx >= x + p.x - r && tx < x + p.x + p.width + r && ty >= y + p.y - r && ty < y + p.y + p.height + r) ||
    (!free && !offshore && ty === y + height && tx >= x && tx < x + width)
  return grid.trees.some((t) => covers(t.x, t.y, !free && needsSpace(t) ? 1 : 0))
}

export type BuildingRefusal =
  | 'limit' | 'outside' | 'tooClose' | 'overlap' | 'onInfrastructure' | 'tree' | 'fence' | 'offIsland' | 'mixedGround' | 'water' | 'notFlat'
  | 'blockedFront' | 'wetSand' | 'beachSlope'

type Ground = 'island' | 'beach' | 'both'

function groundOf(grid: Grid, i: number): Ground | undefined {
  const island = grid.island[i] as Cover
  if (island === Cover.Full) return 'island'
  const free = island === Cover.None ? Cover.Full : OPPOSITE_CORNER[island]
  if (grid.rocks[i] !== Cover.None || grid.beach[i] !== free) return undefined
  return island === Cover.None ? 'beach' : 'both'
}

// The footprint is all island or all beach (tested in game). The front row may mix them. `coast` takes any ground.
function cellRefusal(grid: Grid, i: number, level: number, ground: Ground | 'coast' | undefined): BuildingRefusal | undefined {
  if (ground !== 'coast') {
    const here = groundOf(grid, i)
    if (!here) return 'offIsland'
    if (ground && here !== ground) return 'mixedGround'
  }
  if (grid.water[i] !== Water.Dry) return 'water'
  if (grid.levels[i] !== level || grid.shapes[i] !== Shape.Full) return 'notFlat'
}

/**
 * The footprint is flat (full cells, one level), dry, and all on the island or all on the beach. It leaves a gap of one cell to other buildings.
 * The row in front of the footprint must be flat and dry at the same level.
 * Offshore types skip the ground and front row rules and may leave the grid sideways if one column stays in. No bridge or incline under it.
 * Coastal types may mix grass, sand, rocks and sea, and have no front row. No wet sand in the footprint. No beach slope.
 * No tree on the row in front, on the footprint or next to it.
 * @param skip index in `grid.buildings` of the building being moved, ignored by the gap rule.
 * @param free Pro mode: no gap to other buildings or trees, no rule for the front row.
 */
export function buildingRefusal(grid: Grid, type: BuildingType, x: number, y: number, skip = -1, free = false): BuildingRefusal | undefined {
  const { width, height, offshore, coastal } = BUILDING_TYPES[type]
  const [cx0, cy0] = clampOrigin(grid, type, x, y)
  if (cx0 !== x || cy0 !== y) return 'outside'
  const at = { type, x, y }
  if (grid.buildings.some((b, i) => i !== skip && tooClose(at, b, free ? 0 : 1))) return free ? 'overlap' : 'tooClose'
  if (onInfrastructure(grid, at)) return 'onInfrastructure'
  if (onTree(grid, at, free)) return 'tree'
  if (grid.fences.some((f) => footprintParts(type).some((p) => f.x >= x + p.x && f.x < x + p.x + p.width && f.y >= y + p.y && f.y < y + p.y + p.height))) return 'fence'
  if (offshore) return undefined
  const parts = footprintParts(type)
  const first = (y + parts[0].y) * grid.width + x + parts[0].x
  const level = grid.levels[first]
  const ground = coastal ? 'coast' : groundOf(grid, first) === 'beach' ? 'beach' : 'island'
  for (const p of parts) {
    for (let cy = y + p.y; cy < y + p.y + p.height; cy++) {
      for (let cx = x + p.x; cx < x + p.x + p.width; cx++) {
        const refusal = cellRefusal(grid, cy * grid.width + cx, level, ground)
        if (refusal) return refusal
      }
    }
  }
  if (!free && !coastal && y + height < grid.height) {
    for (let cx = x; cx < x + width; cx++) if (cellRefusal(grid, (y + height) * grid.width + cx, level, undefined)) return 'blockedFront'
  }
  // No slope between grass and beach, in both modes. No wet sand, outside Pro mode.
  if (ground !== 'beach') return undefined
  const kinds = []
  for (let cy = y; cy < y + height; cy++) for (let cx = x; cx < x + width; cx++) kinds.push(sandKindAt(grid, cy * grid.width + cx))
  if (kinds.includes(SandKind.Slope)) return 'beachSlope'
  if (kinds.includes(SandKind.Wet) && !free) return 'wetSand'
  return undefined
}

export function canPlaceBuilding(grid: Grid, type: BuildingType, x: number, y: number, skip = -1, free = false): boolean {
  return !buildingRefusal(grid, type, x, y, skip, free)
}

// The level to preserve in the cells a land building takes and the row directly in front.
export function protectedBuildingLevel(grid: Grid, x: number, y: number): number | undefined {
  for (const b of grid.buildings) {
    const { offshore, coastal } = BUILDING_TYPES[b.type]
    if (offshore) continue
    const parts = footprintParts(b.type)
    const front = coastal ? 0 : 1
    if (parts.some((p) => x >= b.x + p.x && x < b.x + p.x + p.width && y >= b.y + p.y && y < b.y + p.y + p.height + front)) {
      return grid.levels[(b.y + parts[0].y) * grid.width + b.x + parts[0].x]
    }
  }
}

export function isLocked(building: Building, free: boolean): boolean {
  return !free && BUILDING_TYPES[building.type].section === 'fixed'
}

export function buildingAt(grid: Grid, x: number, y: number): number {
  return grid.buildings.findIndex((b) =>
    footprintParts(b.type).some(
      (p) => x >= b.x + p.x && x < b.x + p.x + p.width && y >= b.y + p.y && y < b.y + p.y + p.height,
    ),
  )
}

// No rule: a dragged building goes anywhere it may be placed, and the drop checks the rules.
export function moveBuilding(grid: Grid, index: number, x: number, y: number): void {
  const { type } = grid.buildings[index]
  const [cx, cy] = clampOrigin(grid, type, x, y)
  grid.buildings = grid.buildings.map((b, i) => (i === index ? { type, x: cx, y: cy } : b))
}

export function groupOf(type: BuildingType): string {
  return BUILDING_TYPES[type].group ?? type
}

export function placedCount(buildings: Building[], type: BuildingType): number {
  return buildings.filter((b) => groupOf(b.type) === groupOf(type)).length
}

/**
 * A unique building placed again moves, and takes the new type of its group (the other side of the pier).
 * Other types are added until the limit of their group, then refused. A refused spot changes nothing.
 * @param free Pro mode: no limit, every building placed is added.
 */
export function placeBuilding(grid: Grid, type: BuildingType, x: number, y: number, free = false): BuildingRefusal | undefined {
  const { max } = BUILDING_TYPES[type]
  const existing = max === 1 && !free ? grid.buildings.findIndex((b) => groupOf(b.type) === groupOf(type)) : -1
  if (!free && existing < 0 && placedCount(grid.buildings, type) >= max) return 'limit'
  const refusal = buildingRefusal(grid, type, x, y, existing, free)
  if (refusal) return refusal
  const at = { type, x, y }
  grid.buildings = existing >= 0 ? grid.buildings.map((b, i) => (i === existing ? at : b)) : [...grid.buildings, at]
}
