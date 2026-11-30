import { fixShoreEdges } from './coast'
import { COAST_LAYOUTS, COAST_PIECE_DEFS, COAST_SLOTS, type CoastLayout, type CoastPieceDef, type CoastSlot } from './coastCatalog'
import type { PieceRefusal } from './coastPieces'
import { isAirport, placeCoastTemplate } from './coastTemplates'
import { ACRE_SIZE, Cover, createGrid, type Grid } from './grid'
import { restore, snapshot } from './history'

export type CoastGuide = NonNullable<Grid['coastGuide']>
export type GuideChoice = { pieces: Partial<Record<CoastSlot, CoastPieceDef>>; resets: CoastSlot[] }

export const GUIDE_SLOTS = Object.keys(COAST_SLOTS) as CoastSlot[]
const SOUTH: CoastSlot[] = ['S0', 'S1', 'S2', 'S3', 'S4']
const AIRPORT_HALVES = ['S_Airport_L_00', 'S_Airport_R_00'].map((name) => COAST_PIECE_DEFS.find((p) => p.name === name)!)
// Like the depth of most game pieces.
const SEA_DEPTH = 7
const GRASS_DEPTH = 13

const pieceByName = new Map(COAST_PIECE_DEFS.map((p) => [p.name, p]))

export function guidePiece(name: string): CoastPieceDef | undefined {
  return pieceByName.get(name)
}

export function slotAt(ax: number, ay: number): CoastSlot | undefined {
  return GUIDE_SLOTS.find((slot) => COAST_SLOTS[slot][0] === ax && COAST_SLOTS[slot][1] === ay)
}

export function seaGrid(): Grid {
  const grid = createGrid()
  grid.island.fill(Cover.None)
  return grid
}

function edgeDepth(grid: Grid, x: number, y: number): number {
  return Math.min(x, y, grid.width - 1 - x, grid.height - 1 - y)
}

const basicPieces = new Map<CoastSlot, CoastPieceDef>()
function basicPiece(grid: Grid, slot: CoastSlot): CoastPieceDef {
  const cached = basicPieces.get(slot)
  if (cached) return cached
  const [ax, ay] = COAST_SLOTS[slot]
  const rows = Array.from({ length: ACRE_SIZE }, (_, ly) => Array.from({ length: ACRE_SIZE }, (_, lx) => {
    const depth = edgeDepth(grid, ax * ACRE_SIZE + lx, ay * ACRE_SIZE + ly)
    return depth < SEA_DEPTH ? '~' : depth < GRASS_DEPTH ? 's' : '.'
  }).join(''))
  const zeros = rows.map(() => '0'.repeat(ACRE_SIZE))
  const covers = rows.map((row) => [...row].map((c) => (c === '~' ? '000' : c === 's' ? '050' : '500')).join(''))
  const piece = { name: `Basic${slot}`, category: 'Basic', covers, tall: zeros, slopes: zeros }
  basicPieces.set(slot, piece)
  return piece
}

// The north row of the basic island: the game's rocky pieces.
const BASIC_NORTH: Partial<Record<CoastSlot, string>> = {
  NW: 'NW_Rocks_00', N0: 'N_Rocks_00', N1: 'N_Rocks_01', N2: 'N_Rocks_02', N3: 'N_Rocks_03', N4: 'N_Rocks_04', NE: 'NE_Rocks_00',
}

function layBasic(grid: Grid, slots: CoastSlot[]): PieceRefusal | undefined {
  for (const slot of slots) {
    const [ax, ay] = COAST_SLOTS[slot]
    const north = BASIC_NORTH[slot]
    const refusal = placeCoastTemplate(grid, [{ piece: north ? pieceByName.get(north)! : basicPiece(grid, slot), ax, ay }], true)
    if (refusal) return refusal
  }
  fixShoreEdges(grid)
}

export function basicIsland(): Grid {
  const grid = createGrid()
  layBasic(grid, GUIDE_SLOTS)
  return grid
}

function matches(layout: CoastLayout, guide: CoastGuide, slot: CoastSlot): boolean {
  const name = guide[slot]
  return !name || layout.slots[slot] === pieceByName.get(name)?.category
}

export function compatibleLayouts(guide: CoastGuide): CoastLayout[] {
  return COAST_LAYOUTS.filter((layout) => GUIDE_SLOTS.every((slot) => matches(layout, guide, slot)))
}

// A choice that no layout shares with the other chosen acres resets the fewest of them.
// The airport lays its 2 halves, from either of its acres.
export function slotChoices(guide: CoastGuide, slot: CoastSlot): GuideChoice[] {
  const sets: Partial<Record<CoastSlot, CoastPieceDef>>[] = []
  const categories = [...new Set(COAST_LAYOUTS.map((layout) => layout.slots[slot]))]
  for (const category of categories) {
    if (category.startsWith('S_Airport_')) {
      const k = SOUTH.indexOf(slot) - (category.endsWith('_R') ? 1 : 0)
      const pair = { [SOUTH[k]]: AIRPORT_HALVES[0], [SOUTH[k + 1]]: AIRPORT_HALVES[1] }
      if (!sets.some((set) => set[SOUTH[k]] === AIRPORT_HALVES[0])) sets.push(pair)
    } else {
      for (const piece of COAST_PIECE_DEFS) if (piece.category === category) sets.push({ [slot]: piece })
    }
  }
  return sets.map((pieces) => ({ pieces, resets: resetsFor(guide, pieces) }))
}

function resetsFor(guide: CoastGuide, pieces: Partial<Record<CoastSlot, CoastPieceDef>>): CoastSlot[] {
  const others = GUIDE_SLOTS.filter((slot) => guide[slot] && !pieces[slot])
  let best: CoastSlot[] | undefined
  for (const layout of COAST_LAYOUTS) {
    if (Object.entries(pieces).some(([slot, piece]) => layout.slots[slot as CoastSlot] !== piece.category)) continue
    const resets = others.filter((slot) => !matches(layout, guide, slot))
    if (!best || resets.length < best.length) best = resets
  }
  return best!
}

function lay(grid: Grid, pieces: Partial<Record<CoastSlot, CoastPieceDef>>): PieceRefusal | undefined {
  const slots = (Object.keys(pieces) as CoastSlot[]).filter((slot) => !isAirport(pieces[slot]!) || pieces[slot] === AIRPORT_HALVES[0])
  for (const slot of slots) {
    const piece = pieces[slot]!
    const [ax, ay] = COAST_SLOTS[slot]
    const placement = isAirport(piece) ? AIRPORT_HALVES.map((half, i) => ({ piece: half, ax: ax + i, ay })) : [{ piece, ax, ay }]
    const refusal = placeCoastTemplate(grid, placement, true)
    if (refusal) return refusal
  }
  grid.coastGuide = { ...grid.coastGuide }
  for (const [slot, piece] of Object.entries(pieces)) grid.coastGuide[slot as CoastSlot] = piece.name
}

// A refusal leaves the grid as it was.
export function applyGuideChoice(grid: Grid, choice: GuideChoice): PieceRefusal | undefined {
  const before = snapshot(grid)
  const refusal = layBasic(grid, choice.resets) ?? lay(grid, choice.pieces)
  if (refusal) {
    restore(grid, before)
    return refusal
  }
  for (const slot of choice.resets) delete grid.coastGuide![slot]
  const chosen = new Set([...choice.resets, ...Object.keys(choice.pieces)])
  if (grid.guideDrawn) grid.guideDrawn = grid.guideDrawn.filter((slot) => !chosen.has(slot))
}

// Picks a layout that keeps the acres chosen by hand, then a piece of its category on each other acre. A new draw
// changes the acres of the last one.
export function completeGuide(grid: Grid, random = Math.random): PieceRefusal | undefined {
  const guide = { ...grid.coastGuide }
  for (const slot of grid.guideDrawn ?? []) delete guide[slot]
  const layouts = compatibleLayouts(guide)
  const layout = layouts[Math.floor(random() * layouts.length)]
  const pieces: Partial<Record<CoastSlot, CoastPieceDef>> = {}
  for (const slot of GUIDE_SLOTS) {
    if (guide[slot]) continue
    const category = layout.slots[slot]
    const options = category.startsWith('S_Airport_') ? [AIRPORT_HALVES[category.endsWith('_R') ? 1 : 0]] : COAST_PIECE_DEFS.filter((p) => p.category === category)
    pieces[slot] = options[Math.floor(random() * options.length)]
  }
  const refusal = applyGuideChoice(grid, { pieces, resets: [] })
  if (!refusal) grid.guideDrawn = Object.keys(pieces) as CoastSlot[]
  return refusal
}
