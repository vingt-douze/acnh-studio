import type { Brush } from './brush'
import { protectedBuildingLevel } from './buildings'
import { type Corner, type Grid, Cover, Shape, Water, inBounds } from './grid'
import { fixInvalidFloors } from './floor'
import { infraMask } from './infrastructure'
import { mouthMask } from './mouths'
import { TreeCell, brokenTreeCorners, treeMask } from './trees'
import { CORNER_OFFSET, OPPOSITE_CORNER, neighbor } from './rules'

// Level 3 can be built but not reached on foot, so it takes no water.
export const MAX_WATER_LEVEL = 2

const SIDES: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]]

// A diagonal is high only at its high corner: its two other vertices sit on the cliff edge.
function vertexHeight(grid: Grid, x: number, y: number, vx: number, vy: number): number {
  const { level, shape } = neighbor(grid, x, y)
  if (shape === Shape.Full) return level
  const [cx, cy] = CORNER_OFFSET[shape]
  return cx === vx && cy === vy ? level : level - 1
}

// Water touches lower terrain, even by a single vertex, only along one
// side whose neighbour is lower. That side is a waterfall. A water corner is never one.
function touchesLowerOnlyByFall(grid: Grid, x: number, y: number, level: number, canFall: boolean): boolean {
  const low: [number, number][] = []
  for (const sy of [-1, 1]) {
    for (const sx of [-1, 1]) {
      if (
        vertexHeight(grid, x + sx, y, -sx, sy) < level ||
        vertexHeight(grid, x, y + sy, sx, -sy) < level ||
        vertexHeight(grid, x + sx, y + sy, -sx, -sy) < level
      ) {
        low.push([sx, sy])
      }
    }
  }
  if (low.length === 0) return true
  if (!canFall || low.length !== 2) return false
  const [[ax, ay], [bx, by]] = low
  if (ax === bx) return neighbor(grid, x + ax, y).level < level
  if (ay === by) return neighbor(grid, x, y + ay).level < level
  return false
}

function isFullWater(grid: Grid, x: number, y: number, level: number): boolean {
  const i = y * grid.width + x
  return inBounds(grid, x, y) && grid.water[i] === Water.Full && grid.levels[i] === level
}

// Full water of the same level, or a waterfall that falls onto this side.
function supportsCorner(grid: Grid, x: number, y: number, level: number, dx: number, dy: number): boolean {
  if (isFullWater(grid, x + dx, y + dy, level)) return true
  if (!isFullWater(grid, x + dx, y + dy, level + 1)) return false
  const side = waterfallSide(grid, x + dx, y + dy)
  return side?.[0] === -dx && side[1] === -dy
}

export function isValidWater(grid: Grid, x: number, y: number): boolean {
  const i = y * grid.width + x
  const water = grid.water[i] as Water
  if (water === Water.Dry) return true
  const level = grid.levels[i]
  if (level > MAX_WATER_LEVEL || grid.shapes[i] !== Shape.Full || grid.island[i] !== Cover.Full) return false
  if (!touchesLowerOnlyByFall(grid, x, y, level, water === Water.Full)) return false
  if (water === Water.Full) return true
  // Like the terrain: both sides of the water triangle touch full water. A water corner is no support.
  const [dx, dy] = CORNER_OFFSET[water]
  return supportsCorner(grid, x, y, level, dx, 0) && supportsCorner(grid, x, y, level, 0, dy)
}

// Like the terrain: water of the same level on a dry side fills the corner,
// if it is full water or the dry side of another corner (V notch).
function closesDrySide(grid: Grid, x: number, y: number, level: number, axis: 0 | 1, away: number): boolean {
  if (!inBounds(grid, x, y)) return false
  const i = y * grid.width + x
  const water = grid.water[i] as Water
  if (water === Water.Dry || grid.levels[i] !== level) return false
  return water === Water.Full || CORNER_OFFSET[water][axis] === away
}

function isFilled(grid: Grid, x: number, y: number, corner: Corner, level: number): boolean {
  const [dx, dy] = CORNER_OFFSET[corner]
  return closesDrySide(grid, x - dx, y, level, 0, -dx) || closesDrySide(grid, x, y - dy, level, 1, -dy)
}

export function waterfallSide(grid: Grid, x: number, y: number): [number, number] | null {
  const i = y * grid.width + x
  if (grid.water[i] !== Water.Full) return null
  for (const [dx, dy] of SIDES) {
    if (neighbor(grid, x + dx, y + dy).level < grid.levels[i]) return [dx, dy]
  }
  return null
}

export function breaksWater(grid: Grid, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (inBounds(grid, x + dx, y + dy) && !isValidWater(grid, x + dx, y + dy)) return true
    }
  }
  return false
}

// An invalid water cell dries up. Drying can break a water corner it supported,
// so repeat until stable. Then fill corners: drying first, as for the terrain.
export function fixInvalidWater(grid: Grid): void {
  const cells: number[] = []
  for (let i = 0; i < grid.water.length; i++) if (grid.water[i] !== Water.Dry) cells.push(i)
  let changed = true
  while (changed) {
    changed = false
    for (const i of cells) {
      const x = i % grid.width
      if (grid.water[i] === Water.Dry || isValidWater(grid, x, (i - x) / grid.width)) continue
      grid.water[i] = Water.Dry
      changed = true
    }
  }
  changed = true
  while (changed) {
    changed = false
    for (const i of cells) {
      const water = grid.water[i] as Water
      if (water === Water.Dry || water === Water.Full) continue
      const x = i % grid.width
      if (!isFilled(grid, x, (i - x) / grid.width, water, grid.levels[i])) continue
      grid.water[i] = Water.Full
      changed = true
    }
  }
}

function addWater(water: Water, corner: Corner | null): Water {
  if (corner === null || water === Water.Full) return Water.Full
  if (water === Water.Dry || water === corner) return corner
  return Water.Full
}

function removeWater(water: Water, corner: Corner | null): Water {
  if (corner === null) return Water.Dry
  const kept = OPPOSITE_CORNER[corner]
  return water === Water.Full || water === kept ? kept : Water.Dry
}

// After the stroke, invalid cells dry up: new water that the rules refuse, and corners
// that lost their support. The water that stays removes the floor under it.
// The water of a mouth, under a bridge or an incline, and in front of an incline stays, even without support.
export function stampWater(grid: Grid, cx: number, cy: number, brush: Brush, add: boolean): void {
  const infra = infraMask(grid)
  const trees = treeMask(grid)
  const mouths = mouthMask(grid)
  const before = grid.water.slice()
  for (const { dx, dy, corner } of brush.cells) {
    const x = cx + dx
    const y = cy + dy
    if (!inBounds(grid, x, y)) continue
    if (add && protectedBuildingLevel(grid, x, y) !== undefined) continue
    const i = y * grid.width + x
    if (infra?.[i] || trees?.[i] === TreeCell.Taken || mouths?.[i]) continue
    const water = grid.water[i] as Water
    grid.water[i] = add ? addWater(water, corner) : removeWater(water, corner)
  }
  const changed = (i: number) => grid.water[i] !== before[i]
  if (trees) for (const i of brokenTreeCorners(grid, changed)) grid.water[i] = before[i]
  fixInvalidWater(grid)
  if ((infra && grid.water.some((w, i) => infra[i] && w !== before[i])) || (trees && brokenTreeCorners(grid, changed).length)) {
    grid.water.set(before)
    return
  }
  fixInvalidFloors(grid)
}
