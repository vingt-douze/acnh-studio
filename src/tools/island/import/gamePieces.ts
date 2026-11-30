import { COAST_LAYOUTS, COAST_PIECE_DEFS, COAST_SLOTS, type CoastPieceDef, type CoastSlot } from '@/tools/island/terrain/coastCatalog'
import { OPPOSITE_CORNER } from '@/tools/island/terrain/rules'
import { innerCorner } from '@/tools/island/terrain/coastPieces'
import { ACRE_SIZE, Cover, Floor, type Grid, GRID_WIDTH, layRockParts, Shape, Water } from '@/tools/island/terrain/grid'
import { inMouthRiver, isMouthSide } from '@/tools/island/terrain/mouths'

export type GameCoast = { layout: string; pieces: Record<CoastSlot, CoastPieceDef> }

// Rock is rare and tells the pieces of a category apart best. A sample of rock makes a whole cell of the game rock,
// so the game's rock is wider than the map's.
const ROCK_WEIGHT = 6

function gridClasses(grid: Grid, i: number): string {
  const { island, rocks, beach } = { island: grid.island[i], rocks: grid.rocks[i], beach: grid.beach[i] }
  if (!island && !rocks && !beach) return 'O'
  let classes = (island ? (grid.water[i] ? 'v' : 'L') : '') + (rocks ? 'R' : '') + (beach ? 'B' : '')
  if (island !== Cover.Full && rocks !== Cover.Full && beach !== Cover.Full && !(island && beach)) classes += 'O'
  return classes
}

function cellsAt(slot: CoastSlot): number[] {
  return acreCells(...COAST_SLOTS[slot])
}

function acreCells(ax: number, ay: number): number[] {
  return Array.from({ length: ACRE_SIZE * ACRE_SIZE }, (_, k) => (ay * ACRE_SIZE + Math.floor(k / ACRE_SIZE)) * GRID_WIDTH + ax * ACRE_SIZE + (k % ACRE_SIZE))
}

const pieceClasses = new Map<CoastPieceDef, string[]>()

// The map draws the sand touching the grass as either, and the sea beside the sand too: the game draws foam there.
function classesOf(piece: CoastPieceDef): string[] {
  const cached = pieceClasses.get(piece)
  if (cached) return cached
  const cover = (x: number, y: number, layer: number): number =>
    x < 0 || y < 0 || x >= ACRE_SIZE || y >= ACRE_SIZE ? 0 : Number(piece.covers[y][x * 3 + layer])
  const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]]
  const near = (x: number, y: number, layer: number, around = [[0, 0], ...sides, [1, 1], [1, -1], [-1, 1], [-1, -1]]): boolean =>
    around.some(([dx, dy]) => cover(x + dx, y + dy, layer) !== Cover.None)
  const side = piece.category.split('_')[0]
  const river = piece.category.endsWith('_River') && isMouthSide(side) ? side : undefined
  const classes = Array.from({ length: ACRE_SIZE * ACRE_SIZE }, (_, k) => {
    const [x, y] = [k % ACRE_SIZE, Math.floor(k / ACRE_SIZE)]
    const [island, beach, rocks] = [0, 1, 2].map((layer) => cover(x, y, layer))
    if (river && inMouthRiver(river, x, y)) return 'v'
    if (rocks) return 'R'
    if (island === Cover.Full) return 'L'
    if (beach) return near(x, y, 0) ? 'LB' : beach === Cover.Full ? 'B' : 'BO'
    if (island) return 'LO'
    return near(x, y, 1, sides) ? 'BO' : 'O'
  })
  pieceClasses.set(piece, classes)
  return classes
}

function score(piece: CoastPieceDef, classes: string[]): number {
  const wanted = classesOf(piece)
  let s = 0
  for (let k = 0; k < classes.length; k++) {
    if ([...wanted[k]].some((c) => classes[k].includes(c))) s += wanted[k] === 'R' ? ROCK_WEIGHT : 1
  }
  return s
}

export function findGameCoast(grid: Grid): GameCoast {
  const classes = Object.fromEntries(
    (Object.keys(COAST_SLOTS) as CoastSlot[]).map((slot) => [slot, cellsAt(slot).map((i) => gridClasses(grid, i))]),
  ) as Record<CoastSlot, string[]>
  let best: (GameCoast & { total: number }) | undefined
  for (const layout of COAST_LAYOUTS) {
    let total = 0
    const pieces = {} as Record<CoastSlot, CoastPieceDef>
    for (const slot of Object.keys(COAST_SLOTS) as CoastSlot[]) {
      let top = -1
      for (const piece of COAST_PIECE_DEFS) {
        if (piece.category !== layout.slots[slot]) continue
        const s = score(piece, classes[slot])
        if (s > top) [top, pieces[slot]] = [s, piece]
      }
      total += top
    }
    if (!best || total > best.total) best = { layout: layout.name, pieces, total }
  }
  return { layout: best!.layout, pieces: best!.pieces }
}

export function bestGamePiece(grid: Grid, ax: number, ay: number, names: string[]): number {
  const classes = acreCells(ax, ay).map((i) => gridClasses(grid, i))
  const scores = names.map((name) => score(COAST_PIECE_DEFS.find((p) => p.name === name)!, classes))
  return scores.indexOf(Math.max(...scores))
}

/** The map draws tall rock and the rock slope like low rock: the piece of the game tells them apart. */
export function markTallRocks(grid: Grid, coast: GameCoast): void {
  for (const slot of Object.keys(COAST_SLOTS) as CoastSlot[]) {
    const cells = cellsAt(slot)
    cells.forEach((i, k) => layRockParts(grid, i, coast.pieces[slot], Math.floor(k / ACRE_SIZE), k % ACRE_SIZE))
  }
}

function layCell(grid: Grid, i: number, piece: CoastPieceDef, row: number, col: number): void {
  const [island, beach, rocks] = [...piece.covers[row].slice(col * 3, col * 3 + 3)].map(Number) as Cover[]
  if (island === Cover.None || grid.island[i] === Cover.None) clearLand(grid, i)
  if (island !== Cover.Full) [grid.levels[i], grid.shapes[i]] = [0, Shape.Full]
  ;[grid.island[i], grid.beach[i], grid.rocks[i]] = [island, beach, rocks]
  layRockParts(grid, i, piece, row, col)
}

function clearLand(grid: Grid, i: number): void {
  ;[grid.levels[i], grid.shapes[i], grid.water[i], grid.floors[i], grid.floorShapes[i]] = [0, Shape.Full, Water.Dry, Floor.None, Shape.Full]
}

/** Not on a mouth or a coast piece. The sand of the covers stops where the game sea starts, one cell short of the map. */
export function layGameCoast(grid: Grid, coast: GameCoast): Set<number> {
  const own = new Set([
    ...grid.mouths.map((m) => (m.side === 'S' ? `${m.acre},5` : `${m.side === 'W' ? 0 : 6},${m.acre}`)),
    ...grid.coastPieces.map((p) => (p.side === 'N' ? `${p.acre},0` : `${p.side === 'W' ? 0 : 6},${p.acre}`)),
  ])
  const laid: number[] = []
  for (const slot of Object.keys(COAST_SLOTS) as CoastSlot[]) {
    const [ax, ay] = COAST_SLOTS[slot]
    if (own.has(`${ax},${ay}`)) continue
    acreCells(ax, ay).forEach((i, k) => {
      const [row, col] = [Math.floor(k / ACRE_SIZE), k % ACRE_SIZE]
      layCell(grid, i, coast.pieces[slot], row, col)
      laid.push(i)
    })
  }
  const sand = (i: number): boolean => grid.beach[i] === Cover.Full && grid.rocks[i] === Cover.None && grid.island[i] === Cover.None
  // As on the map, a cell in the inner corner of a step takes a triangle: of sand on the sea, of grass on the sand.
  const ocean = (i: number) => !grid.island[i] && !grid.beach[i] && !grid.rocks[i]
  const grass = (i: number) => grid.island[i] === Cover.Full && grid.levels[i] === 0 && grid.shapes[i] === Shape.Full
  const sandCorners = laid.map((i) => [i, innerCorner(grid.width, grid.height, i, ocean, sand, ocean)])
  const grassCorners = laid.map((i) => [i, innerCorner(grid.width, grid.height, i, sand, grass, sand)])
  for (const [i, corner] of sandCorners) if (corner) grid.beach[i] = corner
  for (const [i, corner] of grassCorners) {
    if (corner) [grid.island[i], grid.beach[i]] = [corner, OPPOSITE_CORNER[corner as Exclude<Cover, 0 | 5>]]
  }
  return new Set(laid)
}
