import { protectedBuildingLevel } from './buildings'
import { fixInvalidShore } from './coast'
import { COAST_PIECE_DEFS, type CoastPieceDef } from './coastCatalog'
import { acreCovers, cliffNear, type PieceRefusal } from './coastPieces'
import { fixInvalidFloors } from './floor'
import { ACRE_SIZE, Cover, Floor, type Grid, layRockParts, Shape, Water } from './grid'
import { infraMask } from './infrastructure'
import { isMouthSide, mouthCells, type Mouth } from './mouths'
import { isMouthVariant, type MouthVariant } from './mouthTemplates'
import { fixInvalidCells } from './rules'
import { treeMask } from './trees'
import { fixInvalidWater } from './water'

export type CoastTemplatePlacement = { piece: CoastPieceDef; ax: number; ay: number }[]

// The gallery goes round the island from the north, each side from its north or west end. The airport is one
// family: its left half stands for both.
const SIDES = ['N', 'W', 'E', 'S', 'NW', 'NE', 'SW', 'SE'] as const
const KINDS = ['NorthEnd', 'Beach', 'Rocks', 'Peninsula', 'SecretBeach', 'River', 'Pier', 'Airport', 'SouthEnd'] as const
export type TemplateFamily = { side: (typeof SIDES)[number]; kind: (typeof KINDS)[number]; pieces: CoastPieceDef[] }
export const COAST_FILTERS = ['all', 'N', 'W', 'E', 'S', 'corners'] as const
export type CoastFilter = (typeof COAST_FILTERS)[number]

export function isAirport(piece: CoastPieceDef): boolean {
  return piece.category.startsWith('S_Airport_')
}

function familyKey(piece: CoastPieceDef): [string, string] {
  const [side] = piece.category.split('_')
  return [side, isAirport(piece) ? 'Airport' : piece.category.slice(side.length + 1)]
}

export const TEMPLATE_FAMILIES: TemplateFamily[] = SIDES.flatMap((side) => KINDS.map((kind) => ({
  side,
  kind,
  pieces: COAST_PIECE_DEFS.filter((p) => familyKey(p).join() === `${side},${kind}` && p.name !== 'S_Airport_R_00'),
}))).filter((family) => family.pieces.length > 0)

export function inFilter(family: TemplateFamily, filter: CoastFilter): boolean {
  return filter === 'all' || (filter === 'corners' ? family.side.length === 2 : family.side === filter)
}

export function templateFamily(piece: CoastPieceDef): TemplateFamily {
  return TEMPLATE_FAMILIES.find((family) => familyKey(family.pieces[0]).join() === familyKey(piece).join())!
}

export function riverVariant(piece: CoastPieceDef): MouthVariant | undefined {
  const variant = piece.category.split('_')[0] + piece.name.slice(-2)
  return piece.category.endsWith('_River') && isMouthVariant(variant) ? variant : undefined
}

export function coastTemplateNear(grid: Grid, piece: CoastPieceDef, x: number, y: number): CoastTemplatePlacement {
  const side = piece.category.split('_')[0]
  const maxX = grid.width / ACRE_SIZE - 1
  const maxY = grid.height / ACRE_SIZE - 1
  const clamp = (n: number, max: number) => Math.max(1, Math.min(max - 1, Math.floor(n / ACRE_SIZE)))
  let ax = side.includes('W') ? 0 : side.includes('E') ? maxX : clamp(x, maxX)
  const ay = side.includes('N') ? 0 : side.includes('S') ? maxY : clamp(y, maxY)
  if (isAirport(piece)) {
    ax = Math.max(1, Math.min(maxX - 2, ax - (piece.category.endsWith('_R') ? 1 : 0)))
    return ['S_Airport_L_00', 'S_Airport_R_00'].map((name, i) => ({ piece: COAST_PIECE_DEFS.find((p) => p.name === name)!, ax: ax + i, ay }))
  }
  return [{ piece, ax, ay }]
}

function templateMouth({ piece, ax, ay }: CoastTemplatePlacement[number]): Mouth | undefined {
  const side = piece.category.split('_')[0]
  const variant = riverVariant(piece)
  if (variant && isMouthSide(side)) return { side, acre: side === 'S' ? ax : ay, variant }
}

export function templateCells(grid: Grid, placement: CoastTemplatePlacement) {
  return placement.flatMap((part) => {
    const { piece, ax, ay } = part
    const mouth = templateMouth(part)
    const channel = mouth && mouthCells(grid, mouth)
    const water = new Set(channel?.water.map(([x, y]) => y * grid.width + x))
    const sea = new Set(channel?.sea.map(([x, y]) => y * grid.width + x))
    return acreCovers(piece, () => 0, ACRE_SIZE).map((cover, k) => {
      const [col, row] = [k % ACRE_SIZE, Math.floor(k / ACRE_SIZE)]
      const [x, y] = [ax * ACRE_SIZE + col, ay * ACRE_SIZE + row]
      const i = y * grid.width + x
      const river = water.has(i)
      return { ...cover, ...(river || sea.has(i) ? { island: river ? Cover.Full : Cover.None, beach: Cover.None, rocks: Cover.None } : {}), x, y, row, col, piece, river }
    })
  })
}

function replaces(grid: Grid, placement: CoastTemplatePlacement, side: string, acre: number): boolean {
  const [ax, ay] = side === 'N' ? [acre, 0] : side === 'S' ? [acre, grid.height / ACRE_SIZE - 1] : [side === 'W' ? 0 : grid.width / ACRE_SIZE - 1, acre]
  return placement.some((p) => p.ax === ax && p.ay === ay)
}

function replacedChannels(grid: Grid, placement: CoastTemplatePlacement): Set<number> {
  return new Set(grid.mouths.filter((m) => replaces(grid, placement, m.side, m.acre)).flatMap((m) => {
    const { sea, water } = mouthCells(grid, m)
    return [...sea, ...water].map(([x, y]) => y * grid.width + x)
  }))
}

// The guide replaces the mouths too: their channels then follow the same checks as the other cells.
export function coastTemplateRefusal(grid: Grid, placement: CoastTemplatePlacement, replaceMouths = false): PieceRefusal | undefined {
  if (!replaceMouths && placement.some((part) => !templateMouth(part)) && grid.mouths.some((m) => replaces(grid, placement, m.side, m.acre))) return 'mouth'
  const infra = infraMask(grid)
  const trees = treeMask(grid)
  const channels = replacedChannels(grid, placement)
  for (const c of templateCells(grid, placement)) {
    const i = c.y * grid.width + c.x
    const changed = c.island !== grid.island[i] || c.beach !== grid.beach[i] || c.rocks !== grid.rocks[i] ||
      Number(c.piece.tall[c.row][c.col]) !== grid.tallRocks[i] || Number(c.piece.slopes[c.row][c.col]) !== grid.rockSlopes[i] ||
      c.river && grid.water[i] !== Water.Full || channels.has(i)
    if (!changed) continue
    if (infra?.[i] || trees?.[i] || protectedBuildingLevel(grid, c.x, c.y) !== undefined) return 'taken'
    if (c.island !== Cover.Full || c.river || channels.has(i)) {
      if (grid.water[i] !== Water.Dry && !channels.has(i) && !c.river) return 'water'
      if (cliffNear(grid, c.x, c.y) || c.river && (grid.levels[i] > 0 || grid.shapes[i] !== Shape.Full)) return 'notFlat'
    }
  }
}

export function placeCoastTemplate(grid: Grid, placement: CoastTemplatePlacement, replaceMouths = false): PieceRefusal | undefined {
  const refusal = coastTemplateRefusal(grid, placement, replaceMouths)
  if (refusal) return refusal
  const channels = replacedChannels(grid, placement)
  grid.mouths = grid.mouths.filter((m) => !replaces(grid, placement, m.side, m.acre))
  grid.coastPieces = grid.coastPieces.filter((p) => !replaces(grid, placement, p.side, p.acre))
  for (const c of templateCells(grid, placement)) {
    const i = c.y * grid.width + c.x
    ;[grid.island[i], grid.beach[i], grid.rocks[i]] = [c.island, c.beach, c.rocks]
    layRockParts(grid, i, c.piece, c.row, c.col)
    if (c.island === Cover.Full && !c.river && !channels.has(i)) continue
    ;[grid.levels[i], grid.shapes[i], grid.water[i], grid.floors[i], grid.floorShapes[i]] = [0, Shape.Full, c.river ? Water.Full : Water.Dry, Floor.None, Shape.Full]
  }
  for (const part of placement) {
    const mouth = templateMouth(part)
    if (mouth) grid.mouths.push(mouth)
    const [side, kind] = part.piece.category.split('_')
    if ((side === 'W' || side === 'E') && kind === 'Peninsula' || side === 'N' && kind === 'SecretBeach') {
      grid.coastPieces.push({ kind: kind === 'Peninsula' ? 'peninsula' : 'secretBeach', side: side as 'W' | 'E' | 'N', acre: side === 'N' ? part.ax : part.ay, variant: Number(part.piece.name.slice(-2)) })
    }
  }
  fixInvalidCells(grid)
  fixInvalidShore(grid)
  fixInvalidWater(grid)
  fixInvalidFloors(grid)
}
