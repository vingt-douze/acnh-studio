import { ACRE_SIZE, ACRES_X, ACRES_Y, GRID_HEIGHT, GRID_WIDTH } from '@/tools/island/terrain/grid'

export type Picture = { width: number; height: number; data: Uint8Array | Uint8ClampedArray }

// What a pixel of the game map shows. Measured on 1280×720 screenshots of the map (Nook Phone, full screen).
export const Paint = {
  Other: 0,
  Water: 1,
  Sand: 2,
  Rock: 3,
  Path: 4,
  Bridge: 5,
  // The light steps of an incline. Its dark steps read as Path.
  Step: 6,
  Grass0: 7,
  Grass1: 8,
  Grass2: 9,
  Grass3: 10,
  Dark: 11,
  White: 12,
  // Houses: yellow for villagers, pink for players, orange for the house of the chosen resident. The pin is orange too.
  Yellow: 13,
  Pink: 14,
  Orange: 15,
} as const
export type Paint = (typeof Paint)[keyof typeof Paint]
export const PAINTS = 16

export const PALETTE: [Paint, number][] = [
  [Paint.Water, 0x78d7c2],
  [Paint.Sand, 0xece6a2],
  [Paint.Rock, 0x747c8c],
  [Paint.Path, 0xb8aa70],
  [Paint.Path, 0xac9862],
  [Paint.Bridge, 0x84866e],
  [Paint.Step, 0xf0db9d],
  [Paint.Grass0, 0x447c40],
  [Paint.Grass1, 0x45a140],
  [Paint.Grass2, 0x60c54a],
  [Paint.Grass3, 0x6ed84f],
  [Paint.Dark, 0x524c40],
  [Paint.White, 0xfffdfb],
  [Paint.Yellow, 0xffb515],
  [Paint.Pink, 0xff82ad],
  [Paint.Pink, 0xe05775],
  [Paint.Orange, 0xf26a2c],
]
// Farther than this squared distance from every colour, a pixel is Other: a blend, an outline, a label.
const MAX_DISTANCE = 3000

export function paintOf(r: number, g: number, b: number): Paint {
  let best: Paint = Paint.Other
  let bestDistance = MAX_DISTANCE
  for (const [paint, rgb] of PALETTE) {
    const d = (r - (rgb >> 16)) ** 2 + (g - ((rgb >> 8) & 0xff)) ** 2 + (b - (rgb & 0xff)) ** 2
    if (d < bestDistance) {
      best = paint
      bestDistance = d
    }
  }
  return best
}

export function paintPicture(picture: Picture): Uint8Array {
  const paints = new Uint8Array(picture.width * picture.height)
  const { data } = picture
  for (let i = 0; i < paints.length; i++) paints[i] = paintOf(data[i * 4], data[i * 4 + 1], data[i * 4 + 2])
  return paints
}

// Where cell (0, 0) starts on the screenshot, and the size of a cell, in pixels.
export type Frame = { x: number; y: number; pitch: number }

// Measured on 1280×720 from the acre lines. The map fills the same share of the screen at every size.
const REFERENCE = { width: 1280, x: 353.6, y: 117.8, pitch: 5.336 }
// Island Studio exports use 10 px per cell and a 6-cell sea margin (render/exportImage.ts).
const STUDIO_EXPORT = { width: 1240, height: 1080, x: 60, y: 60, pitch: 10 }

export function frameOf(width: number, height: number): Frame | undefined {
  if (Math.abs(width / height - 16 / 9) > 0.02) return undefined
  const k = width / REFERENCE.width
  return { x: REFERENCE.x * k, y: REFERENCE.y * k, pitch: REFERENCE.pitch * k }
}

// A pixel of a dashed acre line is brighter than the pixels 2 px away across the line by more than this (sum of RGB).
const LINE_CONTRAST = 30
// Past this excess, a pixel counts no more: a bright label weighs as much as a line, the bold acre lines of a Happy
// Island Designer export more than its thin cell lines.
const MAX_EXCESS = 100

/**
 * The game moves the map on the screen: about 5 cells higher with a Dream Address, about 8 cells to the right with 3
 * columns of residents (measured on 19 islands). Its dashed acre lines give its place, searched closer than an acre
 * to the usual place. Island Studio exports have a fixed sea margin instead. A picture of another shape, cropped or
 * resized, is searched whole. Undefined without a map.
 */
export function findFrame(picture: Picture): Frame | undefined {
  const usual = frameOf(picture.width, picture.height)
  if (usual) return alignFrame(picture, usual)
  if (Math.abs(picture.width / picture.height - STUDIO_EXPORT.width / STUDIO_EXPORT.height) > 0.002) return detectFrame(picture)
  const k = picture.width / STUDIO_EXPORT.width
  return { x: STUDIO_EXPORT.x * k, y: STUDIO_EXPORT.y * k, pitch: STUDIO_EXPORT.pitch * k }
}

export function alignFrame(picture: Picture, usual: Frame): Frame {
  const k = picture.width / REFERENCE.width
  const { columns, rows } = lineCounts(picture, Math.max(1, Math.round(2 * k)), seen)
  const x = lineOrigin(columns, ACRES_X, usual.x - 40 * k, usual.x + 60 * k, usual.pitch)
  const y = lineOrigin(rows, ACRES_Y, usual.y - 40 * k, usual.y + 20 * k, usual.pitch)
  return { x: x ?? usual.x, y: y ?? usual.y, pitch: usual.pitch }
}

const seen = (contrast: number) => (contrast > LINE_CONTRAST ? 1 : 0)
const excess = (contrast: number) => Math.min(MAX_EXCESS, Math.max(0, contrast - LINE_CONTRAST))
// How much brighter the pixels are than the pixels `d` away on both sides, weighed and summed for each column and row.
function lineCounts({ width, height, data }: Picture, d: number, weigh = excess) {
  const light = (x: number, y: number) => {
    const i = (y * width + x) * 4
    return data[i] + data[i + 1] + data[i + 2]
  }
  const columns = new Float64Array(width)
  const rows = new Float64Array(height)
  for (let y = d; y < height - d; y++) {
    for (let x = d; x < width - d; x++) {
      const l = light(x, y)
      columns[x] += weigh(l - Math.max(light(x - d, y), light(x + d, y)))
      rows[y] += weigh(l - Math.max(light(x, y - d), light(x, y + d)))
    }
  }
  return { columns, rows }
}

const LAND = new Set<number>([Paint.Sand, Paint.Rock, Paint.Path, Paint.Bridge, Paint.Step, Paint.Grass0, Paint.Grass1, Paint.Grass2, Paint.Grass3])
// The 6 vertical acre lines span a quarter of the picture width or more.
const MIN_SPAN = 0.25
// A cropped picture can cut acre lines: 4 vertical lines of 6 and 3 horizontal lines of 5 are enough.
const SEEN_X = 4
const SEEN_Y = 3
// Each pitch is tried 0.1 % apart.
const PITCH_STEP = 0.001
// A map is mostly land: the maps seen hold 60 % of it or more, a blank picture none.
const MIN_LAND = 0.3
// The outer cells of the grid are mostly sea: a larger share of land there shows the lines read one acre off.
const EDGE_X = 6
const EDGE_Y = 4
// Lines shifted by whole acres that score this share of the best are as likely: the crop hides the lines that differ.
const TIE = 0.97

/**
 * The map on a picture of any shape, cropped or resized: the vertical acre lines give its columns and its scale, the
 * horizontal ones its rows, the sea around the island which acre is which. Undefined when the lines frame no land.
 * The screenshot import of Happy Island Designer, which finds the island by its coast, gave the idea.
 */
export function detectFrame(picture: Picture): Frame | undefined {
  if (!detected.has(picture)) detected.set(picture, searchFrame(picture))
  return detected.get(picture)
}

// One import searches the same picture up to 3 times: as an export, as a screenshot and for its overlay.
const detected = new WeakMap<Picture, Frame | undefined>()

function searchFrame(picture: Picture): Frame | undefined {
  const { width, height } = picture
  const span = (pitch: number) => (ACRES_X - 2) * ACRE_SIZE * pitch
  let best = { score: 0, x: 0, pitch: 0 }
  let columns = new Float64Array(0)
  let d = 0
  for (let pitch = (MIN_SPAN * width) / span(1); (SEEN_X - 1) * ACRE_SIZE * pitch < width; pitch *= 1 + PITCH_STEP) {
    // The width of a line grows with the scale.
    const lineWidth = Math.max(1, Math.round((2 * pitch) / REFERENCE.pitch))
    if (lineWidth !== d) [d, columns] = [lineWidth, lineCounts(picture, lineWidth).columns]
    const at = (p: number) => columns[Math.floor(p)] ?? 0
    const step = ACRE_SIZE * pitch
    for (let o = -(ACRES_X - SEEN_X) * step; o + SEEN_X * step < width; o++) {
      // Half-acre lines count against: they reject half the pitch.
      let score = 0
      for (let a = 1; a < ACRES_X; a++) score += at(o + a * step) - at(o + (a - 0.5) * step)
      if (score > best.score) best = { score, x: o, pitch }
    }
  }
  if (!best.score) return undefined
  const { pitch } = best
  const lines = lineCounts(picture, Math.max(1, Math.round((2 * pitch) / REFERENCE.pitch)))
  const step = ACRE_SIZE * pitch
  const x = lineOrigin(lines.columns, ACRES_X, best.x - 1, best.x + 1, pitch) ?? best.x
  const y = lineOrigin(lines.rows, ACRES_Y, -(ACRES_Y - SEEN_Y) * step, height - SEEN_Y * step, pitch)
  if (y === undefined) return undefined
  const score = (counts: Float64Array, o: number, acres: number) => {
    let sum = 0
    for (let a = 1; a < acres; a++) sum += counts[Math.floor(o + a * step)] ?? 0
    return sum
  }
  const shifts = (counts: Float64Array, o: number, acres: number) =>
    [-2, -1, 0, 1, 2].filter((s) => score(counts, o + s * step, acres) >= TIE * score(counts, o, acres))
  let frame = { x, y, pitch }
  let land = landCells(picture, frame)
  for (const dx of shifts(lines.columns, x, ACRES_X)) {
    for (const dy of shifts(lines.rows, y, ACRES_Y)) {
      const shifted = { x: x + dx * step, y: y + dy * step, pitch }
      const other = landCells(picture, shifted)
      if (other.edge * land.land < land.edge * other.land) [frame, land] = [shifted, other]
    }
  }
  return land.count && land.land / land.count >= MIN_LAND ? frame : undefined
}

// The cells seen on the picture, those of land, and those of land near the edge of the grid.
function landCells(picture: Picture, frame: Frame) {
  const cells = { count: 0, land: 0, edge: 0 }
  for (let cy = 0; cy < GRID_HEIGHT; cy++) {
    const y = Math.floor(frame.y + (cy + 0.5) * frame.pitch)
    if (y < 0 || y >= picture.height) continue
    for (let cx = 0; cx < GRID_WIDTH; cx++) {
      const x = Math.floor(frame.x + (cx + 0.5) * frame.pitch)
      if (x < 0 || x >= picture.width) continue
      const i = (y * picture.width + x) * 4
      cells.count++
      if (!LAND.has(paintOf(picture.data[i], picture.data[i + 1], picture.data[i + 2]))) continue
      cells.land++
      if (cx < EDGE_X || cx >= GRID_WIDTH - EDGE_X || cy < EDGE_Y) cells.edge++
    }
  }
  return cells
}

// The origin in [lo, hi] whose acre lines hold the most line pixels, then refined to the centre of each line.
function lineOrigin(counts: Float64Array, acres: number, lo: number, hi: number, pitch: number): number | undefined {
  const step = ACRE_SIZE * pitch
  const at = (p: number) => counts[Math.floor(p)] ?? 0
  let best = lo
  let bestScore = 0
  for (let o = lo; o <= hi; o += 0.5) {
    let score = 0
    for (let a = 1; a < acres; a++) score += at(o + a * step)
    if (score > bestScore) [best, bestScore] = [o, score]
  }
  if (!bestScore) return undefined
  let sum = 0
  let weight = 0
  for (let a = 1; a < acres; a++) {
    const p = Math.floor(best + a * step)
    for (let i = p - 2; i <= p + 2; i++) {
      sum += (i + 0.5 - a * step) * at(i)
      weight += at(i)
    }
  }
  return sum / weight
}

export const Quarter = { N: 0, E: 1, S: 2, W: 3 } as const
export type Quarter = (typeof Quarter)[keyof typeof Quarter]

// Pixels within this distance of an acre line, in pixels, show the dashed line: they are left out.
const LINE_MARGIN = 1

/**
 * How many pixels of each paint fall in each quarter of each cell: `counts[((y * GRID_WIDTH + x) * 4 + quarter) * PAINTS + paint]`.
 * A pixel counts for the cell and quarter that hold its centre.
 */
export function countCells(picture: Picture, paints: Uint8Array, frame: Frame): Uint16Array {
  const counts = new Uint16Array(GRID_WIDTH * GRID_HEIGHT * 4 * PAINTS)
  const near = (v: number, origin: number, lines: number) => {
    const t = (v - origin) / (frame.pitch * ACRE_SIZE)
    const k = Math.round(t)
    return k > 0 && k < lines && Math.abs(t - k) * frame.pitch * ACRE_SIZE <= LINE_MARGIN
  }
  const px0 = Math.max(0, Math.floor(frame.x))
  const py0 = Math.max(0, Math.floor(frame.y))
  const px1 = Math.min(picture.width, Math.ceil(frame.x + GRID_WIDTH * frame.pitch))
  const py1 = Math.min(picture.height, Math.ceil(frame.y + GRID_HEIGHT * frame.pitch))
  for (let py = py0; py < py1; py++) {
    const gy = (py + 0.5 - frame.y) / frame.pitch
    const cy = Math.floor(gy)
    if (cy < 0 || cy >= GRID_HEIGHT || near(py + 0.5, frame.y, ACRES_Y)) continue
    const fy = gy - cy
    for (let px = px0; px < px1; px++) {
      const gx = (px + 0.5 - frame.x) / frame.pitch
      const cx = Math.floor(gx)
      if (cx < 0 || cx >= GRID_WIDTH || near(px + 0.5, frame.x, ACRES_X)) continue
      const fx = gx - cx
      const quarter = fy < fx ? (fx + fy < 1 ? Quarter.N : Quarter.E) : fx + fy < 1 ? Quarter.W : Quarter.S
      counts[((cy * GRID_WIDTH + cx) * 4 + quarter) * PAINTS + paints[py * picture.width + px]]++
    }
  }
  return counts
}
