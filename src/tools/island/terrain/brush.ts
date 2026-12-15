import { protectedBuildingLevel } from './buildings'
import { stampIsland } from './coast'
import { type Cell, type Corner, type Grid, Cover, Floor, Shape, Water, getCell, inBounds, setCell } from './grid'
import { InfraCell, infraMask } from './infrastructure'
import { TreeCell, brokenTreeCorners, treeMask } from './trees'
import { OPPOSITE_CORNER, fixInvalidCells, widensStep } from './rules'
import { breaksWater } from './water'

export type Brush = {
  size: number
  rounded: boolean
  cells: { dx: number; dy: number; corner: Corner | null }[]
}

// A rounded corner paints only the triangle that points to the centre.
export function squareBrush(size: number, rounded: boolean): Brush {
  const min = -Math.floor(size / 2)
  const max = min + size - 1
  const cells: Brush['cells'] = []
  for (let dy = min; dy <= max; dy++) {
    for (let dx = min; dx <= max; dx++) {
      const isCorner = rounded && size > 1 && (dx === min || dx === max) && (dy === min || dy === max)
      const corner = !isCorner
        ? null
        : dy === min
          ? dx === min ? Shape.SE : Shape.SW
          : dx === min ? Shape.NE : Shape.NW
      cells.push({ dx, dy, corner })
    }
  }
  return { size, rounded, cells }
}

export const BRUSHES = {
  '1x1': squareBrush(1, false),
  // Alone on flat ground every corner lacks support, so nothing changes.
  // It only acts where the terrain already holds the corners up.
  '2x2-rounded': squareBrush(2, true),
  '2x2': squareBrush(2, false),
  '3x3': squareBrush(3, true),
} satisfies Record<string, Brush>

// Odd sizes: the cell under the pointer. Even sizes: the cell SE of the nearest grid vertex.
export function brushAnchor(p: number, size: number): number {
  return size % 2 === 1 ? Math.floor(p) : Math.round(p)
}

export function paintCorner(cell: Cell, level: number, corner: Corner): Cell {
  if (cell.level < level) return { level, shape: corner }
  if (cell.level === level) {
    if (cell.shape === Shape.Full || cell.shape === corner) return cell
    return { level, shape: Shape.Full }
  }
  // Lowering: the high part that survives is the opposite triangle.
  const kept = OPPOSITE_CORNER[corner]
  if (cell.shape === Shape.Full) return { level: cell.level, shape: kept }
  if (cell.shape === kept) return cell
  return { level, shape: Shape.Full }
}

// Like the game, refuse the cells that would put two levels side by side.
// A refused cell keeps its old value, which can refuse a neighbour in turn.
// Each part of a cell moves one level per stroke at most (a diagonal's low part is
// one level down). Without this limit, a stroke that covers a whole level 2 patch could drop
// it to ground, and a corner could cut level 2 down to 1.
function isWithinOneLevel({ level, shape }: Cell, target: number): boolean {
  const low = shape === Shape.Full ? level : level - 1
  return level - target <= 1 && target - low <= 1
}

export function stampBrush(
  grid: Grid,
  cx: number,
  cy: number,
  level: number,
  brush: Brush = BRUSHES['3x3'],
  canTouch: (cell: Cell) => boolean = () => true,
): void {
  let stamp = brush.cells.map(({ dx, dy, corner }) => ({ x: cx + dx, y: cy + dy, corner }))
    .filter(({ x, y }) => {
      if (!inBounds(grid, x, y)) return false
      // The terrain under water keeps its level.
      if (grid.water[y * grid.width + x] !== Water.Dry) return false
      if (grid.island[y * grid.width + x] !== Cover.Full) return false
      const cell = getCell(grid, x, y)
      return isWithinOneLevel(cell, level) && canTouch(cell)
    })
    .map(({ x, y, corner }) => ({
      i: y * grid.width + x,
      x,
      y,
      cell: corner === null ? { level, shape: Shape.Full } : paintCorner(getCell(grid, x, y), level, corner),
    }))
  const infra = infraMask(grid)
  const trees = treeMask(grid)
  while (stamp.length > 0) {
    // The grid already follows the rules (loadIsland fixes it), so a stamp that changes no cell changes nothing.
    if (stamp.every(({ i, cell }) => grid.levels[i] === cell.level && grid.shapes[i] === cell.shape)) return
    const trial: Grid = { ...grid, levels: grid.levels.slice(), shapes: grid.shapes.slice() }
    for (const { x, y, cell } of stamp) setCell(trial, x, y, cell)
    fixInvalidCells(trial)
    const changed: number[] = []
    const refused = new Set<number>()
    for (let i = 0; i < trial.levels.length; i++) {
      if (trial.levels[i] === grid.levels[i] && trial.shapes[i] === grid.shapes[i]) continue
      changed.push(i)
      const x = i % grid.width
      const y = Math.floor(i / grid.width)
      const protectedLevel = protectedBuildingLevel(grid, x, y)
      const breaksBuilding = protectedLevel !== undefined &&
        (trial.levels[i] !== protectedLevel || trial.shapes[i] !== Shape.Full)
      const offIsland = grid.island[i] !== Cover.Full
      // The cliff under an incline top may change: the foot rows, kept as they are, hold it within one level.
      const underInfra = infra?.[i] === InfraCell.Footprint || infra?.[i] === InfraCell.InclineFront
      if (offIsland || breaksBuilding || underInfra || trees?.[i] === TreeCell.Taken || widensStep(grid, trial, x, y) ||
        breaksWater(trial, x, y)) refused.add(i)
    }
    if (trees) for (const i of brokenTreeCorners(trial, (j) => changed.includes(j))) refused.add(i)
    if (refused.size === 0) {
      // The floor goes away with the terrain under it.
      for (const i of changed) {
        grid.floors[i] = Floor.None
        grid.floorShapes[i] = Shape.Full
      }
      grid.levels.set(trial.levels)
      grid.shapes.set(trial.shapes)
      return
    }
    const kept = stamp.filter(({ i }) => !refused.has(i))
    // The fix cascade broke a rule elsewhere: refuse the whole stamp.
    if (kept.length === stamp.length) return
    stamp = kept
  }
}

export type Tool = 'brush' | 'eraser'
export type ActiveTool = Tool | 'cursor'
export type Category = 'terrain' | 'water' | 'rock' | 'tallRock' | 'rockSlope' | 'sand' | 'coastTemplate' | 'floor' | 'buildings' | 'infrastructure' | 'trees' | 'texts' | 'fences'

// The brush only raises terrain up to `level`. The eraser only lowers the cells
// whose top is at `level`, by one level. Neither touches the other levels.
// Level 0 is the island itself: erasing it shows the ocean.
export function applyTool(
  grid: Grid,
  cx: number,
  cy: number,
  tool: Tool,
  level: number,
  brush: Brush,
): void {
  if (level === 0) stampIsland(grid, cx, cy, brush, tool === 'brush')
  else if (tool === 'brush') stampBrush(grid, cx, cy, level, brush, (cell) => cell.level <= level)
  else stampBrush(grid, cx, cy, level - 1, brush, (cell) => cell.level === level)
}
