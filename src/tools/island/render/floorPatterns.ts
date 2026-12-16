import { Floor } from '@/tools/island/terrain/grid'

// One motif per path, a hint of its game texture: filled shapes a bit lighter or darker, never lines.
type Motif = { w: number; h: number; draw: (ctx: CanvasRenderingContext2D) => void }
type Point = [number, number]

const light = (alpha: number) => `rgba(255, 250, 235, ${alpha})`
const dark = (alpha: number) => `rgba(60, 35, 15, ${alpha})`

// The same shapes on every load (mulberry32).
function random(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Irregular polygons with `corners` corners, one per cell of a `cols` × `rows` grid on the w × h
// tile, the odd rows shifted by half a cell. Radius `r`, ± `jitter` × r. `spread`: how far a polygon
// moves from the middle of its cell, as a fraction of the cell.
type Scatter = { w: number; h: number; cols: number; rows: number; r: number; corners: number; jitter: number; spread: number }

function scatter(seed: number, o: Scatter): Point[][] {
  const rand = random(seed)
  const cw = o.w / o.cols
  const ch = o.h / o.rows
  const list: Point[][] = []
  for (let j = 0; j < o.rows; j++) {
    for (let i = 0; i < o.cols; i++) {
      const x = (i + 0.5 + (j % 2) / 2 + o.spread * (rand() - 0.5)) * cw
      const y = (j + 0.5 + o.spread * (rand() - 0.5)) * ch
      list.push(stone(rand, x, y, o.r, o.corners, o.jitter))
    }
  }
  return list
}

function stone(rand: () => number, x: number, y: number, r: number, corners: number, jitter: number): Point[] {
  const turn = rand()
  return Array.from({ length: corners }, (_, k): Point => {
    const a = ((k + turn) / corners) * 2 * Math.PI
    const d = r * (1 + jitter * (2 * rand() - 1))
    return [x + d * Math.cos(a), y + d * Math.sin(a)]
  })
}

// Paving of stones of many sizes, without a grid. First, circles packed on the w × h tile: `tries`
// random places, the radius going down from `rMax` to `rMin`, kept where the circle touches no other
// (across the tile edges too). Then each stone is the part of the tile nearer to its circle than to
// the others (power diagram), smaller by `joint` / 2 on each side: big circles give big stones.
type Paving = { w: number; h: number; rMax: number; rMin: number; joint: number; tries: number }

function paving(seed: number, o: Paving): Point[][] {
  const rand = random(seed)
  const circles: { x: number; y: number; r: number }[] = []
  for (let k = 0; k < o.tries; k++) {
    const r = o.rMax - ((o.rMax - o.rMin) * k) / o.tries
    const x = rand() * o.w
    const y = rand() * o.h
    const fits = circles.every((c) => {
      const dx = Math.abs(c.x - x)
      const dy = Math.abs(c.y - y)
      return Math.hypot(Math.min(dx, o.w - dx), Math.min(dy, o.h - dy)) >= c.r + r
    })
    if (fits) circles.push({ x, y, r })
  }
  const copies = circles.flatMap((c) => [-o.w, 0, o.w].flatMap((dx) => [-o.h, 0, o.h].map((dy) => ({ ...c, x: c.x + dx, y: c.y + dy }))))
  return circles.map((c) => {
    let cell: Point[] = [[c.x - 2, c.y - 2], [c.x + 2, c.y - 2], [c.x + 2, c.y + 2], [c.x - 2, c.y + 2]]
    for (const d of copies) {
      const length = Math.hypot(d.x - c.x, d.y - c.y)
      if (length === 0) continue
      // Keep p where |p - c|² - c.r² <= |p - d|² - d.r², then move the edge in by joint / 2.
      const nx = (d.x - c.x) / length
      const ny = (d.y - c.y) / length
      const k = (d.x ** 2 + d.y ** 2 - c.x ** 2 - c.y ** 2 - d.r ** 2 + c.r ** 2) / (2 * length) - o.joint / 2
      cell = clip(cell, nx, ny, k)
    }
    return cell
  })
}

// The part of the polygon where p · n <= k (Sutherland-Hodgman).
function clip(points: Point[], nx: number, ny: number, k: number): Point[] {
  const out: Point[] = []
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]
    const a = p[0] * nx + p[1] * ny - k
    const b = q[0] * nx + q[1] * ny - k
    if (a <= 0) out.push(p)
    if (a * b < 0) out.push([p[0] + (q[0] - p[0]) * (a / (a - b)), p[1] + (q[1] - p[1]) * (a / (a - b))])
  })
  return out
}

function polygon(ctx: CanvasRenderingContext2D, points: Point[], r: number): void {
  const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  ctx.moveTo(...mid(points[points.length - 1], points[0]))
  const edge = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])
  points.forEach((p, i) => {
    const prev = points[(i + points.length - 1) % points.length]
    const next = points[(i + 1) % points.length]
    ctx.arcTo(p[0], p[1], ...mid(p, next), Math.min(r, edge(prev, p) / 2, edge(p, next) / 2))
  })
  ctx.closePath()
}

// The polygons at their place and one tile away on each side: a polygon cut by an edge of the tile
// goes on in the next tile.
function fillTiled(ctx: CanvasRenderingContext2D, w: number, h: number, ink: string, trace: (dx: number, dy: number) => void): void {
  ctx.beginPath()
  for (const dy of [-h, 0, h]) {
    for (const dx of [-w, 0, w]) trace(dx, dy)
  }
  ctx.fillStyle = ink
  ctx.fill()
}

function fillPolygons(ctx: CanvasRenderingContext2D, w: number, h: number, list: Point[][], r: number, ink: string): void {
  fillTiled(ctx, w, h, ink, (dx, dy) => {
    for (const points of list) polygon(ctx, points.map(([x, y]) => [x + dx, y + dy]), r)
  })
}

function brick(x: number, y: number, w: number, h: number, gap: number): Point[] {
  return [
    [x + gap, y + gap],
    [x + w - gap, y + gap],
    [x + w - gap, y + h - gap],
    [x + gap, y + h - gap],
  ]
}

const STONES = paving(1, { w: 3, h: 3, rMax: 0.34, rMin: 0.12, joint: 0.08, tries: 3000 })
const FLAGSTONES = paving(2, { w: 4, h: 4, rMax: 0.5, rMin: 0.16, joint: 0.07, tries: 3000 })
const WALL_STONES = paving(5, { w: 2, h: 2, rMax: 0.17, rMin: 0.11, joint: 0.05, tries: 3000 })
const GRAINS = scatter(3, { w: 4, h: 4, cols: 5, rows: 4, r: 0.04, corners: 5, jitter: 0.3, spread: 0.9 })

const RIPPLE_TILE = 4
const RIPPLE_ROWS = 9
type Ripple = { x0: number; y0: number; x1: number; y1: number; bend: number; thick: number }
const RIPPLES: Ripple[] = []
{
  const rand = random(4)
  const step = RIPPLE_TILE / RIPPLE_ROWS
  for (let j = 0; j < RIPPLE_ROWS; j++) {
    const start = rand() * RIPPLE_TILE
    let x = start
    while (true) {
      const length = 1 + 1.1 * rand()
      if (x + length > start + RIPPLE_TILE - 0.2) break
      const y = (j + 0.5) * step + 0.12 * (rand() - 0.5)
      const tilt = 0.12 * (rand() - 0.5)
      RIPPLES.push({ x0: x, y0: y - tilt, x1: x + length, y1: y + tilt, bend: 0.06 + 0.1 * rand(), thick: 0.09 + 0.07 * rand() })
      x += length + 0.2 + 0.5 * rand()
    }
  }
}

function ripple(ctx: CanvasRenderingContext2D, { x0, y0, x1, y1, bend, thick }: Ripple): void {
  const mx = (x0 + x1) / 2
  const my = (y0 + y1) / 2 - bend
  ctx.moveTo(x0, y0)
  ctx.quadraticCurveTo(mx, my - thick, x1, y1)
  ctx.quadraticCurveTo(mx, my + thick, x0, y0)
  ctx.closePath()
}

function fillRipples(ctx: CanvasRenderingContext2D, w: number, h: number, list: Ripple[], ink: string): void {
  fillTiled(ctx, w, h, ink, (dx, dy) => {
    for (const r of list) ripple(ctx, { ...r, x0: r.x0 + dx, x1: r.x1 + dx, y0: r.y0 + dy, y1: r.y1 + dy })
  })
}

function earth(seed: number, streakInk: string, pebbleInk: string): Motif {
  const tile = { w: 3, h: 3 }
  const rand = random(seed)
  const streaks: Ripple[] = []
  for (let j = 0; j < tile.h; j++) {
    for (let i = 0; i < tile.w; i++) {
      const x = i + 0.5 + 0.8 * (rand() - 0.5)
      const y = j + 0.5 + 0.8 * (rand() - 0.5)
      const half = 0.1 + 0.12 * rand()
      const angle = 0.8 * (rand() - 0.5)
      const [dx, dy] = [half * Math.cos(angle), half * Math.sin(angle)]
      streaks.push({ x0: x - dx, y0: y - dy, x1: x + dx, y1: y + dy, bend: 0.02 + 0.03 * rand(), thick: 0.025 + 0.015 * rand() })
    }
  }
  const pebbles = scatter(seed + 1, { ...tile, cols: 5, rows: 4, r: 0.045, corners: 5, jitter: 0.35, spread: 0.9 })
  return {
    ...tile,
    draw: (ctx) => {
      fillRipples(ctx, tile.w, tile.h, streaks, streakInk)
      fillPolygons(ctx, tile.w, tile.h, pebbles, 0.03, pebbleInk)
    },
  }
}

// Herringbone: a horizontal brick 2u × u and a vertical one u × 2u, repeated by (u, u) and (2u, -2u).
// Each brick takes 1 of 2 close shades, the same on each copy of the tile: the shade comes from the brick
// place modulo the tile.
const HERRINGBONE_UNIT = 1 / 3
const HERRINGBONE_TILE = 4
const HERRINGBONE_INKS = [light(0.1), light(0.15)]
const HERRINGBONE: Point[][][] = HERRINGBONE_INKS.map(() => [])
{
  const n = HERRINGBONE_TILE / HERRINGBONE_UNIT
  const mod = (a: number) => ((a % n) + n) % n
  for (let i = -3; i <= n + 2; i++) {
    for (let j = -Math.ceil(n / 4) - 1; j <= Math.ceil(n / 4) + 1; j++) {
      const x = (i + 2 * j) * HERRINGBONE_UNIT
      const y = (i - 2 * j) * HERRINGBONE_UNIT
      const key = mod(i + 2 * j) * n + mod(i - 2 * j)
      for (const [half, w, h, dy] of [[0, 2, 1, 0], [1, 1, 2, 1]]) {
        const ink = random(1000 + 2 * key + half)() < 0.7 ? 0 : 1
        HERRINGBONE[ink].push(brick(x, y + dy * HERRINGBONE_UNIT, w * HERRINGBONE_UNIT, h * HERRINGBONE_UNIT, 0.035))
      }
    }
  }
}

const WOOD_TILE = { w: 6, h: 3 }
const WOOD_INKS = [light(0.05), light(0.08)]
const PLANKS: Point[][][] = WOOD_INKS.map(() => [])
{
  const rand = random(5)
  for (let j = 0; j < 3 * WOOD_TILE.h; j++) {
    const count = rand() < 0.5 ? 2 : 3
    const parts = Array.from({ length: count }, () => 0.8 + 0.4 * rand())
    const total = parts.reduce((a, b) => a + b)
    let x = rand() * WOOD_TILE.w
    let ink = rand() < 0.5 ? 0 : 1
    for (const part of parts) {
      const length = (part / total) * WOOD_TILE.w
      for (const dx of [-WOOD_TILE.w, 0]) PLANKS[ink].push(brick(x + dx, j / 3, length, 1 / 3, 0.03))
      x += length
      ink = 1 - ink
    }
  }
}

// Fans of small stones (seigaiha): stones in rings around the bottom tip of each fan. Rows of fans
// FAN_RADIUS / 2 apart, every other row shifted by half a fan, each row over the one above it.
const FAN_RADIUS = 1
const FAN_JOINT = 0.08
// The tile holds FAN_COLS × FAN_ROWS fans (FAN_ROWS even), so the lighter stones do not repeat
// on every fan.
const FAN_COLS = 3
const FAN_ROWS = 4
// Counts 2 then 3, so the joints of 2 rings never line up.
const FAN: Point[][] = []
{
  const rings = [[0, 0.44, 1], [0.44, 0.75, 2], [0.75, 1, 3]]
  for (const [inner, outer, count] of rings.map(([a, b, n]) => [a * FAN_RADIUS, b * FAN_RADIUS, n])) {
    const r0 = inner + FAN_JOINT / 2
    const r1 = outer - FAN_JOINT / 2
    const gap = FAN_JOINT / ((r0 + r1) / 2)
    for (let k = 0; k < count; k++) {
      const a0 = Math.PI + (Math.PI * k) / count + (k === 0 ? 0 : gap / 2)
      const a1 = Math.PI + (Math.PI * (k + 1)) / count - (k === count - 1 ? 0 : gap / 2)
      const arc = (r: number) => Array.from({ length: 6 }, (_, i): Point => {
        const a = a0 + ((a1 - a0) * i) / 5
        return [r * Math.cos(a), r * Math.sin(a)]
      })
      const points = inner === 0 ? [...arc(r1), [0, 0] as Point] : [...arc(r1), ...arc(r0).reverse()]
      FAN.push(points)
    }
  }
}
// 1 stone in 4 lighter, as on the stone path (0.12 and 0.17 after the tile fade): the alpha of
// each stone before the fade.
const FAN_SHADES = (() => {
  const rand = random(6)
  return Array.from({ length: FAN_COLS * FAN_ROWS * FAN.length }, () => (rand() < 1 / 4 ? 1 : 0.7))
})()

// The fans are drawn opaque, each fan first clearing the place under it, then the whole tile is
// faded to the ink: the joints show the path colour, never 2 fans over each other. Each fan clears
// a disc FAN_JOINT / 2 wider than the fan, so the joint between 2 fans is as wide as within one.
function drawFans(ctx: CanvasRenderingContext2D): void {
  const w = 2 * FAN_RADIUS
  const step = FAN_RADIUS / 2
  for (let j = -3; j <= FAN_ROWS + 2; j++) {
    for (let i = -1; i <= FAN_COLS; i++) {
      const fan = ((j + FAN_ROWS) % FAN_ROWS) * FAN_COLS + ((i + FAN_COLS) % FAN_COLS)
      const x = i * w + (j % 2 === 0 ? 0 : FAN_RADIUS)
      const y = j * step
      ctx.globalCompositeOperation = 'destination-out'
      ctx.globalAlpha = 1
      ctx.beginPath()
      ctx.arc(x, y, FAN_RADIUS + FAN_JOINT / 2, 0, 2 * Math.PI)
      ctx.fill()
      ctx.globalCompositeOperation = 'source-over'
      ctx.fillStyle = 'rgb(255, 250, 235)'
      FAN.forEach((points, s) => {
        ctx.globalAlpha = FAN_SHADES[fan * FAN.length + s]
        ctx.beginPath()
        polygon(ctx, points.map(([px, py]) => [px + x, py + y]), 0.08)
        ctx.fill()
      })
    }
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = 'rgba(0, 0, 0, 0.17)'
  ctx.fillRect(-1, -1, FAN_COLS * w + 2, FAN_ROWS * step + 2)
}

const MOTIFS: Record<Exclude<Floor, typeof Floor.None>, Motif> = {
  [Floor.Dirt]: earth(10, dark(0.1), light(0.17)),
  [Floor.DarkDirt]: earth(20, light(0.08), dark(0.12)),
  [Floor.Stone]: {
    w: 3,
    h: 3,
    draw: (ctx) => {
      fillPolygons(ctx, 3, 3, STONES.filter((_, i) => i % 4 !== 0), 0.08, light(0.12))
      fillPolygons(ctx, 3, 3, STONES.filter((_, i) => i % 4 === 0), 0.08, light(0.17))
    },
  },
  [Floor.Brick]: {
    w: HERRINGBONE_TILE,
    h: HERRINGBONE_TILE,
    draw: (ctx) => {
      HERRINGBONE.forEach((bricks, i) => {
        ctx.beginPath()
        for (const points of bricks) polygon(ctx, points, 0.03)
        ctx.fillStyle = HERRINGBONE_INKS[i]
        ctx.fill()
      })
    },
  },
  [Floor.ArchedTile]: { w: FAN_COLS * 2 * FAN_RADIUS, h: (FAN_ROWS * FAN_RADIUS) / 2, draw: drawFans },
  [Floor.Sand]: {
    w: RIPPLE_TILE,
    h: RIPPLE_TILE,
    draw: (ctx) => {
      fillRipples(ctx, RIPPLE_TILE, RIPPLE_TILE, RIPPLES, dark(0.06))
      fillPolygons(ctx, RIPPLE_TILE, RIPPLE_TILE, GRAINS, 0.02, light(0.4))
    },
  },
  [Floor.TerraCotta]: {
    w: 4,
    h: 4,
    draw: (ctx) => {
      fillPolygons(ctx, 4, 4, FLAGSTONES.filter((_, i) => i % 3 === 0), 0.04, light(0.22))
      fillPolygons(ctx, 4, 4, FLAGSTONES.filter((_, i) => i % 3 !== 0), 0.04, light(0.12))
    },
  },
  [Floor.Wood]: {
    ...WOOD_TILE,
    draw: (ctx) => {
      PLANKS.forEach((planks, i) => {
        ctx.beginPath()
        for (const points of planks) polygon(ctx, points, 0.03)
        ctx.fillStyle = WOOD_INKS[i]
        ctx.fill()
      })
    },
  },
  [Floor.Custom]: {
    w: 1,
    h: 1,
    draw: (ctx) => {
      ctx.beginPath()
      polygon(ctx, [[0.5, 0.25], [0.75, 0.5], [0.5, 0.75], [0.25, 0.5]], 0.04)
      ctx.fillStyle = light(0.12)
      ctx.fill()
    },
  },
}

// The stone fence: stones rounder and more even than on the stone path, so that a wall on that path shows.
const WALL: Motif = { w: 2, h: 2, draw: (ctx) => fillPolygons(ctx, 2, 2, WALL_STONES, 0.06, light(0.2)) }

// The tile is drawn once on whole device pixels, then scaled back to the cells.
function makePattern(ctx: CanvasRenderingContext2D, motif: Motif, s: number): CanvasPattern | null {
  const px = s * ctx.getTransform().a
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(motif.w * px))
  canvas.height = Math.max(1, Math.round(motif.h * px))
  const tile = canvas.getContext('2d')
  if (!tile) return null
  tile.scale(canvas.width / motif.w, canvas.height / motif.h)
  motif.draw(tile)
  const pattern = ctx.createPattern(canvas, 'repeat')
  pattern?.setTransform(new DOMMatrix().scale((motif.w * s) / canvas.width, (motif.h * s) / canvas.height))
  return pattern
}

// Margins draw in cell units: the same device-pixel tile needs a different pattern transform.
const patterns = new Map<Motif, { px: number; s: number; pattern: CanvasPattern | null }>()

export function drawFloorPattern(ctx: CanvasRenderingContext2D, floor: Floor, path: Path2D, s: number): void {
  if (floor !== Floor.None) fillMotif(ctx, MOTIFS[floor], path, s)
}

export function drawWallStones(ctx: CanvasRenderingContext2D, path: Path2D, s: number): void {
  fillMotif(ctx, WALL, path, s)
}

function fillMotif(ctx: CanvasRenderingContext2D, motif: Motif, path: Path2D, s: number): void {
  const px = s * ctx.getTransform().a
  let cached = patterns.get(motif)
  if (cached?.px !== px || cached.s !== s) {
    cached = { px, s, pattern: makePattern(ctx, motif, s) }
    patterns.set(motif, cached)
  }
  if (!cached.pattern) return
  ctx.fillStyle = cached.pattern
  ctx.fill(path)
}

const swatches = new Map<Motif, string>()

// Transparent: the picker tile gives the colour.
export function floorSwatch(floor: Exclude<Floor, typeof Floor.None>): string {
  return swatch(MOTIFS[floor])
}

// 2 cells wide, as the wall tile: it repeats with no seam.
export function wallStonesSwatch(): string {
  return swatch(WALL)
}

function swatch(motif: Motif): string {
  let url = swatches.get(motif)
  if (url) return url
  const cells = 2
  const s = 20
  const scale = 2
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = cells * s * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  ctx.scale(scale, scale)
  const pattern = makePattern(ctx, motif, s)
  if (!pattern) return ''
  ctx.fillStyle = pattern
  ctx.fillRect(0, 0, cells * s, cells * s)
  url = `url(${canvas.toDataURL()})`
  swatches.set(motif, url)
  return url
}
