import type { Brush } from './brush'
import { SandKind, sandKindAt } from './coast'
import { type Corner, type Grid, Cover, Floor, Shape, Water, inBounds } from './grid'
import { inclineCells } from './infrastructure'
import { treeMask } from './trees'
import { CORNER_OFFSET, OPPOSITE_CORNER } from './rules'

// Level 3 can't be reached on foot, as for water.
const MAX_FLOOR_LEVEL = 2

type FloorCell = { floor: Floor; shape: Shape }

const NO_FLOOR: FloorCell = { floor: Floor.None, shape: Shape.Full }

// No floor on a cliff diagonal. No floor on water either, even on the dry half of a corner,
// nor off the island. A custom design also lies on the beach, but not on its slope (a player's report).
function canHoldFloor(grid: Grid, i: number, floor: Floor): boolean {
  if (floor === Floor.Custom && grid.island[i] === Cover.None && grid.beach[i] === Cover.Full &&
    grid.rocks[i] === Cover.None && sandKindAt(grid, i) !== SandKind.Slope) return true
  return grid.shapes[i] === Shape.Full && grid.water[i] === Water.Dry && grid.levels[i] <= MAX_FLOOR_LEVEL &&
    grid.island[i] === Cover.Full
}

function setFloor(grid: Grid, i: number, { floor, shape }: FloorCell): void {
  grid.floors[i] = floor
  grid.floorShapes[i] = shape
}

function isFloorToward(grid: Grid, x: number, y: number, floor: number, level: number, axis: 0 | 1, side: number): boolean {
  if (!inBounds(grid, x, y)) return false
  const i = y * grid.width + x
  if (grid.floors[i] !== floor || grid.levels[i] !== level) return false
  const shape = grid.floorShapes[i] as Shape
  return shape === Shape.Full || CORNER_OFFSET[shape][axis] === side
}

// Like water: both full sides of a corner touch floor of the same type and level. Unlike the terrain,
// a corner with its full side facing counts, so 2 corners make a half circle (tested in game).
function isSupported(grid: Grid, x: number, y: number): boolean {
  const i = y * grid.width + x
  const [dx, dy] = CORNER_OFFSET[grid.floorShapes[i] as Corner]
  const floor = grid.floors[i]
  const level = grid.levels[i]
  return isFloorToward(grid, x + dx, y, floor, level, 0, -dx) && isFloorToward(grid, x, y + dy, floor, level, 1, -dy)
}

// Like the terrain: floor of the same type on an empty side fills the corner,
// if it is a full floor or the empty side of another corner (V notch).
function isFilled(grid: Grid, x: number, y: number): boolean {
  const i = y * grid.width + x
  const [dx, dy] = CORNER_OFFSET[grid.floorShapes[i] as Corner]
  const floor = grid.floors[i]
  const level = grid.levels[i]
  return (
    isFloorToward(grid, x - dx, y, floor, level, 0, -dx) ||
    isFloorToward(grid, x, y - dy, floor, level, 1, -dy)
  )
}

// Filling only turns corners into full floor, so the passes visit only the corners found at the start.
function fillCorners(grid: Grid): void {
  const corners: number[] = []
  for (let i = 0; i < grid.floors.length; i++) {
    if (grid.floors[i] !== Floor.None && grid.floorShapes[i] !== Shape.Full) corners.push(i)
  }
  let changed = true
  while (changed) {
    changed = false
    for (const i of corners) {
      const x = i % grid.width
      if (grid.floorShapes[i] === Shape.Full || !isFilled(grid, x, (i - x) / grid.width)) continue
      grid.floorShapes[i] = Shape.Full
      changed = true
    }
  }
}

// Removes the floors that can't lie where they are, then fills corners. A corner
// needs no support once created, so a corner without support stays.
export function fixInvalidFloors(grid: Grid): void {
  for (let i = 0; i < grid.floors.length; i++) {
    if (grid.floors[i] !== Floor.None && !canHoldFloor(grid, i, grid.floors[i] as Floor)) setFloor(grid, i, NO_FLOOR)
  }
  fillCorners(grid)
}

function addFloor(cell: FloorCell, floor: Floor, corner: Corner | null): FloorCell {
  if (corner === null) return { floor, shape: Shape.Full }
  if (cell.floor === Floor.None) return { floor, shape: corner }
  if (cell.floor !== floor || cell.shape === corner) return cell
  return { floor, shape: Shape.Full }
}

function removeFloor(cell: FloorCell, corner: Corner | null): FloorCell {
  if (corner === null || cell.floor === Floor.None) return NO_FLOOR
  const kept = OPPOSITE_CORNER[corner]
  return cell.shape === Shape.Full || cell.shape === kept ? { floor: cell.floor, shape: kept } : NO_FLOOR
}

function inclineTaken(grid: Grid): Set<number> {
  const taken = new Set<number>()
  for (const incline of grid.inclines) for (const [x, y] of inclineCells(incline)) taken.add(y * grid.width + x)
  return taken
}

export function stampFloor(grid: Grid, cx: number, cy: number, brush: Brush, floor: Floor): void {
  const created: number[] = []
  const inclines = floor === Floor.None ? undefined : inclineTaken(grid)
  const trees = treeMask(grid, 0)
  for (const { dx, dy, corner } of brush.cells) {
    const x = cx + dx
    const y = cy + dy
    if (!inBounds(grid, x, y)) continue
    const i = y * grid.width + x
    // A path goes under the land ends of a bridge (tested in the game), not on an incline, but the eraser
    // may clear one laid before it. A palm keeps its sand path.
    if (!canHoldFloor(grid, i, floor === Floor.None ? grid.floors[i] as Floor : floor) || inclines?.has(i) || trees?.[i]) continue
    const before: FloorCell = { floor: grid.floors[i] as Floor, shape: grid.floorShapes[i] as Shape }
    const after = floor === Floor.None ? removeFloor(before, corner) : addFloor(before, floor, corner)
    setFloor(grid, i, after)
    if (after.shape !== Shape.Full && (after.floor !== before.floor || after.shape !== before.shape)) created.push(i)
  }
  // A corner needs support only when it is created. A new corner can support another,
  // so removing one can break its neighbour: repeat until stable.
  let changed = true
  while (changed) {
    changed = false
    for (const i of created) {
      const x = i % grid.width
      if (grid.floors[i] === Floor.None || isSupported(grid, x, (i - x) / grid.width)) continue
      setFloor(grid, i, NO_FLOOR)
      changed = true
    }
  }
  fillCorners(grid)
}
