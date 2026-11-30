import { type Cell, type Corner, type Grid, Shape, getCell, inBounds, setCell } from './grid'

export const CORNER_OFFSET: Record<Corner, [number, number]> = {
  [Shape.NW]: [-1, -1],
  [Shape.NE]: [1, -1],
  [Shape.SE]: [1, 1],
  [Shape.SW]: [-1, 1],
}

export const OPPOSITE_CORNER: Record<Corner, Corner> = {
  [Shape.NW]: Shape.SE,
  [Shape.NE]: Shape.SW,
  [Shape.SE]: Shape.NW,
  [Shape.SW]: Shape.NE,
}

// Outside the grid counts as ground (level 0).
export function neighbor(grid: Grid, x: number, y: number): Cell {
  return inBounds(grid, x, y) ? getCell(grid, x, y) : { level: 0, shape: Shape.Full }
}

function isFullAtLeast(cell: Cell, level: number): boolean {
  return cell.shape === Shape.Full && cell.level >= level
}

// As in the game, both sides of a diagonal's high part must touch a full cell.
// Another diagonal is not a support. The corner cell between them can be ground.
export function isValidCell(grid: Grid, x: number, y: number): boolean {
  const cell = getCell(grid, x, y)
  if (cell.shape === Shape.Full) return true
  const [dx, dy] = CORNER_OFFSET[cell.shape]
  return (
    isFullAtLeast(neighbor(grid, x + dx, y), cell.level) &&
    isFullAtLeast(neighbor(grid, x, y + dy), cell.level)
  )
}

// A cliff rises one level at a time: the 8 neighbours differ by at most one level.
// A diagonal counts at its high level, so a rounded corner can sit next to N+1.
export function respectsStep(grid: Grid, x: number, y: number): boolean {
  const { level } = getCell(grid, x, y)
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (Math.abs(neighbor(grid, x + dx, y + dy).level - level) > 1) return false
    }
  }
  return true
}

// A bad import can leave cells more than one level apart that lock each other. A change may
// shrink such a gap, so the eraser can always clear them. On valid terrain, this is the one level rule.
export function widensStep(before: Grid, after: Grid, x: number, y: number): boolean {
  if (respectsStep(after, x, y)) return false
  const level = getCell(after, x, y).level
  const old = getCell(before, x, y).level
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const gap = Math.abs(neighbor(after, x + dx, y + dy).level - level)
      if (gap > 1 && gap > Math.abs(neighbor(before, x + dx, y + dy).level - old)) return true
    }
  }
  return false
}

// `away` is the direction from the diagonal to this neighbour, on `axis`.
// A neighbour whose high side faces the diagonal is left to isValidCell.
function closesLowSide(cell: Cell, level: number, axis: 0 | 1, away: number): boolean {
  if (cell.level < level) return false
  return cell.shape === Shape.Full || CORNER_OFFSET[cell.shape][axis] === away
}

// A low side must face lower ground. In the game, a cliff placed against it
// straightens the diagonal, so two low sides can't face each other (V notch).
function isStraightened(grid: Grid, x: number, y: number, corner: Corner, level: number): boolean {
  const [dx, dy] = CORNER_OFFSET[corner]
  return (
    closesLowSide(neighbor(grid, x - dx, y), level, 0, -dx) ||
    closesLowSide(neighbor(grid, x, y - dy), level, 1, -dy)
  )
}

// An invalid diagonal drops to full at its low level; a straightened one becomes full at its level. Repeat until
// stable: each change removes a diagonal, so the loop ends. Highest level first: a level N diagonal that drops can
// still support a level N-1 neighbour. Within a level, drops come before straightening (V notch).
export function fixInvalidCells(grid: Grid): void {
  const diagonals: number[] = []
  let top = 0
  for (let i = 0; i < grid.shapes.length; i++) {
    if (grid.shapes[i] === Shape.Full) continue
    diagonals.push(i)
    top = Math.max(top, grid.levels[i])
  }
  for (; top > 0; top--) {
    const atLevel = diagonals.filter((i) => grid.levels[i] === top)
    while (fixLevel(grid, atLevel, top, false));
    while (fixLevel(grid, atLevel, top, true));
  }
}

function fixLevel(grid: Grid, cells: number[], level: number, straighten: boolean): boolean {
  let changed = false
  for (const i of cells) {
    const shape = grid.shapes[i] as Shape
    if (shape === Shape.Full) continue
    const x = i % grid.width
    const y = (i - x) / grid.width
    if (!straighten && !isValidCell(grid, x, y)) {
      setCell(grid, x, y, { level: level - 1, shape: Shape.Full })
    } else if (straighten && isStraightened(grid, x, y, shape, level)) {
      setCell(grid, x, y, { level, shape: Shape.Full })
    } else {
      continue
    }
    changed = true
  }
  return changed
}
