import { fixInvalidShore } from './coast'
import { type CellCover, acreCovers } from './coastPieces'
import { fixInvalidFloors } from './floor'
import { ACRE_SIZE, Cover, Floor, type Grid, layRockParts, Shape, Water } from './grid'
import { MOUTH_PIECES, type MouthVariant } from './mouthTemplates'
import { fixInvalidCells } from './rules'
import { fixInvalidWater } from './water'

// Only Pro mode places mouths, so it sets no limit, though the game gives an island 2.
export type MouthSide = 'S' | 'E' | 'W'
export type Mouth = { side: MouthSide; acre: number; variant?: MouthVariant }

// Measured on the acre templates of the game, the same for the 7 mouths: a channel of 4 cells
// (cells 6 to 9 of the acre). Cells 0 to 12 from the edge are fixed water, cell 13 can be filled.
// The fixed channel starts farther from the edge on the west and east.
const MOUTH_START = 6
export const MOUTH_WIDTH = 4
export const MOUTH_REACH = 13
const SEA_DEPTH: Record<MouthSide, number> = { W: 5, E: 5, S: 3 }

export function isMouthSide(value: unknown): value is MouthSide {
  return value === 'S' || value === 'E' || value === 'W'
}

export function mouthVariantSide(variant: MouthVariant): MouthSide {
  if (variant.startsWith('W')) return 'W'
  return variant.startsWith('E') ? 'E' : 'S'
}

export function mouthAcres(grid: Grid, side: MouthSide): number {
  return Math.floor((side === 'S' ? grid.width : grid.height) / ACRE_SIZE)
}

export function isValidMouthAcre(grid: Grid, side: MouthSide, acre: number): boolean {
  return Number.isInteger(acre) && acre >= 1 && acre <= mouthAcres(grid, side) - 2
}

export function mouthCells(grid: Grid, { side, acre }: Mouth): { sea: [number, number][]; water: [number, number][] } {
  const sea: [number, number][] = []
  const water: [number, number][] = []
  for (let depth = 0; depth < MOUTH_REACH; depth++) {
    for (let along = acre * ACRE_SIZE + MOUTH_START; along < acre * ACRE_SIZE + MOUTH_START + MOUTH_WIDTH; along++) {
      const cell: [number, number] =
        side === 'W' ? [depth, along] : side === 'E' ? [grid.width - 1 - depth, along] : [along, grid.height - 1 - depth]
      ;(depth < SEA_DEPTH[side] ? sea : water).push(cell)
    }
  }
  return { sea, water }
}

export function mouthOrigin(grid: Grid, { side, acre }: Mouth): [number, number] {
  if (side === 'S') return [acre * ACRE_SIZE, grid.height - ACRE_SIZE]
  return [side === 'W' ? 0 : grid.width - ACRE_SIZE, acre * ACRE_SIZE]
}

function mouthDepth(side: MouthSide): (lx: number, ly: number) => number {
  return (lx, ly) => (side === 'W' ? lx : ACRE_SIZE - 1 - (side === 'S' ? ly : lx))
}

function inChannel(side: MouthSide, lx: number, ly: number): boolean {
  const lane = side === 'S' ? lx : ly
  return lane >= MOUTH_START && lane < MOUTH_START + MOUTH_WIDTH
}

export function mouthBanks(grid: Grid, mouth: Mouth): (CellCover & { x: number; y: number })[] {
  if (!mouth.variant) return []
  const { side } = mouth
  const [ox, oy] = mouthOrigin(grid, mouth)
  const depth = mouthDepth(side)
  const banks: (CellCover & { x: number; y: number })[] = []
  acreCovers(MOUTH_PIECES[mouth.variant], depth, MOUTH_REACH).forEach((cover, i) => {
    const [x, y] = [i % ACRE_SIZE, Math.floor(i / ACRE_SIZE)]
    if (depth(x, y) < MOUTH_REACH && !inChannel(side, x, y)) banks.push({ ...cover, x: ox + x, y: oy + y })
  })
  return banks
}

export function inMouthRiver(side: MouthSide, x: number, y: number): boolean {
  const depth = mouthDepth(side)(x, y)
  return inChannel(side, x, y) && depth >= SEA_DEPTH[side] && depth < MOUTH_REACH
}

// No tool changes the fixed channel. The banks are ordinary cells.
export function mouthMask(grid: Grid): Uint8Array | undefined {
  if (!grid.mouths.length) return undefined
  const mask = new Uint8Array(grid.width * grid.height)
  for (const mouth of grid.mouths) {
    const { sea, water } = mouthCells(grid, mouth)
    for (const [x, y] of [...sea, ...water]) mask[y * grid.width + x] = 1
  }
  return mask
}

// Deleting a mouth removes only its gradient and its channel protection.
export function mouthAt(grid: Grid, x: number, y: number): Mouth | undefined {
  return grid.mouths.find((mouth) => {
    const { sea, water } = mouthCells(grid, mouth)
    return [...sea, ...water].some(([cx, cy]) => cx === x && cy === y)
  })
}

function resetMouthGround(grid: Grid, i: number): void {
  grid.levels[i] = 0
  grid.shapes[i] = Shape.Full
  grid.water[i] = Water.Dry
  grid.floors[i] = Floor.None
  grid.floorShapes[i] = Shape.Full
}

function layChannel(grid: Grid, mouth: Mouth): void {
  const { sea, water } = mouthCells(grid, mouth)
  for (const [x, y] of [...sea, ...water]) {
    const i = y * grid.width + x
    resetMouthGround(grid, i)
    grid.beach[i] = Cover.None
    grid.rocks[i] = Cover.None
  }
  for (const [x, y] of sea) {
    grid.island[y * grid.width + x] = Cover.None
  }
  for (const [x, y] of water) {
    grid.island[y * grid.width + x] = Cover.Full
    grid.water[y * grid.width + x] = Water.Full
  }
}

function fixLayers(grid: Grid): void {
  fixInvalidCells(grid)
  fixInvalidShore(grid)
  fixInvalidWater(grid)
  fixInvalidFloors(grid)
}

// The banks are copied once, then act like the coast. A level 0 river that reaches the channel joins it.
export function layMouth(grid: Grid, mouth: Mouth): void {
  layChannel(grid, mouth)
  for (const { x, y, island, beach, rocks } of mouthBanks(grid, mouth)) {
    const i = y * grid.width + x
    grid.island[i] = island
    grid.beach[i] = beach
    grid.rocks[i] = rocks
    if (island !== Cover.Full) resetMouthGround(grid, i)
  }
  if (mouth.variant) {
    const game = MOUTH_PIECES[mouth.variant]
    const [ox, oy] = mouthOrigin(grid, mouth)
    const depth = mouthDepth(mouth.side)
    for (let i = 0; i < ACRE_SIZE * ACRE_SIZE; i++) {
      const [lx, ly] = [i % ACRE_SIZE, Math.floor(i / ACRE_SIZE)]
      if (depth(lx, ly) >= MOUTH_REACH) continue
      const j = (oy + ly) * grid.width + ox + lx
      layRockParts(grid, j, game, ly, lx)
    }
  }
  fixLayers(grid)
}

export function fixMouths(grid: Grid): void {
  if (!grid.mouths.length) return
  for (const mouth of grid.mouths) layChannel(grid, mouth)
  fixLayers(grid)
}
