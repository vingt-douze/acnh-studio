import { BUILDING_TYPES, type BuildingType, footprintParts, mapIconY } from '@/tools/island/terrain/buildings'
import { ACRE_SIZE, Cover, Floor, type Grid, GRID_HEIGHT, GRID_WIDTH, Shape, Water, createGrid } from '@/tools/island/terrain/grid'
import {
  BRIDGE_LENGTHS,
  type BridgeAxis,
  type BridgeLength,
  type InclineSide,
  bridgeCells,
  bridgeExtent,
  inclineCells,
  isDiagonal,
  isInclineTop,
  toAxis,
} from '@/tools/island/terrain/infrastructure'
import { SIDES } from '@/tools/island/terrain/coast'
import { type MouthSide, isValidMouthAcre, layMouth, mouthAcres, mouthBanks, mouthCells, mouthVariantSide } from '@/tools/island/terrain/mouths'
import { MOUTH_VARIANTS, type MouthVariant } from '@/tools/island/terrain/mouthTemplates'
import { type CoastPiece, type PieceSide, PIECE_VARIANTS, layPiece, pieceCells, pieceRefusal } from '@/tools/island/terrain/coastPieces'
import { OPPOSITE_CORNER, fixInvalidCells } from '@/tools/island/terrain/rules'
import { MAX_WATER_LEVEL, isValidWater } from '@/tools/island/terrain/water'
import { fixGrid } from '@/tools/island/storage/islandApi'
import { type GameCoast, bestGamePiece, findGameCoast, layGameCoast, markTallRocks } from './gamePieces'
import { type Icon, type IconKind, blobs, findIcons } from './icons'
import { type Frame, PAINTS, Paint, type Picture, countCells, findFrame, paintPicture } from './picture'

export type ImportResult = { grid: Grid; hidden: Uint8Array; coast: GameCoast } | { error: 'shape' }

// Cells 0 to 12 from the edge are fixed by the game: water there is the sea.
const SEA_REACH = 13
// Bar length past the water on the game map, in cells: straight, then diagonal.
const MAP_BRIDGE_LAND = [0.25, 0.75]
const BRIDGE_FILL = 0.5
export const AIRPORT_COLUMN = 11
export const AIRPORT_ROWS = 13
// Its rock is the rock of the pieces `S_Airport_L_00` and `S_Airport_R_00`.
const AIRPORT_SHORE = { left: 2, top: 0, width: 12, height: 9 }
const MIN_PIER = 6
const MOUTH_SHARE = 0.75
// Measured on 20 captures: a peninsula scores 0.89+ and 0.64+, another acre at most 0.78 and 0.38. A secret beach 0.70+, another acre 0.
const PENINSULA_MATCH = 0.83
const PENINSULA_SHARE = 0.55
const SECRET_BEACH_SHARE = 0.4

type Halves = { corner: Shape; a: Paint; b: Paint }

const isGrass = (p: Paint) => p >= Paint.Grass0 && p <= Paint.Grass3
const isGround = (p: Paint) => p >= Paint.Water && p <= Paint.Grass3
const grassLevel = (p: Paint) => p - Paint.Grass0
// The map draws a bridge over the water: under it, there is water.
const isWet = (p: Paint) => p === Paint.Water || p === Paint.Bridge

// A quarter with no ground colour (an icon, a blend) matches anything.
function halvesOf(counts: Uint16Array, cell: number): Halves {
  const quarters: Paint[] = []
  const total = new Uint32Array(PAINTS)
  const count = (q: number, p: Paint) => counts[(cell * 4 + q) * PAINTS + p]
  // The steps colour is close to the sand: some sand pixels read as steps. An incline shows almost no sand.
  let sand = 0
  let steps = 0
  for (let q = 0; q < 4; q++) [sand, steps] = [sand + count(q, Paint.Sand), steps + count(q, Paint.Step)]
  const isSand = 2 * sand >= steps
  for (let q = 0; q < 4; q++) {
    let best: Paint = Paint.Other
    let bestCount = 0
    for (let p = Paint.Water; p <= Paint.Grass3; p++) {
      const paint = p as Paint
      if (isSand && paint === Paint.Step) continue
      const c = count(q, paint) + (isSand && paint === Paint.Sand ? count(q, Paint.Step) : 0)
      total[p] += c
      if (c > bestCount) {
        best = paint
        bestCount = c
      }
    }
    quarters.push(best)
  }
  const [n, e, s, w] = quarters
  const same = (x: Paint, y: Paint) => x === y || x === Paint.Other || y === Paint.Other
  const known = (x: Paint, y: Paint) => (x === Paint.Other ? y : x)
  const differ = (x: Paint, y: Paint) => x !== Paint.Other && y !== Paint.Other && x !== y
  if (same(n, w) && same(e, s) && differ(known(n, w), known(e, s))) return { corner: Shape.NW, a: known(n, w), b: known(e, s) }
  if (same(n, e) && same(s, w) && differ(known(n, e), known(s, w))) return { corner: Shape.NE, a: known(n, e), b: known(s, w) }
  let best: Paint = Paint.Other
  for (let p = Paint.Water; p <= Paint.Grass3; p++) if (total[p] > total[best]) best = p as Paint
  return { corner: Shape.Full, a: best, b: best }
}

const inGrid = (x: number, y: number) => x >= 0 && y >= 0 && x < GRID_WIDTH && y < GRID_HEIGHT
const isSea = (x: number, y: number) => Math.min(x, y, GRID_WIDTH - 1 - x, GRID_HEIGHT - 1 - y) < SEA_REACH

// The game draws water and cliffs about 0.05 cell south-east of the grid lines. The coast sits on the lines.
const INLAND_SHIFT = 0.05
const isInland = (h: Halves) => [h.a, h.b].every((p) => isGrass(p) || isWet(p) || p === Paint.Path)

// A cell with no coast on it or next to it is read again on the shifted frame.
function readHalves(picture: Picture, paints: Uint8Array, frame: Frame, counts: Uint16Array): Halves[] {
  const shift = INLAND_SHIFT * frame.pitch
  const shifted = countCells(picture, paints, { ...frame, x: frame.x + shift, y: frame.y + shift })
  const plain = Array.from({ length: GRID_WIDTH * GRID_HEIGHT }, (_, i) => halvesOf(counts, i))
  return plain.map((halves, i) => {
    const x = i % GRID_WIDTH
    const y = (i - x) / GRID_WIDTH
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!inGrid(x + dx, y + dy) || !isInland(plain[i + dy * GRID_WIDTH + dx])) return halves
      }
    }
    const inner = halvesOf(shifted, i)
    return isInland(inner) ? inner : halves
  })
}

function spread(known: (i: number) => boolean, value: Int32Array): void {
  const seen = new Uint8Array(value.length)
  let front: number[] = []
  for (let i = 0; i < value.length; i++) {
    if (!known(i)) continue
    seen[i] = 1
    front.push(i)
  }
  while (front.length) {
    const next: number[] = []
    for (const i of front) {
      const x = i % GRID_WIDTH
      const y = (i - x) / GRID_WIDTH
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const j = (y + dy) * GRID_WIDTH + x + dx
          if (!inGrid(x + dx, y + dy) || seen[j]) continue
          seen[j] = 1
          value[j] = value[i]
          next.push(j)
        }
      }
    }
    front = next
  }
}

const RAYS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]

// Each of the 8 directions votes with its first visible cell, a near one more: the nearest cell alone gave a house
// the level of the cliff beside it.
function fillHidden(halves: Halves[], icons: Icon[]): { onBeach: Set<Icon>; hidden: Uint8Array } {
  const hidden = new Uint8Array(halves.length)
  for (const { box: [x0, y0, x1, y1] } of icons) {
    for (let y = Math.max(0, y0); y < Math.min(GRID_HEIGHT, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(GRID_WIDTH, x1); x++) hidden[y * GRID_WIDTH + x] = 1
    }
  }
  const visible = halves.map(({ a }, i) => !hidden[i] && isGround(a))
  const filled = halves.map((cell, i) => {
    if (visible[i]) return cell
    const x = i % GRID_WIDTH
    const y = (i - x) / GRID_WIDTH
    const votes = new Float64Array(PAINTS)
    let land = 0
    for (const [dx, dy] of RAYS) {
      for (let d = 1; inGrid(x + d * dx, y + d * dy); d++) {
        const j = (y + d * dy) * GRID_WIDTH + x + d * dx
        if (!visible[j]) continue
        const { corner, a, b } = halves[j]
        const side = corner === Shape.NW ? dx + dy : corner === Shape.NE ? dy - dx : 1
        const paint = side > 0 ? a : b
        if (side) votes[paint] += 1 / d
        if (side && (isGrass(paint) || paint === Paint.Path)) land += 1 / d
        break
      }
    }
    // The grass of each level and the paths first count together, against the water, the sand and the rock.
    if (land > Math.max(votes[Paint.Water], votes[Paint.Sand], votes[Paint.Rock])) votes.fill(0, Paint.Water, Paint.Path)
    const paint = votes.indexOf(Math.max(...votes)) as Paint
    return { corner: Shape.Full, a: paint, b: paint }
  })
  filled.forEach((cell, i) => (halves[i] = cell))
  const onBeach = new Set(icons.filter((icon) => !isFixedIcon(icon) && onSand(halves, hidden, icon)))
  for (const icon of onBeach) fillBox(halves, hidden, icon, Paint.Sand)
  // No grass around the airport: what an icon or the pin hides there is the shore, then its game pieces draw it.
  for (const icon of icons) {
    const airport = icon.kind === 'airport' && buildingAt(icon)
    if (!airport) continue
    const { x, y } = airport
    const [x0, y0] = [x - AIRPORT_SHORE.left, y - AIRPORT_SHORE.top]
    fillBox(halves, hidden, { ...icon, box: [x0, y0, x0 + AIRPORT_SHORE.width, y0 + AIRPORT_SHORE.height] }, Paint.Sand)
  }
  return { onBeach, hidden }
}

// A path never leaves the grass: path cells with no grass around, near the west or east edge, are the pier.
// Its walkway ends where the bar ends.
function findPier(halves: Halves[]): Building | undefined {
  const isPath = (i: number) => halves[i].corner === Shape.Full && halves[i].a === Paint.Path
  const seen = new Uint8Array(halves.length)
  let pier: Building | undefined
  for (let start = 0; start < halves.length; start++) {
    if (seen[start] || !isPath(start)) continue
    const part = [start]
    seen[start] = 1
    let onGrass = false
    for (let k = 0; k < part.length; k++) {
      const x = part[k] % GRID_WIDTH
      const y = (part[k] - x) / GRID_WIDTH
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        const j = ny * GRID_WIDTH + nx
        if (!inGrid(nx, ny) || seen[j]) continue
        if (isGrass(halves[j].a) || isGrass(halves[j].b)) onGrass = true
        if (!isPath(j)) continue
        seen[j] = 1
        part.push(j)
      }
    }
    const xs = part.map((i) => i % GRID_WIDTH)
    if (onGrass || part.length < MIN_PIER || xs.some((x) => x >= SEA_REACH && x < GRID_WIDTH - SEA_REACH)) continue
    for (const i of part) halves[i] = { corner: Shape.Full, a: Paint.Water, b: Paint.Water }
    const west = xs[0] < GRID_WIDTH / 2
    const { width, height } = BUILDING_TYPES.hotelPierWest
    pier = {
      type: west ? 'hotelPierWest' : 'hotelPierEast',
      x: west ? Math.max(...xs) + 1 - width : Math.min(...xs),
      y: Math.floor(Math.max(...part) / GRID_WIDTH) + 1 - height,
    }
  }
  return pier
}

// The fixed buildings are never laid on the beach: the airport stands on its rock, the pier off the beach.
function isFixedIcon({ kind }: Icon): boolean {
  const type = kind === 'hotel' ? 'hotelPierEast' : ICON_BUILDINGS[kind]
  return !!type && BUILDING_TYPES[type].section === 'fixed'
}

// The nearest ground is not always the one under an icon: a house on the beach near grass would take grass.
function onSand(halves: Halves[], hidden: Uint8Array, { box: [x0, y0, x1, y1] }: Icon): boolean {
  let sand = 0
  let grass = 0
  for (let y = y0 - 1; y <= y1; y++) {
    for (let x = x0 - 1; x <= x1; x++) {
      const i = y * GRID_WIDTH + x
      if (!inGrid(x, y) || (y >= y0 && y < y1 && x >= x0 && x < x1) || hidden[i]) continue
      for (const p of [halves[i].a, halves[i].b]) [sand, grass] = [sand + +(p === Paint.Sand), grass + +(isGrass(p) || p === Paint.Path)]
    }
  }
  return sand > grass
}

function fillBox(halves: Halves[], hidden: Uint8Array, { box: [x0, y0, x1, y1] }: Icon, paint: Paint): void {
  for (let y = Math.max(0, y0); y < Math.min(GRID_HEIGHT, y1); y++) {
    for (let x = Math.max(0, x0); x < Math.min(GRID_WIDTH, x1); x++) {
      if (hidden[y * GRID_WIDTH + x]) halves[y * GRID_WIDTH + x] = { corner: Shape.Full, a: paint, b: paint }
    }
  }
}

function shownLevel({ a, b }: Halves): number {
  return Math.max(isGrass(a) ? grassLevel(a) : -1, isGrass(b) ? grassLevel(b) : -1)
}

// The map shows no waterfall: a river cell takes the lower of its two banks, across its narrowest width.
// A bank with no grass (a path) tells nothing.
function riverLevels(halves: Halves[]): Int32Array {
  const wet = halves.map(({ a, b }) => isWet(a) && isWet(b))
  const bank = (x: number, y: number, dx: number, dy: number): [number, number] => {
    for (let d = 1; ; d++) {
      const [cx, cy] = [x + d * dx, y + d * dy]
      if (!inGrid(cx, cy)) return [-1, d]
      if (!wet[cy * GRID_WIDTH + cx]) return [shownLevel(halves[cy * GRID_WIDTH + cx]), d]
    }
  }
  const levels = Int32Array.from(halves, (_, i) => {
    if (!wet[i]) return -1
    const x = i % GRID_WIDTH
    const y = (i - x) / GRID_WIDTH
    let banks = [-1]
    let width = Infinity
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const [l0, d0] = bank(x, y, dx, dy)
      const [l1, d1] = bank(x, y, -dx, -dy)
      // A width between two different banks counts double: a diagonal across a cliff drew a V of waterfalls in a pond.
      const w = (d0 + d1) * Math.hypot(dx, dy) * (l0 === l1 ? 1 : 2)
      if (w < width) [banks, width] = [[l0, l1], w]
    }
    const known = banks.filter((l) => l >= 0)
    return known.length ? Math.min(...known, MAX_WATER_LEVEL) : -1
  })
  // A cell alone at its level takes the most common level of the water around it.
  return levels.map((level, i) => {
    const x = i % GRID_WIDTH
    const y = (i - x) / GRID_WIDTH
    const around: number[] = []
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) if (inGrid(x + dx, y + dy) && wet[(y + dy) * GRID_WIDTH + x + dx]) around.push(levels[(y + dy) * GRID_WIDTH + x + dx])
    }
    return level < 0 || around.filter((l) => l === level).length > 1 ? level : mostCommon(around)
  })
}

function setFull(grid: Grid, i: number, x: number, y: number, p: Paint, level: number, river: number): void {
  if (isGrass(p)) grid.levels[i] = grassLevel(p)
  else if (isWet(p) && isSea(x, y)) grid.island[i] = Cover.None
  else if (isWet(p)) {
    grid.levels[i] = river < 0 ? level : river
    grid.water[i] = Water.Full
  } else if (p === Paint.Sand) {
    grid.island[i] = Cover.None
    grid.beach[i] = Cover.Full
  } else if (p === Paint.Rock) {
    grid.island[i] = Cover.None
    grid.rocks[i] = Cover.Full
  } else {
    grid.levels[i] = level
    if (p === Paint.Path) grid.floors[i] = Floor.Dirt
  }
}

// Labels and the top bar blend into ground colours: a small part of island alone in the sea goes back to the sea.
// A part all in the sea goes back too: the island name banner hides the top of a map that the game moved up.
// A part next to an icon stays: the icon may join it to the island (capture 30).
const MIN_ISLAND_PART = 6

function dropSpecks(grid: Grid, hidden: Uint8Array): void {
  const seen = new Uint8Array(grid.island.length)
  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || grid.island[start] === Cover.None) continue
    const part = [start]
    seen[start] = 1
    let nearIcon = false
    for (let k = 0; k < part.length; k++) {
      const x = part[k] % GRID_WIDTH
      const y = (part[k] - x) / GRID_WIDTH
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        const j = ny * GRID_WIDTH + nx
        if (inGrid(nx, ny) && hidden[j]) nearIcon = true
        if (inGrid(nx, ny) && !seen[j] && grid.island[j] !== Cover.None) {
          seen[j] = 1
          part.push(j)
        }
      }
    }
    if (part.length >= MIN_ISLAND_PART && (nearIcon || part.some((i) => !isSea(i % GRID_WIDTH, Math.floor(i / GRID_WIDTH))))) continue
    for (const i of part) sink(grid, i)
  }
}

function sink(grid: Grid, i: number): void {
  grid.island[i] = Cover.None
  grid.levels[i] = 0
  grid.shapes[i] = Shape.Full
  grid.water[i] = Water.Dry
  grid.floors[i] = Floor.None
}

const NORTH_EDGE = 13

// In the game the grass ends in the north on one straight row, with rock in its 2 corners (3 plans, 21 captures).
// Icons and labels break this on the map, so it is drawn again.
function straightenNorth(grid: Grid): void {
  for (let i = 0; i < NORTH_EDGE * GRID_WIDTH; i++) if (grid.island[i] !== Cover.None) sink(grid, i)
  const row = (y: number) => {
    const xs: number[] = []
    for (let x = 0; x < GRID_WIDTH; x++) if (grid.island[y * GRID_WIDTH + x] !== Cover.None) xs.push(x)
    return xs
  }
  const edge = row(NORTH_EDGE)
  const below = row(NORTH_EDGE + 1)
  if (!below.length) return
  // The corners are diagonal: the row under the edge is one cell longer at each end.
  const from = Math.min(edge[0] ?? GRID_WIDTH, below[0] + 1)
  const to = Math.max(edge[edge.length - 1] ?? 0, below[below.length - 1] - 1)
  for (let x = from; x <= to; x++) {
    const i = NORTH_EDGE * GRID_WIDTH + x
    const end = x === from ? Cover.SE : x === to ? Cover.SW : Cover.Full
    if (grid.island[i] === Cover.Full || (grid.island[i] !== Cover.None && end !== Cover.Full)) continue
    if (grid.island[i] === Cover.None && end === Cover.Full) grid.levels[i] = Math.min(1, grid.levels[i + GRID_WIDTH])
    grid.island[i] = end
    grid.rocks[i] = Cover.None
    grid.beach[i] = Cover.None
  }
  const rows = NORTH_EDGE + 3
  const open = (i: number, k: number) => !SIDES[grid.island[i] as Cover][k] && !SIDES[grid.rocks[i] as Cover][k]
  const reached = new Uint8Array(rows * GRID_WIDTH * 4)
  const stack: number[] = []
  const reach = (i: number, k: number) => {
    if (reached[i * 4 + k] || !open(i, k)) return
    reached[i * 4 + k] = 1
    stack.push(i * 4 + k)
  }
  for (let i = 0; i < rows * GRID_WIDTH; i++) {
    const x = i % GRID_WIDTH
    const y = (i - x) / GRID_WIDTH
    if (x === 0 || x === GRID_WIDTH - 1 || y === 0 || y === rows - 1) for (let k = 0; k < 4; k++) reach(i, k)
  }
  while (stack.length) {
    const q = stack.pop()!
    const i = q >> 2
    const k = q & 3
    reach(i, (k + 1) % 4)
    reach(i, (k + 3) % 4)
    const [dx, dy] = SIDE_STEPS[k]
    const x = (i % GRID_WIDTH) + dx
    const y = Math.floor(i / GRID_WIDTH) + dy
    if (x >= 0 && x < GRID_WIDTH && y >= 0 && y < rows) reach(y * GRID_WIDTH + x, (k + 2) % 4)
  }
  for (let i = 0; i < rows * GRID_WIDTH; i++) {
    const rock = SIDE_STEPS.map((_, k) => SIDES[grid.rocks[i] as Cover][k] || (open(i, k) && !reached[i * 4 + k]))
    const k = rock.findIndex((_, k) => rock[k] && rock[(k + 1) % 4])
    if (rock.every(Boolean)) grid.rocks[i] = Cover.Full
    else if (k >= 0) grid.rocks[i] = SIDE_TRIANGLES[k]
  }
}

// False if the pair has no meaning: then the caller tries the other order.
function setPair(grid: Grid, i: number, x: number, y: number, p: Paint, q: Paint, corner: Exclude<Shape, 0>): boolean {
  const other = OPPOSITE_CORNER[corner]
  if (isGrass(p) && isGrass(q)) {
    if (grassLevel(p) < grassLevel(q)) return false
    grid.levels[i] = grassLevel(p)
    if (grassLevel(p) === grassLevel(q) + 1) grid.shapes[i] = corner
    return true
  }
  if (isGrass(p)) {
    grid.levels[i] = grassLevel(p)
    if (isWet(q) && !isSea(x, y)) grid.water[i] = other
    else if (q === Paint.Path) {
      grid.floors[i] = Floor.Dirt
      grid.floorShapes[i] = other
    } else if (grassLevel(p) === 0 && (isWet(q) || q === Paint.Sand || q === Paint.Rock)) {
      grid.island[i] = corner
      if (q === Paint.Sand) grid.beach[i] = Cover.Full
      if (q === Paint.Rock) grid.rocks[i] = Cover.Full
    }
    return true
  }
  if (p === Paint.Sand && isWet(q)) {
    grid.island[i] = Cover.None
    grid.beach[i] = corner
    return true
  }
  if (p === Paint.Rock && (isWet(q) || q === Paint.Sand)) {
    grid.island[i] = Cover.None
    grid.rocks[i] = corner
    if (q === Paint.Sand) grid.beach[i] = Cover.Full
    return true
  }
  return false
}

// Returns the level of each river cell, -1 where the banks tell nothing.
function buildTerrain(grid: Grid, halves: Halves[]): Int32Array {
  const near = Int32Array.from(halves, shownLevel)
  spread((i) => near[i] >= 0, near)
  const river = riverLevels(halves)
  halves.forEach(({ corner, a, b }, i) => {
    const x = i % GRID_WIDTH
    const y = (i - x) / GRID_WIDTH
    if (corner !== Shape.Full && (setPair(grid, i, x, y, a, b, corner) || setPair(grid, i, x, y, b, a, OPPOSITE_CORNER[corner]))) return
    setFull(grid, i, x, y, a, near[i], river[i])
  })
  return river
}

// The map hides the ground under a path: each patch of path cells takes the most common level around it. An incline
// ends a patch. Patches under icons come last: under a house, they joined the paths behind and in front.
// Then a river between two paths (`river` -1) takes the level of the nearest path or river.
function levelPaths(grid: Grid, ramps: Ramp[], river: Int32Array, hidden: Uint8Array): void {
  const onRamp = new Uint8Array(grid.floors.length)
  for (const { x, y, across, beside } of ramps) {
    for (const [cx, cy] of [...inclineCells({ side: across ? 'n' : 'e', x, y }), ...beside]) if (inGrid(cx, cy)) onRamp[cy * GRID_WIDTH + cx] = 1
  }
  const isPath = (i: number) => grid.floors[i] !== Floor.None && grid.floorShapes[i] === Shape.Full && !onRamp[i]
  const patchOf = new Int32Array(grid.floors.length).fill(-1)
  const patches: { cells: number[]; votes: number[] }[] = []
  const levelPatches = (under: number) => {
    for (let start = 0; start < patchOf.length; start++) {
      if (patchOf[start] >= 0 || !isPath(start) || hidden[start] !== under) continue
      const cells = [start]
      const votes = [0, 0, 0, 0]
      patchOf[start] = patches.length
      for (let k = 0; k < cells.length; k++) {
        const x = cells[k] % GRID_WIDTH
        const y = (cells[k] - x) / GRID_WIDTH
        for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
          const j = ny * GRID_WIDTH + nx
          if (!inGrid(nx, ny)) continue
          if (!isPath(j) || hidden[j] !== under) {
            if (grid.island[j] === Cover.Full && grid.water[j] === Water.Dry && !onRamp[j]) votes[grid.levels[j]]++
          } else if (patchOf[j] < 0) {
            patchOf[j] = patches.length
            cells.push(j)
          }
        }
      }
      patches.push({ cells, votes })
      const level = votes.indexOf(Math.max(...votes))
      if (votes[level]) for (const i of cells) grid.levels[i] = level
    }
  }
  levelPatches(0)
  // When both ends of an incline came out on one level, the patch with the weaker vote moves one level.
  // A path beside another incline has no vote.
  const moved = new Set<number>()
  for (const { x, y, across } of ramps) {
    const [before, after] = (across ? [y - 1, y + 4] : [x - 1, x + 4]).map((end) => {
      const pair = [0, 1].map((k) => (across ? [x + k, end] : [end, y + k])).filter(([cx, cy]) => inGrid(cx, cy))
      const cells = pair.map(([cx, cy]) => cy * GRID_WIDTH + cx)
      return cells.find((i) => patchOf[i] >= 0) ?? cells.find((i) => !onRamp[i])
    })
    if (before === undefined || after === undefined || grid.levels[before] !== grid.levels[after] || patchOf[before] === patchOf[after]) continue
    const level = grid.levels[before]
    const margin = (patch: number) => 2 * patches[patch].votes[level] - patches[patch].votes.reduce((sum, n) => sum + n)
    const [weak] = [patchOf[before], patchOf[after]].filter((patch) => patch >= 0 && !moved.has(patch)).sort((a, b) => margin(a) - margin(b))
    if (weak === undefined) continue
    const { cells, votes } = patches[weak]
    const next = level > 0 && (level === 3 || votes[level - 1] > votes[level + 1]) ? level - 1 : level + 1
    for (const i of cells) grid.levels[i] = next
    moved.add(weak)
  }
  levelPatches(1)
  const levels = Int32Array.from(grid.levels)
  const isSure = (i: number) => grid.island[i] === Cover.Full && (grid.water[i] !== Water.Full || river[i] >= 0)
  spread(isSure, levels)
  for (let i = 0; i < levels.length; i++) if (grid.island[i] === Cover.Full && !isSure(i)) grid.levels[i] = levels[i]
}

// Neighbours differ by one level at most, the sea is level 0. A level too high for its distance to the sea goes
// down, then the low side of a step too high goes up.
function settleSteps(grid: Grid): void {
  const { levels } = grid
  const land = (i: number) => grid.island[i] !== Cover.None
  const most = (i: number) => (!land(i) ? 0 : grid.water[i] === Water.Dry ? 3 : MAX_WATER_LEVEL)
  const around = (i: number, each: (j: number) => void) => {
    const x = i % GRID_WIDTH
    const y = (i - x) / GRID_WIDTH
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && inGrid(x + dx, y + dy)) each(i + dy * GRID_WIDTH + dx)
    }
  }
  const set = (i: number, level: number) => {
    levels[i] = level
    grid.shapes[i] = Shape.Full
  }
  const cap = Int32Array.from(levels, (_, i) => most(i))
  for (let changed = true; changed; ) {
    changed = false
    for (let i = 0; i < cap.length; i++) {
      let high = cap[i]
      around(i, (j) => (high = Math.min(high, cap[j] + 1)))
      if (high < cap[i]) [cap[i], changed] = [high, true]
    }
  }
  for (let i = 0; i < cap.length; i++) if (levels[i] > cap[i]) set(i, cap[i])
  for (let changed = true; changed; ) {
    changed = false
    for (let i = 0; i < levels.length; i++) {
      let low = levels[i]
      around(i, (j) => (low = Math.max(low, levels[j] - 1)))
      low = Math.min(low, cap[i])
      if (low > levels[i]) {
        set(i, low)
        changed = true
      }
    }
  }
}

// The sides N, E, S, W of `SIDES` as steps, and the triangle that fills sides k and k + 1.
const SIDE_STEPS = [[0, -1], [1, 0], [0, 1], [-1, 0]]
const SIDE_TRIANGLES = [Cover.NE, Cover.SE, Cover.SW, Cover.NW]

// The game rocks do not follow the grid: as on the hand-drawn plans, a sea or beach cell in an inner corner of rock
// takes a rock triangle. The corners against the island stay empty, the outer corners square.
// The coast pieces are found before, on the rocks as read, and are laid again with the mouths at the end.
function roundRocks(grid: Grid): void {
  const rocks = Uint8Array.from(grid.rocks)
  for (let i = 0; i < rocks.length; i++) {
    if (rocks[i] !== Cover.None || grid.island[i] !== Cover.None) continue
    const x = i % GRID_WIDTH
    const y = (i - x) / GRID_WIDTH
    // 1 for a side against rock, 0 against the sea or the beach, -1 otherwise.
    const sides = SIDE_STEPS.map(([dx, dy], k) => {
      const j = i + dy * GRID_WIDTH + dx
      if (!inGrid(x + dx, y + dy)) return -1
      if (SIDES[rocks[j] as Cover][(k + 2) % 4]) return 1
      return rocks[j] === Cover.None && grid.island[j] === Cover.None ? 0 : -1
    })
    const k = sides.findIndex((_, k) => sides[k] === 1 && sides[(k + 1) % 4] === 1 && sides[(k + 2) % 4] === 0 && sides[(k + 3) % 4] === 0)
    if (k >= 0) grid.rocks[i] = SIDE_TRIANGLES[k]
  }
}

// A whole rock cell lies on the beach when the nearest shore is beach. Only whole beach cells count: the light rock
// outline reads as sand. A cell edited in `/island/lab` keeps its beach.
function beachUnderRocks(grid: Grid, edited = new Set<number>()): void {
  const isShore = (i: number) => grid.island[i] === Cover.None && grid.rocks[i] === Cover.None
  const onBeach = Int32Array.from(grid.beach, (c, i) => (isShore(i) && c === Cover.Full ? 1 : 0))
  spread(isShore, onBeach)
  for (let i = 0; i < grid.rocks.length; i++) {
    if (grid.rocks[i] === Cover.Full && onBeach[i] && !edited.has(i)) grid.beach[i] = Cover.Full
  }
}

// A river cell that breaks the water rules tries the other levels: the bank estimate is often one level off.
function repairWater(grid: Grid): void {
  for (let round = 0; round < 4; round++) {
    let changed = false
    for (let i = 0; i < grid.water.length; i++) {
      const x = i % GRID_WIDTH
      const y = (i - x) / GRID_WIDTH
      if (grid.water[i] === Water.Dry || isValidWater(grid, x, y)) continue
      const start = grid.levels[i]
      const neighbours = waterAround(grid, x, y).filter((j) => isValidWater(grid, j % GRID_WIDTH, Math.floor(j / GRID_WIDTH)))
      for (const level of [start - 1, start + 1, start - 2, start + 2]) {
        if (level < 0 || level > MAX_WATER_LEVEL) continue
        grid.levels[i] = level
        if (isValidWater(grid, x, y) && neighbours.every((j) => isValidWater(grid, j % GRID_WIDTH, Math.floor(j / GRID_WIDTH)))) {
          changed = true
          break
        }
        grid.levels[i] = start
      }
    }
    if (!changed) return
  }
}

function waterAround(grid: Grid, x: number, y: number): number[] {
  const cells: number[] = []
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const j = (y + dy) * GRID_WIDTH + x + dx
      if ((dx || dy) && inGrid(x + dx, y + dy) && grid.water[j] !== Water.Dry) cells.push(j)
    }
  }
  return cells
}

function addMouths(grid: Grid, halves: Halves[], hidden: Uint8Array): void {
  for (const side of ['W', 'E', 'S'] as MouthSide[]) {
    for (let acre = 0; acre < mouthAcres(grid, side); acre++) {
      if (!isValidMouthAcre(grid, side, acre)) continue
      const { water } = mouthCells(grid, { side, acre })
      const wet = water.filter(([x, y]) => isWet(halves[y * GRID_WIDTH + x].a)).length
      if (wet < water.length * MOUTH_SHARE) continue
      let best: { variant: MouthVariant; match: number } = { variant: MOUTH_VARIANTS[0], match: -1 }
      for (const variant of MOUTH_VARIANTS.filter((v) => mouthVariantSide(v) === side)) {
        let match = 0
        for (const c of mouthBanks(grid, { side, acre, variant })) {
          const i = c.y * GRID_WIDTH + c.x
          if (hidden[i]) continue
          for (let k = 0; k < 4; k++) {
            if (quarterOf(c.island, c.rocks, c.beach, k) === quarterOf(grid.island[i], grid.rocks[i], grid.beach[i], k)) match++
          }
        }
        if (match > best.match) best = { variant, match }
      }
      grid.mouths.push({ side, acre, variant: best.variant })
    }
  }
}

function quarterOf(island: number, rocks: number, beach: number, k: number): 'g' | 'r' | 's' | 'o' {
  if (SIDES[island as Cover][k]) return 'g'
  if (SIDES[rocks as Cover][k]) return 'r'
  return SIDES[beach as Cover][k] ? 's' : 'o'
}

type Fit = { match: number; share: number }

// `share`: the share of `key` quarters (grass or sand, in the piece or on the map) that match.
function pieceScore(grid: Grid, hidden: Uint8Array, piece: CoastPiece): Fit {
  const key = piece.kind === 'peninsula' ? 'g' : 's'
  let match = 0
  let total = 0
  let keyMatch = 0
  let keyTotal = 0
  for (const c of pieceCells(grid, piece)) {
    const i = c.y * GRID_WIDTH + c.x
    if (hidden[i]) continue
    for (let k = 0; k < 4; k++) {
      const a = quarterOf(c.island, c.rocks, c.beach, k)
      const b = quarterOf(grid.island[i], grid.rocks[i], grid.beach[i], k)
      total++
      if (a === b) match++
      if (a === key || b === key) {
        keyTotal++
        if (a === b) keyMatch++
      }
    }
  }
  return { match: match / Math.max(1, total), share: keyMatch / Math.max(1, keyTotal) }
}

// The game has one peninsula (west or east) and one secret beach (north).
function addCoastPieces(grid: Grid, hidden: Uint8Array, icons: Icon[], onBeach: Set<Icon>): void {
  const kinds = [
    { kind: 'peninsula', sides: ['W', 'E'], fits: (s: Fit) => s.match >= PENINSULA_MATCH && s.share >= PENINSULA_SHARE },
    { kind: 'secretBeach', sides: ['N'], fits: (s: Fit) => s.share >= SECRET_BEACH_SHARE },
  ] as const
  for (const { kind, sides, fits } of kinds) {
    let best: (Fit & { piece: CoastPiece }) | undefined
    for (const side of sides as readonly PieceSide[]) {
      const acres = Math.floor((side === 'N' ? GRID_WIDTH : GRID_HEIGHT) / ACRE_SIZE)
      for (let acre = 1; acre <= acres - 2; acre++) {
        for (let variant = 0; variant < PIECE_VARIANTS; variant++) {
          const piece: CoastPiece = { kind, side, acre, variant }
          // The map may show a high cliff right behind the shore of a piece (capture 12): the map wins.
          const refusal = pieceRefusal(grid, piece)
          if (refusal && refusal !== 'notFlat') continue
          const score = pieceScore(grid, hidden, piece)
          if (fits(score) && (!best || score.match + score.share > best.match + best.share)) best = { piece, ...score }
        }
      }
    }
    if (!best) continue
    // The secret beaches differ by a few cells of rock, wider in the game than on the map: the game pieces tell them apart.
    if (kind === 'secretBeach') best.piece.variant = bestGamePiece(grid, best.piece.acre, 0, ['N_SecretBeach_00', 'N_SecretBeach_01', 'N_SecretBeach_02'])
    grid.coastPieces.push(best.piece)
    layPiece(grid, best.piece)
    const covers = new Map(pieceCells(grid, best.piece).map((c) => [c.y * GRID_WIDTH + c.x, c.island]))
    for (const icon of icons) {
      const island = covers.get(Math.floor(icon.y) * GRID_WIDTH + Math.floor(icon.x))
      if (island === undefined || isFixedIcon(icon)) continue
      if (island === Cover.Full) onBeach.delete(icon)
      else onBeach.add(icon)
    }
  }
}

const ICON_BUILDINGS: Partial<Record<IconKind, BuildingType>> = {
  museum: 'museum',
  campsite: 'campsite',
  nookShop: 'nookShop',
  ableSisters: 'ableSisters',
  residentServices: 'residentServices',
  airport: 'airport',
  villagerHouse: 'villagerHouse',
  playerHouse: 'playerHouse',
  playerTent: 'playerTent',
}

type Building = { type: BuildingType; x: number; y: number }

// Icon offsets measured on the test captures. The airport has one place in its acre on every island (22 captures).
function buildingAt(icon: Icon): Building | undefined {
  if (icon.kind === 'hotel') {
    const east = icon.x > GRID_WIDTH / 2
    return { type: east ? 'hotelPierEast' : 'hotelPierWest', x: Math.round(icon.x - (east ? 12 : 7)), y: Math.round(icon.y - 1.7) }
  }
  const type = ICON_BUILDINGS[icon.kind]
  if (!type) return undefined
  if (type === 'residentServices') return { type, x: Math.round(icon.x - 6), y: Math.round(icon.y - 3.5) }
  if (type === 'airport') return { type, x: Math.floor((icon.x - AIRPORT_COLUMN) / ACRE_SIZE) * ACRE_SIZE + AIRPORT_COLUMN, y: GRID_HEIGHT - AIRPORT_ROWS }
  return { type, x: Math.round(icon.x - BUILDING_TYPES[type].width / 2), y: Math.round(icon.y - mapIconY(type)) }
}

// A building stands on flat, dry ground, all island or all beach: the cells under it take their most common level.
function addBuildings(grid: Grid, icons: Icon[], onBeach: Set<Icon>, pier: Building | undefined): void {
  if (pier && !icons.some((icon) => icon.kind === 'hotel')) grid.buildings.push(pier)
  for (const icon of icons) {
    const building = buildingAt(icon)
    if (!building) continue
    grid.buildings.push(building)
    const { offshore, coastal } = BUILDING_TYPES[building.type]
    if (offshore || coastal) continue
    const cells: number[] = []
    for (const part of footprintParts(building.type)) {
      for (let y = building.y + part.y; y < building.y + part.y + part.height; y++) {
        for (let x = building.x + part.x; x < building.x + part.x + part.width; x++) if (inGrid(x, y)) cells.push(y * GRID_WIDTH + x)
      }
    }
    if (onBeach.has(icon)) for (const i of cells) flattenBeach(grid, i)
    else {
      // No cliff stands in front of a building, and its front row is the nearest to the ground the icon shows.
      const front = Math.max(...cells) - GRID_WIDTH
      const level = mostCommon(cells.filter((i) => i > front).map((i) => grid.levels[i]))
      for (const i of cells) flatten(grid, i, level)
    }
  }
}

function mostCommon(values: number[]): number {
  const tally = new Map<number, number>()
  for (const v of values) tally.set(v, (tally.get(v) ?? 0) + 1)
  return [...tally].reduce((best, next) => (next[1] > best[1] ? next : best), [0, 0])[0]
}

function flatten(grid: Grid, i: number, level: number, water: Water = Water.Dry): void {
  grid.levels[i] = level
  grid.shapes[i] = Shape.Full
  grid.water[i] = water
  grid.floors[i] = Floor.None
  grid.floorShapes[i] = Shape.Full
  grid.island[i] = Cover.Full
  grid.beach[i] = Cover.None
  grid.rocks[i] = Cover.None
}

function flattenBeach(grid: Grid, i: number): void {
  flatten(grid, i, 0)
  grid.island[i] = Cover.None
  grid.beach[i] = Cover.Full
}

type Bar = { x: number; y: number; axis: BridgeAxis; length: number; count: number }

const AXIS_STEP: Record<BridgeAxis, [number, number]> = { ew: [1, 0], ns: [0, 1], nwse: [1, 1], nesw: [1, -1] }

function barsOf(picture: Picture, paints: Uint8Array, frame: Frame, paint: Paint, minCount: number): Bar[] {
  const { width, height } = picture
  const box: [number, number, number, number] = [
    Math.max(0, Math.floor(frame.x)),
    Math.max(0, Math.floor(frame.y)),
    Math.min(width, Math.ceil(frame.x + GRID_WIDTH * frame.pitch)),
    Math.min(height, Math.ceil(frame.y + GRID_HEIGHT * frame.pitch)),
  ]
  // An acre line dash cuts a bar in two: on the line, pixels between two paint pixels count too.
  const joined = paints.slice()
  const reach = Math.ceil(frame.pitch / 2)
  const join = (acres: number, origin: number, from: number, to: number, along: number, across: number) => {
    for (let a = 1; a < acres; a++) {
      const line = Math.round(origin + a * ACRE_SIZE * frame.pitch) * across
      for (let i = from * along + line; i < to * along + line; i += along) {
        if (paints[i - reach * across] !== paint || paints[i + reach * across] !== paint) continue
        for (let d = -reach; d <= reach; d++) joined[i + d * across] = paint
      }
    }
  }
  join(GRID_WIDTH / ACRE_SIZE, frame.x, box[1], box[3], width, 1)
  join(GRID_HEIGHT / ACRE_SIZE, frame.y, box[0], box[2], 1, width)
  const bars: Bar[] = []
  for (const blob of blobs(joined, width, box, (p) => p === paint)) {
    if (blob.count < minCount * frame.pitch ** 2) continue
    const pixels: [number, number][] = []
    let sx = 0
    let sy = 0
    let sxx = 0
    let syy = 0
    let sxy = 0
    for (let y = blob.y0; y < blob.y1; y++) {
      for (let x = blob.x0; x < blob.x1; x++) {
        if (joined[y * width + x] !== paint) continue
        pixels.push([x, y])
        sx += x
        sy += y
        sxx += x * x
        syy += y * y
        sxy += x * y
      }
    }
    const n = pixels.length
    const mx = sx / n
    const my = sy / n
    // The angle of the main direction: 0 east-west, ±π/2 north-south, π/4 from the north-west to the south-east.
    const angle = Math.atan2(2 * (sxy / n - mx * my), sxx / n - mx * mx - (syy / n - my * my)) / 2
    const k = Math.round(angle / (Math.PI / 4))
    const axis: BridgeAxis = k === 0 ? 'ew' : k === 1 ? 'nwse' : k === -1 ? 'nesw' : 'ns'
    const [dx, dy] = AXIS_STEP[axis]
    // The solid part is the longest run of lines across the bar with 0.75 cell of its 2 cells. Thin lines of the
    // same colour leave the bar, along the edge of a path or an acre line, and do not count.
    const step = 1 / Math.hypot(dx, dy)
    const across = new Map<number, number>()
    for (const [x, y] of pixels) across.set(x * dx + y * dy, (across.get(x * dx + y * dy) ?? 0) + 1)
    const thick = [...across].filter(([, count]) => count >= 0.75 * frame.pitch * step).map(([t]) => t)
    thick.sort((a, b) => a - b)
    let from = 0
    let to = -1
    let start = 0
    thick.forEach((t, k) => {
      if (t - thick[k - 1] !== 1) start = t
      if (t - start > to - from) [from, to] = [start, t]
    })
    const solid = pixels.filter(([x, y]) => x * dx + y * dy >= from && x * dx + y * dy <= to)
    if (solid.length < minCount * frame.pitch ** 2) continue
    bars.push({
      x: (solid.reduce((sum, [x]) => sum + x, 0) / solid.length + 0.5 - frame.x) / frame.pitch,
      y: (solid.reduce((sum, [, y]) => sum + y, 0) / solid.length + 0.5 - frame.y) / frame.pitch,
      axis,
      length: ((to - from + 1) * step) / frame.pitch,
      count: solid.length / frame.pitch ** 2,
    })
  }
  return bars
}

function addBridges(grid: Grid, picture: Picture, paints: Uint8Array, frame: Frame): void {
  for (const bar of barsOf(picture, paints, frame, Paint.Bridge, 2)) {
    // A bridge is a solid bar. The shade of the woods has the same colour, in scattered specks.
    if (bar.count < BRIDGE_FILL * bar.length * 2) continue
    const { axis } = bar
    // Diagonal, the water of a bridge spans (length + 2) / √2 cells along the bar.
    const water = isDiagonal(axis) ? (bar.length - MAP_BRIDGE_LAND[1]) * Math.SQRT2 - 2 : bar.length - MAP_BRIDGE_LAND[0]
    const length = BRIDGE_LENGTHS.reduce((best, l) => (Math.abs(l - water) < Math.abs(best - water) ? l : best)) as BridgeLength
    const { along, across } = bridgeExtent(axis, length)
    const [pu, pv] = toAxis(axis, bar.x, bar.y)
    const bridge = { type: 'log' as const, axis, length, u: Math.round(pu - along / 2), v: Math.round(pv - across / 2) }
    const cells = bridgeCells(bridge).filter(({ x, y }) => inGrid(x, y))
    const wet = cells.filter((c) => c.water !== Water.Dry).map(({ x, y }) => grid.levels[y * GRID_WIDTH + x])
    const level = Math.min(MAX_WATER_LEVEL, wet.length ? Math.min(...wet) : 0)
    for (const { x, y, water, end } of cells) {
      const i = y * GRID_WIDTH + x
      const floor = [grid.floors[i], grid.floorShapes[i]]
      flatten(grid, i, level, end && grid.water[i] === Water.Full ? Water.Full : water)
      // The path that leads to the bridge stays on its banks.
      if (water === Water.Dry) [grid.floors[i], grid.floorShapes[i]] = floor
    }
    grid.bridges.push(bridge)
  }
}

const STEP_SHARE = 0.3
const DARK_STEP_SHARE = 0.1

function stepPatches(counts: Uint16Array, hidden: Uint8Array): { x: number; y: number; width: number; height: number }[] {
  const share = new Float32Array(GRID_WIDTH * GRID_HEIGHT)
  for (let i = 0; i < share.length; i++) {
    let all = 0
    let step = 0
    for (let q = 0; q < 4; q++) {
      for (let p = 0; p < PAINTS; p++) {
        const c = counts[(i * 4 + q) * PAINTS + p]
        all += c
        if (p === Paint.Step) step += c
      }
    }
    if (all > 0) share[i] = step / all
  }
  // On some screenshots a step is as wide as a cell: the darker step between two light ones is a part of the incline too.
  // The path between two inclines in line shows no light step.
  const steps = Uint8Array.from(share, (s, i) => {
    const x = i % GRID_WIDTH
    const between = (step: number) => share[i - step] > STEP_SHARE && share[i + step] > STEP_SHARE
    return s > STEP_SHARE || (s > DARK_STEP_SHARE && ((x > 0 && x < GRID_WIDTH - 1 && between(1)) || between(GRID_WIDTH))) ? 1 : 0
  })
  const patches: { x: number; y: number; width: number; height: number }[] = []
  for (let start = 0; start < steps.length; start++) {
    if (steps[start] !== 1) continue
    let [x0, y0, x1, y1, sx, sy, n] = [GRID_WIDTH, GRID_HEIGHT, 0, 0, 0, 0, 0]
    const stack = [start]
    steps[start] = 2
    while (stack.length) {
      const i = stack.pop()!
      const x = i % GRID_WIDTH
      const y = (i - x) / GRID_WIDTH
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x + 1)
      y1 = Math.max(y1, y + 1)
      // Keep the whole group connected: cutting out an icon can leave a fragment shaped like a new incline.
      if (!hidden[i]) {
        sx += x + 0.5
        sy += y + 0.5
        n++
      }
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        if (inGrid(nx, ny) && steps[ny * GRID_WIDTH + nx] === 1) {
          steps[ny * GRID_WIDTH + nx] = 2
          stack.push(ny * GRID_WIDTH + nx)
        }
      }
    }
    if (n) patches.push({ x: sx / n, y: sy / n, width: x1 - x0, height: y1 - y0 })
  }
  return patches
}

// The map shows no cliff under a path beside an incline: the cliff goes on there, in line with its top. A longer
// line of path goes away: only its first cell is cut.
const BESIDE_REACH = 10

type Ramp = { x: number; y: number; across: boolean; beside: [number, number][] }

function findRamps(grid: Grid, counts: Uint16Array, hidden: Uint8Array, icons: Icon[]): Ramp[] {
  const isPath = (x: number, y: number) => inGrid(x, y) && grid.floors[y * GRID_WIDTH + x] !== Floor.None && grid.floorShapes[y * GRID_WIDTH + x] === Shape.Full
  const footprints = icons.flatMap((icon) => {
    const b = buildingAt(icon)
    return b ? footprintParts(b.type).map((p) => ({ ...p, x: b.x + p.x, y: b.y + p.y })) : []
  })
  const ramps: Ramp[] = []
  for (const patch of stepPatches(counts, hidden)) {
    const long = Math.max(patch.width, patch.height)
    const short = Math.min(patch.width, patch.height)
    // A 2×4 incline; the beach under the sea line has single rows of the same colour.
    if (long < 3 || long > 5 || short < 2 || short > 3) continue
    const across = patch.width < patch.height
    const x = Math.round(patch.x - (across ? 1 : 2))
    const y = Math.round(patch.y - (across ? 2 : 1))
    const cells = inclineCells({ side: across ? 'n' : 'e', x, y })
    if (cells.some(([cx, cy]) => footprints.some((p) => cx >= p.x && cx < p.x + p.width && cy >= p.y && cy < p.y + p.height))) continue
    // Sand blended with a yellow house can look like steps. An incline shows almost no sand, as in halvesOf.
    let sand = 0
    let steps = 0
    for (const [cx, cy] of cells) {
      if (!inGrid(cx, cy)) continue
      for (let q = 0; q < 4; q++) {
        const i = ((cy * GRID_WIDTH + cx) * 4 + q) * PAINTS
        sand += counts[i + Paint.Sand]
        steps += counts[i + Paint.Step]
      }
    }
    if (2 * sand >= steps) continue
    const beside: [number, number][] = []
    for (let k = 0; k < 4; k++) {
      for (const step of [-1, 1]) {
        let [cx, cy] = across ? [step < 0 ? x - 1 : x + 2, y + k] : [x + k, step < 0 ? y - 1 : y + 2]
        const line: [number, number][] = []
        for (; isPath(cx, cy); across ? (cx += step) : (cy += step)) line.push([cx, cy])
        beside.push(...(line.length > BESIDE_REACH ? line.slice(0, 1) : line))
      }
    }
    ramps.push({ x, y, across, beside })
  }
  return ramps
}

function addInclines(grid: Grid, ramps: Ramp[]): void {
  for (const { x, y, across, beside } of ramps) {
    const at = (cx: number, cy: number) => (inGrid(cx, cy) ? grid.levels[cy * GRID_WIDTH + cx] : 0)
    const [low, high]: [InclineSide, InclineSide] = across ? ['s', 'n'] : ['w', 'e']
    const before = across ? Math.max(at(x, y - 1), at(x + 1, y - 1)) : Math.max(at(x - 1, y), at(x - 1, y + 1))
    const after = across ? Math.max(at(x, y + 4), at(x + 1, y + 4)) : Math.max(at(x + 4, y), at(x + 4, y + 1))
    const side = before > after ? (across ? high : low) : across ? low : high
    const top = Math.max(1, Math.max(before, after))
    const incline = { type: 'natural' as const, side, x, y }
    for (const [cx, cy] of inclineCells(incline)) {
      if (inGrid(cx, cy)) flatten(grid, cy * GRID_WIDTH + cx, isInclineTop(incline, cx, cy) ? top : top - 1)
    }
    // Each one takes the level of the path past the end of the incline on its side of the cliff.
    for (const [cx, cy] of beside) {
      const end = isInclineTop(incline, across ? x : cx, across ? cy : y) === (side === 'n' || side === 'w') ? -1 : 4
      grid.levels[cy * GRID_WIDTH + cx] = across ? at(cx, y + end) : at(x + end, cy)
    }
    grid.inclines.push(incline)
  }
}

/**
 * Rebuilds an island from a game map screenshot (Nook Phone, full screen), whole or cropped. The map shows no waterfall and no
 * tree: every path becomes dirt, every bridge log, every incline natural. A known frame also accepts the saved crop.
 */
export function importScreenshot(picture: Picture, frame = findFrame(picture)): ImportResult {
  if (!frame) return { error: 'shape' }
  const paints = paintPicture(picture)
  const counts = countCells(picture, paints, frame)
  const icons = findIcons(picture, paints, frame)
  const halves = readHalves(picture, paints, frame, counts)
  const { onBeach, hidden } = fillHidden(halves, icons)
  const pier = findPier(halves)
  const grid = createGrid()
  const river = buildTerrain(grid, halves)
  const ramps = findRamps(grid, counts, hidden, icons)
  levelPaths(grid, ramps, river, hidden)
  dropSpecks(grid, hidden)
  beachUnderRocks(grid)
  addMouths(grid, halves, hidden)
  repairWater(grid)
  addCoastPieces(grid, hidden, icons, onBeach)
  roundRocks(grid)
  const coast = findGameCoast(grid)
  beachUnderRocks(grid, layGameCoast(grid, coast))
  addBuildings(grid, icons, onBeach, pier)
  addBridges(grid, picture, paints, frame)
  addInclines(grid, ramps)
  straightenNorth(grid)
  settleSteps(grid)
  fixInvalidCells(grid)
  for (const piece of grid.coastPieces) layPiece(grid, piece)
  for (const mouth of grid.mouths) layMouth(grid, mouth)
  fixGrid(grid)
  markTallRocks(grid, coast)
  return { grid, hidden, coast }
}
