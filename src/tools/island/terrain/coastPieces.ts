import { buildingAt } from './buildings'
import { fixInvalidShore } from './coast'
import { fixInvalidFloors } from './floor'
import { COAST_PIECE_DEFS, type CoastPieceDef } from './coastCatalog'
import { ACRE_SIZE, Cover, Floor, type Grid, layRockParts, Shape, Water } from './grid'
import { infraMask } from './infrastructure'
import { mouthMask } from './mouths'
import { OPPOSITE_CORNER, fixInvalidCells } from './rules'
import { treeMask } from './trees'
import { fixInvalidWater } from './water'

// One of each per island in the game, no limit in Pro mode.
export type PieceKind = 'peninsula' | 'secretBeach'
export type PieceSide = 'W' | 'E' | 'N'
export type CoastPiece = { kind: PieceKind; side: PieceSide; acre: number; variant: number }

export type PieceRefusal = 'mouth' | 'taken' | 'water' | 'notFlat'

export type Template = { ocean: string; beach: string; rocks?: string }

export const PIECE_VARIANTS = 3
const gamePieces = (name: string) => [0, 1, 2].map((v) => COAST_PIECE_DEFS.find((p) => p.name === `${name}_0${v}`)!)
const GAME_PIECES: Record<PieceSide, CoastPieceDef[]> = { W: gamePieces('W_Peninsula'), E: gamePieces('E_Peninsula'), N: gamePieces('N_SecretBeach') }
// The shapes reach 13 cells from the edge, like the mouths.
const PIECE_DEPTH = 13

export function stepVariant(variant: number, step: number, count = PIECE_VARIANTS): number {
  return (variant + step + count) % count
}

export function isPieceKind(value: unknown): value is PieceKind {
  return value === 'peninsula' || value === 'secretBeach'
}

export function isValidPiece(grid: Grid, piece: CoastPiece): boolean {
  const sideOk = piece.kind === 'peninsula' ? piece.side === 'W' || piece.side === 'E' : piece.side === 'N'
  const acres = Math.floor((piece.side === 'N' ? grid.width : grid.height) / ACRE_SIZE)
  return (
    isPieceKind(piece.kind) && sideOk &&
    Number.isInteger(piece.acre) && piece.acre >= 1 && piece.acre <= acres - 2 &&
    Number.isInteger(piece.variant) && piece.variant >= 0 && piece.variant < PIECE_VARIANTS
  )
}

export type CellCover = { island: Cover; beach: Cover; rocks: Cover }

const SIDE_STEPS = [[0, -1], [1, 0], [0, 1], [-1, 0]]
const SIDE_CORNERS = [Cover.NE, Cover.SE, Cover.SW, Cover.NW]

export function innerCorner(width: number, height: number, i: number, cell: (i: number) => boolean, solid: (i: number) => boolean, open: (i: number) => boolean): Cover {
  if (!cell(i)) return Cover.None
  const [x, y] = [i % width, Math.floor(i / width)]
  const sides = SIDE_STEPS.map(([dx, dy]) => {
    if (x + dx < 0 || y + dy < 0 || x + dx >= width || y + dy >= height) return -1
    const j = i + dy * width + dx
    return solid(j) ? 1 : open(j) ? 0 : -1
  })
  const k = sides.findIndex((_, k) => sides[k] === 1 && sides[(k + 1) % 4] === 1 && sides[(k + 2) % 4] === 0 && sides[(k + 3) % 4] === 0)
  return k < 0 ? Cover.None : SIDE_CORNERS[k]
}

const acreCache = new Map<CoastPieceDef, Map<number, CellCover[]>>()
export function acreCovers(game: CoastPieceDef, depth: (lx: number, ly: number) => number, reach: number): CellCover[] {
  const cached = acreCache.get(game)?.get(reach)
  if (cached) return cached
  const cells = Array.from({ length: ACRE_SIZE * ACRE_SIZE }, (_, k): CellCover => {
    const [lx, ly] = [k % ACRE_SIZE, Math.floor(k / ACRE_SIZE)]
    if (depth(lx, ly) >= reach) return { island: Cover.Full, beach: Cover.None, rocks: Cover.None }
    const [island, beach, rocks] = [...game.covers[ly].slice(lx * 3, lx * 3 + 3)].map(Number) as Cover[]
    return { island, beach, rocks }
  })
  const ocean = (i: number) => !cells[i].island && !cells[i].beach && !cells[i].rocks
  const sand = (i: number) => cells[i].beach === Cover.Full && !cells[i].rocks && !cells[i].island
  const grass = (i: number) => cells[i].island === Cover.Full
  const corner = (cell: (i: number) => boolean, solid: (i: number) => boolean, open: (i: number) => boolean) =>
    cells.map((_, i) => innerCorner(ACRE_SIZE, ACRE_SIZE, i, cell, solid, open))
  const [sandCorners, grassCorners] = [corner(ocean, sand, ocean), corner(sand, grass, sand)]
  sandCorners.forEach((c, i) => { if (c) cells[i] = { ...cells[i], beach: c } })
  grassCorners.forEach((c, i) => { if (c) cells[i] = { island: c, beach: OPPOSITE_CORNER[c as Exclude<Cover, 0 | 5>], rocks: Cover.None } })
  if (!acreCache.has(game)) acreCache.set(game, new Map())
  acreCache.get(game)!.set(reach, cells)
  return cells
}

function pieceCovers(side: PieceSide, variant: number): CellCover[] {
  return acreCovers(GAME_PIECES[side][variant], (lx, ly) => edgeDepth(side, lx, ly), PIECE_DEPTH)
}

function edgeDepth(side: PieceSide, lx: number, ly: number): number {
  return side === 'W' ? lx : side === 'E' ? ACRE_SIZE - 1 - lx : ly
}

const TRIANGLES: Record<Exclude<Cover, 0 | 5>, [number, number][]> = {
  [Cover.NW]: [[0, 0], [1, 0], [0, 1]],
  [Cover.NE]: [[0, 0], [1, 0], [1, 1]],
  [Cover.SE]: [[1, 0], [1, 1], [0, 1]],
  [Cover.SW]: [[0, 0], [1, 1], [0, 1]],
}

export function coverPath(covers: Cover[]): string {
  const parts: string[] = []
  for (let ly = 0; ly < ACRE_SIZE; ly++) {
    for (let lx = 0; lx < ACRE_SIZE; lx++) {
      const cover = covers[ly * ACRE_SIZE + lx]
      if (cover === Cover.Full) {
        let end = lx
        while (end + 1 < ACRE_SIZE && covers[ly * ACRE_SIZE + end + 1] === Cover.Full) end++
        parts.push(`M ${lx} ${ly} L ${end + 1} ${ly} L ${end + 1} ${ly + 1} L ${lx} ${ly + 1} Z`)
        lx = end
      } else if (cover) parts.push('M ' + TRIANGLES[cover].map(([x, y]) => `${lx + x} ${ly + y}`).join(' L ') + ' Z')
    }
  }
  return parts.join(' ')
}

export function coverArt(cells: CellCover[]): Template {
  return {
    ocean: coverPath(cells.map(({ island }) => (island === Cover.Full ? Cover.None : island ? OPPOSITE_CORNER[island] : Cover.Full))),
    beach: coverPath(cells.map(({ beach }) => beach)),
    rocks: coverPath(cells.map(({ rocks }) => rocks)),
  }
}

export function pieceCells(grid: Grid, piece: CoastPiece): (CellCover & { x: number; y: number })[] {
  const covers = pieceCovers(piece.side, piece.variant)
  const [ox, oy] =
    piece.side === 'W' ? [0, piece.acre * ACRE_SIZE]
      : piece.side === 'E' ? [grid.width - ACRE_SIZE, piece.acre * ACRE_SIZE]
        : [piece.acre * ACRE_SIZE, 0]
  const cells: (CellCover & { x: number; y: number })[] = []
  covers.forEach((cover, k) => {
    const [lx, ly] = [k % ACRE_SIZE, Math.floor(k / ACRE_SIZE)]
    if (edgeDepth(piece.side, lx, ly) < PIECE_DEPTH) cells.push({ ...cover, x: ox + lx, y: oy + ly })
  })
  return cells
}

// A cell at level 2 or 3 within one cell: lowered to the sea, it would leave a step of 2 levels.
export function cliffNear(grid: Grid, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const [nx, ny] = [x + dx, y + dy]
      if (nx >= 0 && ny >= 0 && nx < grid.width && ny < grid.height && grid.levels[ny * grid.width + nx] > 1) return true
    }
  }
  return false
}

// The shore of a piece lies at sea level: it lowers level 1 ground, and refuses higher cliffs, water and objects.
export function pieceRefusal(grid: Grid, piece: CoastPiece): PieceRefusal | undefined {
  const mouths = mouthMask(grid)
  const infra = infraMask(grid)
  const trees = treeMask(grid)
  const cells = pieceCells(grid, piece)
  if (cells.some(({ x, y }) => mouths?.[y * grid.width + x])) return 'mouth'
  for (const { x, y, island } of cells) {
    const i = y * grid.width + x
    if (island === Cover.Full) continue
    if (infra?.[i] || trees?.[i] || buildingAt(grid, x, y) >= 0) return 'taken'
    if (grid.water[i] !== Water.Dry) return 'water'
    if (cliffNear(grid, x, y)) return 'notFlat'
  }
}

// The covers are copied once: the cells then act like the rest of the coast.
export function layPiece(grid: Grid, piece: CoastPiece): void {
  const game = GAME_PIECES[piece.side][piece.variant]
  for (const { x, y, island, beach, rocks } of pieceCells(grid, piece)) {
    const i = y * grid.width + x
    grid.island[i] = island
    grid.beach[i] = beach
    grid.rocks[i] = rocks
    layRockParts(grid, i, game, y % ACRE_SIZE, x % ACRE_SIZE)
    if (island === Cover.Full) continue
    grid.levels[i] = 0
    grid.shapes[i] = Shape.Full
    grid.water[i] = Water.Dry
    grid.floors[i] = Floor.None
    grid.floorShapes[i] = Shape.Full
  }
  fixInvalidCells(grid)
  fixInvalidShore(grid)
  fixInvalidWater(grid)
  fixInvalidFloors(grid)
}
