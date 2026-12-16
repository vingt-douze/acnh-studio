import { type Fence, type FenceAxis, type FenceMaterial, type Side, fenceArms } from '@/tools/island/terrain/fences'
import type { Grid } from '@/tools/island/terrain/grid'
import { drawWallStones } from './floorPatterns'

const GROUND = 0.55
// An arm with no fence to join stops short of the cell edge.
const FRONT_FREE_END = 0.42
export const FENCE_SHADOW_COLOR = 'rgba(0,0,0,0.2)'

// `path`: an SVG path in cells.
export type FenceRect = [x: number, y: number, width: number, height: number, color: string, shape?: 'stones' | 'round' | { path: string }]
export type FenceShadow = [x: number, y: number, width: number, height: number, radius: number]
// The reach of each arm, from the cell middle.
type Arms = Partial<Record<Side, number>>
type Piece = { art: FrontArt; x: number; ground: number; arms: Arms }
type FrontArt = {
  post: (x: number, ground: number) => FenceRect[]
  // Where a west–east run meets a north–south one.
  center: (x: number, ground: number) => FenceRect[]
  // A west–east run, seen from the front.
  side: (x0: number, x1: number, ground: number) => FenceRect[]
  // A north–south run, seen edge-on.
  edge: (x: number, y0: number, y1: number) => FenceRect[]
  // Half the width of the ground shadow.
  shadow: number
}

const WOOD_POST = 0.84
const WOOD_PLANK = 0.26
const WOOD_PLANKS = [0.14, 0.46]
const [WOOD_DARK, WOOD_LIGHT] = ['#8a5228', '#c47b3b']
function woodPost(x: number, ground: number): FenceRect[] {
  return [[x - 0.08, ground - WOOD_POST, 0.16, WOOD_POST + 0.03, WOOD_DARK]]
}

const WOOD: FrontArt = {
  post: woodPost,
  center: woodPost,
  side: (x0, x1, ground) => WOOD_PLANKS.map((b): FenceRect => [x0, ground - b - WOOD_PLANK, x1 - x0, WOOD_PLANK, WOOD_LIGHT]),
  edge(x, y0, y1) {
    const top = y0 - WOOD_PLANKS[1] - WOOD_PLANK
    return [[x - 0.05, top, 0.1, y1 - WOOD_PLANKS[0] - top, WOOD_LIGHT]]
  },
  shadow: 0.07,
}

const PICKET_HEIGHT = 1
const PICKET_WIDTH = 0.24
const PICKET_RAIL = 0.1
const PICKET_RAILS = [0.2, 0.6]
function picketBoard(x0: number, x1: number, ground: number): FenceRect {
  return [x0, ground - PICKET_HEIGHT, x1 - x0, PICKET_HEIGHT, WOOD_LIGHT]
}

const TALL_WOOD: FrontArt = {
  post: () => [],
  center: (x, ground) => [picketBoard(x - PICKET_WIDTH / 2, x + PICKET_WIDTH / 2, ground)],
  side(x0, x1, ground) {
    // 3 boards a cell, cut at the run ends, so that the gaps stay even from cell to cell.
    const boards = [1 / 6, 1 / 2, 5 / 6].map((b) => Math.floor(x0) + b)
      .map((b) => [Math.max(b - PICKET_WIDTH / 2, x0), Math.min(b + PICKET_WIDTH / 2, x1)])
      .filter(([a, b]) => b > a)
    return [
      ...PICKET_RAILS.map((b): FenceRect => [x0, ground - b - PICKET_RAIL, x1 - x0, PICKET_RAIL, WOOD_DARK]),
      ...boards.map(([a, b]) => picketBoard(a, b, ground)),
    ]
  },
  edge: (x, y0, y1) => [[x - 0.05, y0 - PICKET_HEIGHT, 0.1, y1 - y0 + PICKET_HEIGHT, WOOD_LIGHT]],
  shadow: 0.07,
}

const STONE_HEIGHT = 0.52
const STONE_DEPTH = 0.32
const STONE_BASE = 0.05
const [STONE_TOP, STONE_FACE, STONE_FOOT] = ['#97a4aa', '#66737a', '#4f5a60']

function stoneFace(x0: number, x1: number, y: number): FenceRect[] {
  const [w, top] = [x1 - x0, y - STONE_HEIGHT]
  return [
    [x0, top - STONE_DEPTH, w, STONE_DEPTH, STONE_TOP, 'stones'],
    [x0, top, w, STONE_HEIGHT, STONE_FACE, 'stones'],
    [x0, y - STONE_BASE, w, STONE_BASE, STONE_FOOT],
  ]
}

const STONE: FrontArt = {
  post: () => [],
  center: (x, ground) => stoneFace(x - STONE_DEPTH / 2, x + STONE_DEPTH / 2, ground + STONE_DEPTH / 2),
  side: (x0, x1, ground) => stoneFace(x0, x1, ground + STONE_DEPTH / 2),
  edge(x, y0, y1) {
    const x0 = x - STONE_DEPTH / 2
    return [[x0, y0 - STONE_HEIGHT, STONE_DEPTH, y1 - y0, STONE_TOP, 'stones'], ...stoneFace(x0, x0 + STONE_DEPTH, y1).slice(1)]
  },
  shadow: STONE_DEPTH / 2 + 0.05,
}

// Like the bush, with no axis (tested in game). Each square grows into the joined cells, so that a hedge is one mass.
const HEDGE_MARGIN = 0.1
const HEDGE_RISE = 0.08
const HEDGE_RIM = 0.07
const HEDGE_BAND = 0.1
const HEDGE_CORNER = 0.3
const HEDGE_FOOT_END = 0.14
type HedgeLump = [along: number, radius: number, bulge: number]
const HEDGE_LUMPS: HedgeLump[] = [[0.22, 0.2, 0.07], [0.5, 0.22, 0.07], [0.78, 0.2, 0.07]]
const [HEDGE_FIRST_CORNER_LUMP, HEDGE_LAST_CORNER_LUMP]: HedgeLump[] = [[0.27, 0.15, 0.03], [0.73, 0.15, 0.03]]
const HEDGE_BULGE = 0.07
// Into a joined cell, which another row may draw: the overlap hides the seam.
const HEDGE_OVERLAP = 0.02
const [HEDGE_DARK, HEDGE_MAIN, HEDGE_LIGHT, HEDGE_FOOT] = ['#2f6336', '#519d55', '#72c56a', '#7d8287']

type HedgeCell = { x: number; y: number; joins: Side[] }
type HedgeBox = { x0: number; y0: number; x1: number; y1: number; free: Side[]; core?: boolean }

function hedgeBoxes(joins: Side[]): HedgeBox[] {
  const [m, o] = [HEDGE_MARGIN, HEDGE_OVERLAP]
  const free = (['n', 'e', 's', 'w'] as const).filter((side) => !joins.includes(side))
  const arms: Record<Side, HedgeBox> = {
    n: { x0: m, y0: -o, x1: 1 - m, y1: m, free: ['e', 'w'] },
    e: { x0: 1 - m, y0: m, x1: 1 + o, y1: 1 - m, free: ['n', 's'] },
    s: { x0: m, y0: 1 - m, x1: 1 - m, y1: 1 + o, free: ['e', 'w'] },
    w: { x0: -o, y0: m, x1: m, y1: 1 - m, free: ['n', 's'] },
  }
  return [{ x0: m, y0: m, x1: 1 - m, y1: 1 - m, free, core: true }, ...joins.map((side) => arms[side])]
}

const round3 = (v: number) => Math.round(v * 1000) / 1000

// Clockwise, like the circles, so that one nonzero fill joins them.
function roundedRect(x0: number, y0: number, x1: number, y1: number, [tl, tr, br, bl]: number[]): string {
  const c = round3
  const corner = (r: number, x: number, y: number) => (r ? `A${c(r)} ${c(r)} 0 0 1 ${c(x)} ${c(y)}` : '')
  return (
    `M${c(x0 + tl)} ${c(y0)}H${c(x1 - tr)}${corner(tr, x1, y0 + tr)}V${c(y1 - br)}${corner(br, x1 - br, y1)}` +
    `H${c(x0 + bl)}${corner(bl, x0, y1 - bl)}V${c(y0 + tl)}${corner(tl, x0 + tl, y0)}Z`
  )
}

const circle = (x: number, y: number, r: number) =>
  `M${round3(x - r)} ${round3(y)}A${round3(r)} ${round3(r)} 0 1 1 ${round3(x + r)} ${round3(y)}A${round3(r)} ${round3(r)} 0 1 1 ${round3(x - r)} ${round3(y)}Z`

function hedgeShapes({ x, y, joins }: HedgeCell): { dark: string; main: string } {
  const [ox, oy] = [x, y - HEDGE_RISE]
  const boxes = hedgeBoxes(joins)
  let [dark, main] = ['', '']
  for (const { x0, y0, x1, y1, free, core } of boxes) {
    const inset = (side: Side) => (free.includes(side) ? HEDGE_RIM + (side === 's' ? HEDGE_BAND : 0) : 0)
    const corners = core ? ([['n', 'w'], ['n', 'e'], ['s', 'e'], ['s', 'w']] as const).map(([v, h]) => (free.includes(v) && free.includes(h) ? HEDGE_CORNER : 0)) : [0, 0, 0, 0]
    dark += roundedRect(ox + x0, oy + y0, ox + x1, oy + y1, corners)
    main += roundedRect(ox + x0 + inset('w'), oy + y0 + inset('n'), ox + x1 - inset('e'), oy + y1 - inset('s'), corners.map((r) => r && HEDGE_CORNER - HEDGE_RIM))
    if (!core) continue
    const lumps = (first: Side, last: Side): HedgeLump[] => [
      free.includes(first) ? HEDGE_FIRST_CORNER_LUMP : HEDGE_LUMPS[0],
      HEDGE_LUMPS[1],
      free.includes(last) ? HEDGE_LAST_CORNER_LUMP : HEDGE_LUMPS[2],
    ]
    for (const [side, first, last] of [['n', 'w', 'e'], ['s', 'w', 'e'], ['w', 'n', 's'], ['e', 'n', 's']] as const) {
      if (!free.includes(side)) continue
      for (const [along, r, bulge] of lumps(first, last)) {
        const d = r - bulge
        const [cx, cy] = { n: [along, y0 + d], s: [along, y1 - d], w: [x0 + d, along], e: [x1 - d, along] }[side]
        const lift = { n: 0, s: HEDGE_BAND, w: HEDGE_BAND / 2, e: HEDGE_BAND / 2 }[side]
        dark += circle(ox + cx, oy + cy, r)
        main += circle(ox + cx, oy + cy - lift, r - HEDGE_RIM)
      }
    }
  }
  return { dark, main }
}

// One path a colour for the whole row, so that no seam shows between two cells.
function hedgeRects(cells: HedgeCell[]): FenceRect[] {
  if (!cells.length) return []
  const boxes = cells.flatMap(({ x, y, joins }) => hedgeBoxes(joins).map((b) => ({ ...b, x, y: y - HEDGE_RISE })))
  const [x0, y0] = [Math.min(...boxes.map((b) => b.x + b.x0)) - HEDGE_BULGE, Math.min(...boxes.map((b) => b.y + b.y0)) - HEDGE_BULGE]
  const [x1, y1] = [Math.max(...boxes.map((b) => b.x + b.x1)) + HEDGE_BULGE, Math.max(...boxes.map((b) => b.y + b.y1)) + HEDGE_BULGE]
  const shapes = cells.map(hedgeShapes)
  const path = (color: string, d: string): FenceRect => [x0, y0, x1 - x0, y1 - y0, color, { path: d }]
  return [
    ...boxes.filter((b) => b.free.includes('s')).map((b): FenceRect => {
      const [w, e] = [b.free.includes('w') ? HEDGE_FOOT_END : 0, b.free.includes('e') ? HEDGE_FOOT_END : 0]
      return [b.x + b.x0 + w, b.y + b.y1 - 0.02, b.x1 - b.x0 - w - e, HEDGE_BULGE + 0.05, HEDGE_FOOT]
    }),
    path(HEDGE_DARK, shapes.map((shape) => shape.dark).join('')),
    path(HEDGE_MAIN, shapes.map((shape) => shape.main).join('')),
    ...cells.map(({ x, y }): FenceRect => [x + 0.23, y - HEDGE_RISE + HEDGE_MARGIN + 0.06, 0.26, 0.12, HEDGE_LIGHT, 'round']),
  ]
}

function hedgeShadows({ x, y, joins }: HedgeCell): FenceShadow[] {
  return hedgeBoxes(joins).map(({ x0, y0, x1, y1, core }) => [x + x0 - 0.02, y + y0 + 0.03, x1 - x0 + 0.04, y1 - y0 + 0.03, core ? HEDGE_CORNER : 0])
}

const ZEN_BASE = 0.26
const ZEN_PLASTER = 0.42
const ZEN_EAVE = 0.1
const ZEN_RIDGE = 0.06
const [ROOF_TOP, ROOF_DARK, PLASTER, PLASTER_BASE] = ['#646b7a', '#3e4452', '#ebe6d9', '#a9aeae']

function zenFace(x0: number, x1: number, y: number): FenceRect[] {
  const w = x1 - x0
  const top = y - ZEN_BASE - ZEN_PLASTER
  return [
    ...zenRoof(x0, top - STONE_DEPTH, w, STONE_DEPTH, 'h'),
    [x0, top, w, ZEN_PLASTER, PLASTER],
    [x0, y - ZEN_BASE, w, ZEN_BASE, PLASTER_BASE, 'stones'],
    [x0, top, w, ZEN_EAVE, ROOF_DARK],
  ]
}

function zenRoof(x: number, y: number, w: number, h: number, axis: FenceAxis): FenceRect[] {
  const ridge: FenceRect = axis === 'h'
    ? [x, y + (h - ZEN_RIDGE) / 2, w, ZEN_RIDGE, ROOF_DARK]
    : [x + (w - ZEN_RIDGE) / 2, y, ZEN_RIDGE, h, ROOF_DARK]
  return [[x, y, w, h, ROOF_TOP], ridge]
}

const ZEN: FrontArt = {
  post: () => [],
  center: (x, ground) => zenFace(x - STONE_DEPTH / 2, x + STONE_DEPTH / 2, ground + STONE_DEPTH / 2),
  side: (x0, x1, ground) => zenFace(x0, x1, ground + STONE_DEPTH / 2),
  edge(x, y0, y1) {
    const x0 = x - STONE_DEPTH / 2
    const height = ZEN_BASE + ZEN_PLASTER
    return [...zenRoof(x0, y0 - height, STONE_DEPTH, y1 - y0, 'v'), ...zenFace(x0, x0 + STONE_DEPTH, y1).slice(2)]
  },
  shadow: STONE_DEPTH / 2 + 0.05,
}

const METAL_POST = 0.8
const METAL_RAIL = 0.1
const METAL_RAILS = [0.1, 0.6]
const [METAL_MAIN, METAL_DARK] = ['#2a9ca6', '#1a6a72']
function metalPost(x: number, ground: number): FenceRect[] {
  return [[x - 0.07, ground - METAL_POST, 0.14, METAL_POST + 0.03, METAL_MAIN]]
}

const METAL: FrontArt = {
  post: metalPost,
  center: metalPost,
  side(x0, x1, ground) {
    // At a third and two thirds of each cell, so that the gaps stay even from cell to cell.
    const bars = [Math.floor(x0) + 1 / 3, Math.floor(x0) + 2 / 3, Math.floor(x0) + 4 / 3].filter((b) => b > x0 + 0.05 && b < x1 - 0.05)
    const [barTop, barBottom] = [ground - METAL_RAILS[1], ground - METAL_RAILS[0]]
    return [
      ...bars.map((b): FenceRect => [b - 0.05, barTop, 0.1, barBottom - barTop, METAL_DARK]),
      ...METAL_RAILS.map((b): FenceRect => [x0, ground - b - METAL_RAIL, x1 - x0, METAL_RAIL, METAL_MAIN]),
    ]
  },
  edge(x, y0, y1) {
    const top = y0 - METAL_RAILS[1] - METAL_RAIL
    return [[x - 0.05, top, 0.1, y1 - METAL_RAILS[0] - top, METAL_MAIN]]
  },
  shadow: 0.07,
}

type FrontFence = Fence & { material: Exclude<FenceMaterial, 'hedge'> }
const FRONT_ART: Record<FrontFence['material'], FrontArt> = { corral: WOOD, verticalBoard: TALL_WOOD, stone: STONE, iron: METAL, zen: ZEN }
const isFront = (fence: Fence): fence is FrontFence => fence.material !== 'hedge'
const hedgeCells = (grid: Grid, fences: Fence[]): HedgeCell[] =>
  fences.filter((f) => f.material === 'hedge').map((f) => ({ x: f.x, y: f.y, joins: [...fenceArms(grid, f).keys()] }))

// The ground shadows, under the buildings and trees.
export function drawFences(ctx: CanvasRenderingContext2D, grid: Grid, s: number, fences = grid.fences): void {
  const shadows = [...fences.filter(isFront).flatMap((f) => pieceShadows(frontPiece(grid, f))), ...hedgeCells(grid, fences).flatMap(hedgeShadows)]
  if (!shadows.length) return
  ctx.save()
  ctx.scale(s, s)
  // One fill, so that two shadows do not darken where they meet.
  const path = new Path2D()
  for (const [x, y, w, h, r] of shadows) path.roundRect(x, y, w, h, r)
  ctx.fillStyle = FENCE_SHADOW_COLOR
  ctx.fill(path)
  ctx.restore()
}

// The front views of one row, sorted with the buildings and trees.
export function drawFenceRow(ctx: CanvasRenderingContext2D, grid: Grid, s: number, fences: Fence[]): void {
  const rects = [...rowRects(fences.filter(isFront).map((f) => frontPiece(grid, f))), ...hedgeRects(hedgeCells(grid, fences))]
  if (!rects.length) return
  ctx.save()
  for (const [x, y, w, h, color, shape] of rects) {
    ctx.fillStyle = color
    if (shape === 'round') {
      ctx.beginPath()
      ctx.ellipse((x + w / 2) * s, (y + h / 2) * s, (w / 2) * s, (h / 2) * s, 0, 0, 2 * Math.PI)
      ctx.fill()
      continue
    }
    if (typeof shape === 'object') {
      ctx.save()
      ctx.scale(s, s)
      ctx.fill(new Path2D(shape.path))
      ctx.restore()
      continue
    }
    ctx.fillRect(x * s, y * s, w * s, h * s)
    if (shape !== 'stones') continue
    const path = new Path2D()
    path.rect(x * s, y * s, w * s, h * s)
    drawWallStones(ctx, path, s)
  }
  ctx.restore()
}

export function loneFenceArt(material: FenceMaterial, axis: FenceAxis): { rects: FenceRect[]; shadows: FenceShadow[] } {
  if (material === 'hedge') return { rects: hedgeRects([{ x: 0, y: 0, joins: [] }]), shadows: hedgeShadows({ x: 0, y: 0, joins: [] }) }
  const art = FRONT_ART[material]
  const arms = axis === 'h' ? { w: FRONT_FREE_END, e: FRONT_FREE_END } : { n: FRONT_FREE_END, s: FRONT_FREE_END }
  const piece = { art, x: 0.5, ground: GROUND, arms }
  return { rects: rowRects([piece]), shadows: pieceShadows(piece) }
}

function frontPiece(grid: Grid, fence: FrontFence): Piece {
  const art = FRONT_ART[fence.material]
  const arms: Arms = {}
  for (const [side, joined] of fenceArms(grid, fence)) arms[side] = joined ? 0.5 : FRONT_FREE_END
  return { art, x: fence.x + 0.5, ground: fence.y + GROUND, arms }
}

/**
 * Back to front. A post goes over the boards of both cells it joins. North–south, the post at the back goes behind the
 * boards and the post at the front goes over them, so the north arm comes first and the south arm last.
 */
function rowRects(pieces: Piece[]): FenceRect[] {
  const rects: FenceRect[] = []
  for (const { art, x, ground: g, arms: { n } } of pieces) {
    if (!n) continue
    if (n < 0.5) rects.push(...art.post(x, g - n))
    rects.push(...art.edge(x, g - n, g))
  }
  for (const { art, x, ground: g, arms: { w, e } } of pieces) {
    if (w) rects.push(...art.side(x - w, x, g))
    if (e) rects.push(...art.side(x, x + e, g))
  }
  for (const { art, x, ground: g, arms: { n, e, s, w } } of pieces) {
    if (w) rects.push(...art.post(x - w, g))
    if (e) rects.push(...art.post(x + e, g))
    if ((n || s) && (w || e)) rects.push(...art.center(x, g))
  }
  for (const { art, x, ground: g, arms: { s } } of pieces) {
    if (s) rects.push(...art.edge(x, g, g + s), ...art.post(x, g + s))
  }
  return rects
}

function pieceShadows({ art: { shadow: r }, x, ground: g, arms: { n = 0, e = 0, s = 0, w = 0 } }: Piece): FenceShadow[] {
  const shadows: FenceShadow[] = []
  if (w || e) shadows.push([x - w - 0.06, g - r, w + e + 0.12, 2 * r, r])
  if (n || s) shadows.push([x - r - 0.04, g - n - 0.06, 2 * r + 0.08, n + s + 0.13, r])
  return shadows
}
