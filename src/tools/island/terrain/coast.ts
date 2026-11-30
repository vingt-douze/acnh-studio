import type { Brush } from './brush'
import { buildingAt, protectedBuildingLevel } from './buildings'
import { fixInvalidFloors } from './floor'
import { type Corner, Cover, Floor, type Grid, Shape, Water, inBounds, within } from './grid'
import { infraMask } from './infrastructure'
import { mouthMask } from './mouths'
import { treeMask } from './trees'
import { OPPOSITE_CORNER } from './rules'

export type ShoreLayer = 'beach' | 'rocks'

// A brush corner adds the triangle that points to the brush centre.
function addCover(cover: Cover, corner: Corner | null): Cover {
  if (corner === null || cover === Cover.Full) return Cover.Full
  if (cover === Cover.None || cover === corner) return corner
  return Cover.Full
}

// A brush corner removes the triangle that points to the centre: the outer one stays.
function removeCover(cover: Cover, corner: Corner | null): Cover {
  if (corner === null) return Cover.None
  const kept = OPPOSITE_CORNER[corner]
  return cover === Cover.Full || cover === kept ? kept : Cover.None
}

// A triangle that crosses the island diagonal cannot be cut into a triangle: it goes.
function outsideIsland(cover: Cover, island: Cover): Cover {
  if (island === Cover.None || cover === Cover.None) return cover
  if (island === Cover.Full) return Cover.None
  const free = OPPOSITE_CORNER[island]
  return cover === Cover.Full || cover === free ? free : Cover.None
}

// The island covers the beach and the rocks: erasing it then shows the ocean.
// The eraser only takes the island from flat, dry ground outside the buildings.
// Neither touches the space around a tree nor the channel of a mouth.
export function stampIsland(grid: Grid, cx: number, cy: number, brush: Brush, add: boolean): void {
  const infra = infraMask(grid)
  const trees = treeMask(grid)
  const mouths = mouthMask(grid)
  for (const { dx, dy, corner } of brush.cells) {
    const x = cx + dx
    const y = cy + dy
    if (!inBounds(grid, x, y)) continue
    const i = y * grid.width + x
    if (trees?.[i] || mouths?.[i]) continue
    if (add) {
      // A building on the beach stays all on sand.
      if (buildingAt(grid, x, y) >= 0) continue
      grid.island[i] = addCover(grid.island[i] as Cover, corner)
      grid.beach[i] = outsideIsland(grid.beach[i] as Cover, grid.island[i] as Cover)
      grid.rocks[i] = outsideIsland(grid.rocks[i] as Cover, grid.island[i] as Cover)
    } else {
      if (grid.levels[i] !== 0 || grid.shapes[i] !== Shape.Full || grid.water[i] !== Water.Dry) continue
      if (protectedBuildingLevel(grid, x, y) !== undefined || infra?.[i]) continue
      grid.island[i] = removeCover(grid.island[i] as Cover, corner)
    }
  }
  fixShoreEdges(grid)
  fixInvalidFloors(grid)
}

// The beach and the rocks lie only where the island leaves the ocean free. A palm keeps its beach, a mouth its sea end,
// a building its ground and front row.
export function stampShore(grid: Grid, cx: number, cy: number, brush: Brush, layer: ShoreLayer | 'tallRocks' | 'rockSlopes', add: boolean): void {
  const cells = grid[layer]
  const trees = treeMask(grid)
  const mouths = mouthMask(grid)
  for (const { dx, dy, corner } of brush.cells) {
    const x = cx + dx
    const y = cy + dy
    if (!inBounds(grid, x, y)) continue
    const i = y * grid.width + x
    // The sand brush may fill the sea under a building's rocks, which wets the sand around it.
    const built = !(layer === 'beach' && add) && protectedBuildingLevel(grid, x, y) !== undefined
    if (trees?.[i] || mouths?.[i] || built) continue
    cells[i] = add
      ? outsideIsland(addCover(cells[i] as Cover, corner), grid.island[i] as Cover)
      : removeCover(cells[i] as Cover, corner)
    if (layer === 'rockSlopes' && add) grid.tallRocks[i] = removeCover(grid.tallRocks[i] as Cover, corner)
    if (layer === 'tallRocks' && add) grid.rockSlopes[i] = removeCover(grid.rockSlopes[i] as Cover, corner)
  }
  fixShoreEdges(grid)
}

// Cliffs stand on a whole island cell. The shore keeps only what the island leaves free.
export function fixInvalidShore(grid: Grid): void {
  for (let i = 0; i < grid.island.length; i++) {
    if (grid.levels[i] > 0 || grid.shapes[i] !== Shape.Full) grid.island[i] = Cover.Full
    grid.beach[i] = outsideIsland(grid.beach[i] as Cover, grid.island[i] as Cover)
    grid.rocks[i] = outsideIsland(grid.rocks[i] as Cover, grid.island[i] as Cover)
  }
  fixShoreEdges(grid)
}

// Sides N, E, S, W that a cover fills, and the triangle that fills sides k and k + 1.
export const SIDES: Record<Cover, readonly boolean[]> = {
  [Cover.None]: [false, false, false, false],
  [Cover.NW]: [true, false, false, true],
  [Cover.NE]: [true, true, false, false],
  [Cover.SE]: [false, true, true, false],
  [Cover.SW]: [false, false, true, true],
  [Cover.Full]: [true, true, true, true],
}
const STEPS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const
const TRIANGLE = [Cover.NE, Cover.SE, Cover.SW, Cover.NW] as const

function union(a: Cover, b: Cover): Cover {
  if (a === Cover.None) return b
  return b === Cover.None || a === b ? a : Cover.Full
}

const OFF = -1

function edgeFix(cover: Cover, near: (Cover | typeof OFF)[]): Cover {
  const sides = SIDES[cover]
  if (cover !== Cover.None && cover !== Cover.Full) {
    if (sides.some((full, k) => full && near[k] !== Cover.Full && near[k] !== OFF)) return Cover.None
    const fills = (k: number) => {
      const n = near[k]
      return n === Cover.Full || (n !== OFF && n !== Cover.None && !SIDES[n][(k + 2) % 4])
    }
    if (sides.some((full, k) => !full && fills(k))) return Cover.Full
    return cover
  }
  // Along the edge of the grid, the cell goes on off the grid, so an inner corner there is rounded. The cells in the
  // corners of the grid stay as they are.
  const off = near.filter((n) => n === OFF).length
  const around = off === 1 ? near.map((n) => (n === OFF ? cover : n)) : near
  for (let k = 0; k < 4; k++) {
    if (around[k] === Cover.Full && around[(k + 1) % 4] === Cover.Full && around[(k + 2) % 4] === Cover.None && around[(k + 3) % 4] === Cover.None) {
      return TRIANGLE[k]
    }
  }
  return cover
}

// Applies the edge rules to one outline until it holds. `set` refuses the cells it can't change. `keep`: a cell that
// holds with this outline does not shrink.
function fixEdges(
  grid: Grid,
  cover: (i: number) => Cover,
  set: (i: number, x: number, y: number, cover: Cover) => boolean,
  keep?: (i: number) => Cover,
): void {
  for (let round = 0; round < 16; round++) {
    let changed = false
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const i = y * grid.width + x
        const current = cover(i)
        const near = (of: (i: number) => Cover) =>
          STEPS.map(([dx, dy]) => (inBounds(grid, x + dx, y + dy) ? of(i + dy * grid.width + dx) : OFF))
        const next = edgeFix(current, near(cover))
        const shrinks = next === Cover.None || current === Cover.Full
        if (keep && next !== current && shrinks && edgeFix(current, near(keep)) === current) continue
        if (next !== current && set(i, x, y, next)) changed = true
      }
    }
    if (!changed) return
  }
}

// The game draws the edge of the island and of the beach like a cliff, and rounds every corner (tested in game). The
// rocks lie on top and do not count as beach. The grass next to them keeps its corner but still fills an inner corner,
// as on the game pieces. The rocks, the channel of a mouth and the space of a tree stay as they are.
export function fixShoreEdges(grid: Grid): void {
  const trees = treeMask(grid)
  const mouths = mouthMask(grid)
  const infra = infraMask(grid)
  const fixed = (i: number) => !!(trees?.[i] || mouths?.[i])
  const sand = (i: number) => union(grid.island[i] as Cover, grid.beach[i] as Cover)
  fixEdges(
    grid,
    (i) => grid.island[i] as Cover,
    (i, x, y, next) => {
      const current = grid.island[i] as Cover
      if (fixed(i) || grid.rocks[i] !== Cover.None || buildingAt(grid, x, y) >= 0) return false
      if (next !== Cover.Full) {
        if (grid.levels[i] !== 0 || grid.shapes[i] !== Shape.Full || grid.water[i] !== Water.Dry) return false
        if (grid.floors[i] !== Floor.None || infra?.[i] || protectedBuildingLevel(grid, x, y) !== undefined) return false
        // The freed part becomes beach when the ground next to it is sand, the ocean otherwise.
        const freed = next === Cover.None ? current : OPPOSITE_CORNER[next as Exclude<Cover, 0 | 5>]
        const onSand = SIDES[freed].some((full, k) => {
          const [dx, dy] = STEPS[k]
          return full && inBounds(grid, x + dx, y + dy) && SIDES[sand(i + dy * grid.width + dx)][(k + 2) % 4]
        })
        grid.beach[i] = onSand ? union(grid.beach[i] as Cover, freed) : outsideIsland(grid.beach[i] as Cover, next)
      }
      grid.island[i] = next
      grid.beach[i] = outsideIsland(grid.beach[i] as Cover, next)
      return true
    },
    (i) => union(grid.island[i] as Cover, grid.rocks[i] as Cover),
  )
  fixEdges(grid, sand, (i, x, y, next) => {
    const island = grid.island[i] as Cover
    if (fixed(i) || !(island === Cover.None || next === Cover.Full || island === next)) return false
    if (next !== Cover.Full && protectedBuildingLevel(grid, x, y) !== undefined) return false
    grid.beach[i] = outsideIsland(next, island)
    return true
  })
  for (let i = 0; i < grid.rocks.length; i++) {
    grid.tallRocks[i] = within(grid.tallRocks[i] as Cover, grid.rocks[i] as Cover)
    grid.rockSlopes[i] = within(grid.rockSlopes[i] as Cover, grid.rocks[i] as Cover)
  }
}

// The tall rock brush lays tall rock on the sea, the sand or the low rock. Its eraser only takes the tall rock away.
export function stampTallRock(grid: Grid, cx: number, cy: number, brush: Brush, add: boolean): void {
  if (add) stampShore(grid, cx, cy, brush, 'rocks', true)
  stampShore(grid, cx, cy, brush, 'tallRocks', add)
}

export function stampRockSlope(grid: Grid, cx: number, cy: number, brush: Brush, add: boolean): void {
  if (add) stampShore(grid, cx, cy, brush, 'rocks', true)
  stampShore(grid, cx, cy, brush, 'rockSlopes', add)
}

export const SandKind = { Dry: 0, Wet: 1, Slope: 2 } as const
export type SandKind = (typeof SandKind)[keyof typeof SandKind]

export function sandKinds(grid: Grid): Uint8Array {
  const kinds = new Uint8Array(grid.width * grid.height)
  for (let i = 0; i < kinds.length; i++) kinds[i] = sandKindAt(grid, i)
  return kinds
}

export function sandKindAt(grid: Grid, i: number): SandKind {
  if (grid.beach[i] === Cover.None) return SandKind.Dry
  return slopeCover(grid, i) !== Cover.None ? SandKind.Slope : wetAt(grid, i) ? SandKind.Wet : SandKind.Dry
}

const VERTEX = [[Cover.NW, Cover.NE], [Cover.SW, Cover.SE]]
const EDGES = [[0, -1, [[0, 0], [1, 0]]], [1, 0, [[1, 0], [1, 1]]], [0, 1, [[0, 1], [1, 1]]], [-1, 0, [[0, 0], [0, 1]]]] as const
const POINTS = [[0, 0], [1, 0], [1, 1], [0, 1]] as const

function hasCorner(cover: Cover, corner: Cover): boolean {
  return cover === Cover.Full || (cover !== Cover.None && cover !== (corner + 1) % 4 + 1)
}

// The part of the sand that is slope. A full cell of sand that the grass touches at one corner point only keeps the slope in
// that corner, so the slope follows the diagonals. A triangle of grass next to the cell touches it only
// where its edges reach. The rules still block the whole cell.
export function slopeCover(grid: Grid, i: number): Cover {
  const beach = grid.beach[i] as Cover
  if (beach === Cover.None) return Cover.None
  if (grid.island[i] !== Cover.None) return beach
  return touchCover(grid, i, (x, y) => (inBounds(grid, x, y) ? grassPart(grid, y * grid.width + x) : Cover.None))
}

// The island without its water, which lies on full island cells: the river is not grass.
function grassPart(grid: Grid, j: number): Cover {
  const water = grid.water[j] as Water
  if (water === Water.Dry) return grid.island[j] as Cover
  return water === Water.Full ? Cover.None : OPPOSITE_CORNER[water as Corner]
}

// The part of the sand that is wet: the game draws a band one cell wide along the foam, with the same diagonals one cell
// inland (points of the game pieces). Rocks lie over that band and do not change it. The rules still see the whole cell as wet.
export function wetCover(grid: Grid, i: number): Cover {
  const beach = grid.beach[i] as Cover
  const [x, y] = [i % grid.width, Math.floor(i / grid.width)]
  if (beach === Cover.None) return Cover.None
  if (seaPart(grid, x, y) !== Cover.None) return beach
  return touchCover(grid, i, (nx, ny) => seaPart(grid, nx, ny))
}

export function wetAt(grid: Grid, i: number): boolean {
  return wetCover(grid, i) !== Cover.None
}

// The foam: a band one cell wide of the ocean along the sand, like the wet sand on the other side.
// The game map draws it like sand, but nothing goes on it (tested in game): it is drawn only. It lies
// under the rocks, so a rock put on it or taken off does not change it.
export function foamCover(grid: Grid, i: number): Cover {
  const [x, y] = [i % grid.width, Math.floor(i / grid.width)]
  const ocean = seaPart(grid, x, y)
  if (ocean === Cover.None || grid.beach[i] !== Cover.None) return ocean
  return touchCover(grid, i, (nx, ny) => (inBounds(grid, nx, ny) ? grid.beach[ny * grid.width + nx] as Cover : Cover.None), ocean)
}

function seaPart(grid: Grid, x: number, y: number): Cover {
  if (!inBounds(grid, x, y)) return Cover.Full
  const j = y * grid.width + x
  const beach = grid.beach[j] as Cover
  if (grid.island[j] !== Cover.None || beach === Cover.Full) return Cover.None
  return beach === Cover.None ? Cover.Full : (beach + 1) % 4 + 1 as Cover
}

// The part `own` of cell `i` (its sand by default) that the part of its neighbours given by `partAt` touches: all of
// `own` along a shared edge, one triangle at a single corner point.
function touchCover(grid: Grid, i: number, partAt: (x: number, y: number) => Cover, own = grid.beach[i] as Cover): Cover {
  const [x, y] = [i % grid.width, Math.floor(i / grid.width)]
  const touches = (dx: number, dy: number, px: number, py: number) => hasCorner(partAt(x + dx, y + dy), VERTEX[py - dy][px - dx])
  if (EDGES.some(([dx, dy, points]) => points.every(([px, py]) => touches(dx, dy, px, py)))) return own
  const corners = POINTS.filter(([px, py]) => [[px - 1, py - 1], [px, py - 1], [px - 1, py], [px, py]].some(([dx, dy]) => (dx || dy) && touches(dx, dy, px, py)))
  if (!corners.length) return Cover.None
  return corners.length === 1 && own === Cover.Full ? VERTEX[corners[0][1]][corners[0][0]] : own
}
