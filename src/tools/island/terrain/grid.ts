import type { Building } from './buildings'
import type { CoastPieceDef, CoastSlot } from './coastCatalog'
import type { CoastPiece } from './coastPieces'
import type { Fence } from './fences'
import type { Bridge, Incline } from './infrastructure'
import type { Mouth } from './mouths'
import type { IslandText } from './texts'
import type { Tree } from './trees'

export const ACRE_SIZE = 16
export const ACRES_X = 7
export const ACRES_Y = 6
export const GRID_WIDTH = ACRES_X * ACRE_SIZE
export const GRID_HEIGHT = ACRES_Y * ACRE_SIZE

// A diagonal shape names the corner where its high triangle sits.
// The high triangle is at `level`, the other half at `level - 1`.
export const Shape = {
  Full: 0,
  NW: 1,
  NE: 2,
  SE: 3,
  SW: 4,
} as const
export type Shape = (typeof Shape)[keyof typeof Shape]
export type Corner = Exclude<Shape, typeof Shape.Full>

export type Cell = { level: number; shape: Shape }

// Water lies on the terrain at `levels`, shape Full. A corner names its water triangle, like Shape.
export const Water = {
  Dry: 0,
  NW: 1,
  NE: 2,
  SE: 3,
  SW: 4,
  Full: 5,
} as const
export type Water = (typeof Water)[keyof typeof Water]

// A floor lies on a full, dry cell. A corner in `floorShapes` names the floor triangle. An empty cell keeps Shape.Full.
// The values are stable in the save format.
export const Floor = {
  None: 0,
  Stone: 1,
  Dirt: 2,
  Wood: 3,
  DarkDirt: 4,
  Sand: 5,
  Brick: 6,
  TerraCotta: 7,
  Custom: 8,
  ArchedTile: 9,
} as const
export type Floor = (typeof Floor)[keyof typeof Floor]

// Where a shore layer covers a cell: nothing, one triangle (same corners as Shape), or all of it.
// The ocean lies under everything. The beach and the rocks lie on it, and the island covers them all:
// island and shore never share a part of a cell. The rocks may lie on the beach.
export const Cover = {
  None: 0,
  NW: 1,
  NE: 2,
  SE: 3,
  SW: 4,
  Full: 5,
} as const
export type Cover = (typeof Cover)[keyof typeof Cover]

export type Grid = {
  width: number
  height: number
  levels: Uint8Array
  shapes: Uint8Array
  water: Uint8Array
  floors: Uint8Array
  floorShapes: Uint8Array
  island: Uint8Array
  beach: Uint8Array
  rocks: Uint8Array
  // Players cannot walk on tall rock (tested in game). Tall rock and slope stay inside `rocks` (`within`).
  tallRocks: Uint8Array
  // Nothing goes on a rock slope (tested in game). Tall rock lies over it.
  rockSlopes: Uint8Array
  buildings: Building[]
  bridges: Bridge[]
  inclines: Incline[]
  trees: Tree[]
  fences: Fence[]
  texts: IslandText[]
  mouths: Mouth[]
  coastPieces: CoastPiece[]
  coastGuide?: Partial<Record<CoastSlot, string>>
  // The acres of the guide filled by the last random draw: a new draw changes only them.
  guideDrawn?: CoastSlot[]
}

export function within(part: Cover, rock: Cover): Cover {
  return part === Cover.None || rock === Cover.Full || part === rock ? part : part === Cover.Full ? rock : Cover.None
}

export function layRockParts(grid: Grid, i: number, piece: CoastPieceDef, row: number, col: number): void {
  grid.tallRocks[i] = within(Number(piece.tall[row][col]) as Cover, grid.rocks[i] as Cover)
  grid.rockSlopes[i] = within(Number(piece.slopes[row][col]) as Cover, grid.rocks[i] as Cover)
}

export function createGrid(width = GRID_WIDTH, height = GRID_HEIGHT): Grid {
  return {
    width,
    height,
    levels: new Uint8Array(width * height),
    shapes: new Uint8Array(width * height),
    water: new Uint8Array(width * height),
    floors: new Uint8Array(width * height),
    floorShapes: new Uint8Array(width * height),
    island: new Uint8Array(width * height).fill(Cover.Full),
    beach: new Uint8Array(width * height),
    rocks: new Uint8Array(width * height),
    tallRocks: new Uint8Array(width * height),
    rockSlopes: new Uint8Array(width * height),
    buildings: [],
    bridges: [],
    inclines: [],
    trees: [],
    fences: [],
    texts: [],
    mouths: [],
    coastPieces: [],
  }
}

export function inBounds(grid: Grid, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < grid.width && y < grid.height
}

export function getCell(grid: Grid, x: number, y: number): Cell {
  const i = y * grid.width + x
  return { level: grid.levels[i], shape: grid.shapes[i] as Shape }
}

export function setCell(grid: Grid, x: number, y: number, cell: Cell): void {
  const i = y * grid.width + x
  grid.levels[i] = cell.level
  grid.shapes[i] = cell.shape
}
