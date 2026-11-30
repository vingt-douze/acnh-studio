import { GRID_HEIGHT, GRID_WIDTH } from '@/tools/island/terrain/grid'
import { type Frame, Paint, type Picture } from './picture'

export type Blob = { x0: number; y0: number; x1: number; y1: number; count: number }

// The icons the map draws on the buildings. The pin marks the player: it hides the ground under it.
export type IconKind =
  | 'museum'
  | 'campsite'
  | 'nookShop'
  | 'residentServices'
  | 'airport'
  | 'ableSisters'
  | 'hotel'
  | 'villagerHouse'
  | 'playerHouse'
  | 'playerTent'
  | 'pin'
  // A round icon with a glyph that cannot be read. It hides the ground like the others.
  | 'unknown'

// Centre in cells (fractional), box in cells (whole, end excluded): the cells the icon hides.
export type Icon = { kind: IconKind; x: number; y: number; box: [number, number, number, number] }

// Round icons are 7.5 cells wide, and measure 7.1 to 7.5. Houses are about 4 cells wide. Measured on 1280×720.
const DISC = 7.5
const DISC_SLACK = 0.6
const HOUSE = { min: 2.5, max: 6.5 }
// The pier and the hotel stand off the grid, east or west.
const MARGIN = 14

export function blobs(paints: Uint8Array, width: number, box: [number, number, number, number], accept: (p: number) => boolean): Blob[] {
  const [bx0, by0, bx1, by1] = box
  const seen = new Uint8Array(paints.length)
  const stack: number[] = []
  const found: Blob[] = []
  for (let y = by0; y < by1; y++) {
    for (let x = bx0; x < bx1; x++) {
      const start = y * width + x
      if (seen[start] || !accept(paints[start])) continue
      const blob: Blob = { x0: x, y0: y, x1: x + 1, y1: y + 1, count: 0 }
      seen[start] = 1
      stack.push(start)
      while (stack.length) {
        const i = stack.pop()!
        const px = i % width
        const py = (i - px) / width
        blob.count++
        blob.x0 = Math.min(blob.x0, px)
        blob.y0 = Math.min(blob.y0, py)
        blob.x1 = Math.max(blob.x1, px + 1)
        blob.y1 = Math.max(blob.y1, py + 1)
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = px + dx
            const ny = py + dy
            if (nx < bx0 || ny < by0 || nx >= bx1 || ny >= by1) continue
            const j = ny * width + nx
            if (!seen[j] && accept(paints[j])) {
              seen[j] = 1
              stack.push(j)
            }
          }
        }
      }
      found.push(blob)
    }
  }
  return found
}

const PIN_OUTLINE = 0.6

const near = (pin: Blob, b: Blob, reach: number) => pin.x0 - reach < b.x1 && pin.x1 + reach > b.x0 && pin.y0 - reach < b.y1 && pin.y1 + reach > b.y0

/**
 * The discs of a dark blob, in pixels. Two icons side by side touch and make one blob (capture 45). The pin cuts a disc
 * under it: the disc then gets its full size back, away from the pin.
 */
function discsOf(blob: Blob, pins: Blob[], pitch: number): Blob[] {
  const d = DISC * pitch
  const slack = DISC_SLACK * pitch
  const w = blob.x1 - blob.x0
  const h = blob.y1 - blob.y0
  const n = Math.max(1, Math.round(w / d))
  if (h > d + slack || w > n * d + slack || Math.min(w, h) < d / 2) return []
  const discs: Blob[] = []
  for (let k = 0; k < n; k++) {
    const disc = { ...blob }
    if (n > 1) {
      disc.x0 = blob.x0 + (k * (w - d)) / (n - 1)
      disc.x1 = disc.x0 + d
    }
    if (Math.min(disc.x1 - disc.x0, h) < d - slack) {
      const pin = pins.find((p) => near(p, disc, PIN_OUTLINE * pitch))
      if (!pin) continue
      if (h < d - slack) {
        if (pin.y0 + pin.y1 < disc.y0 + disc.y1) disc.y0 = disc.y1 - d
        else disc.y1 = disc.y0 + d
      } else if (pin.x0 + pin.x1 < disc.x0 + disc.x1) disc.x0 = disc.x1 - d
      else disc.x1 = disc.x0 + d
    }
    discs.push(disc)
  }
  return discs
}

// The white glyph of a round icon, on a GLYPH × GLYPH grid over its disc: the share of white pixels of each square, 0 to
// 9, or -1 under the pin. The glyph of Resident Services has thin lines: a square is rarely all white or all dark.
const GLYPH = 10

function glyphOf(paints: Uint8Array, width: number, disc: Blob, pins: Blob[], pitch: number): number[] {
  const w = (disc.x1 - disc.x0) / GLYPH
  const h = (disc.y1 - disc.y0) / GLYPH
  const out: number[] = []
  for (let gy = 0; gy < GLYPH; gy++) {
    for (let gx = 0; gx < GLYPH; gx++) {
      const square = { x0: disc.x0 + gx * w, y0: disc.y0 + gy * h, x1: disc.x0 + (gx + 1) * w, y1: disc.y0 + (gy + 1) * h, count: 0 }
      if (pins.some((p) => near(p, square, PIN_OUTLINE * pitch))) {
        out.push(-1)
        continue
      }
      let white = 0
      let all = 0
      for (let y = Math.floor(square.y0); y < square.y1; y++) {
        for (let x = Math.floor(square.x0); x < square.x1; x++) {
          all++
          if (paints[y * width + x] === Paint.White) white++
        }
      }
      out.push(Math.round((white / all) * 9))
    }
  }
  return out
}

// The mean glyph of each icon on 22 of the test captures, one row after the other. An island
// that starts has a tent for Resident Services.
const GLYPHS = (
  [
    ['museum', '0000000000 0015445100 0016777100 0035445300 0069999600 0075665700 0058558500 0005775000 0000330000 0000000000'],
    ['campsite', '0000000000 0000000000 0004774000 0049999400 0087337800 0295006910 0264004620 0011111100 0000000000 0000000000'],
    ['nookShop', '0000000000 0000000200 0003652200 0029998300 0049999900 0069964800 0089920300 0025530000 0000000000 0000000000'],
    ['residentServices', '0000000000 0000010000 0000440000 0264124620 0341441320 0646345470 0525125250 0354334530 0000000000 0000000000'],
    ['residentServices', '0000000000 0000220000 0003774000 0049659400 0058227600 0068007600 0055005500 0022111100 0000000000 0000000000'],
    ['hotel', '0000000000 0000120000 0006767100 0037114500 0055355400 0077165010 0385733720 0120377400 0000000000 0000000000'],
    ['ableSisters', '0000000000 0000000000 0024004200 0599669950 0399669930 0029669300 0039999400 0016786200 0000000000 0000000000'],
    ['airport', '0000000000 0000550000 0000770000 0000660000 0003883000 0167777610 0100450010 0000450000 0002443000 0000000000'],
  ] as [IconKind, string][]
).map(([kind, rows]): [IconKind, number[]] => [kind, [...rows.replaceAll(' ', '')].map(Number)])

// A glyph matches a model by the white they share, on the squares the pin leaves visible. A whole icon scores 0.74 to 1
// with its model and at most 0.75 with another one (tent and campsite). Under the pin, half of the white must show.
const GLYPH_MATCH = 0.6

function matchGlyph(glyph: number[]): IconKind | undefined {
  let best: IconKind | undefined
  let bestScore = GLYPH_MATCH
  for (const [kind, model] of GLYPHS) {
    let both = 0
    let either = 0
    let shown = 0
    let all = 0
    model.forEach((m, k) => {
      all += m
      if (glyph[k] < 0) return
      shown += m
      both += Math.min(glyph[k], m)
      either += Math.max(glyph[k], m)
    })
    const score = both / either
    if (shown * 2 >= all && score > bestScore) {
      best = kind
      bestScore = score
    }
  }
  return best
}

function toIcon(kind: IconKind, blob: Blob, frame: Frame): Icon {
  const cell = (v: number, origin: number) => (v - origin) / frame.pitch
  return {
    kind,
    x: cell((blob.x0 + blob.x1) / 2, frame.x),
    y: cell((blob.y0 + blob.y1) / 2, frame.y),
    box: [
      Math.floor(cell(blob.x0, frame.x)),
      Math.floor(cell(blob.y0, frame.y)),
      Math.ceil(cell(blob.x1, frame.x)),
      Math.ceil(cell(blob.y1, frame.y)),
    ],
  }
}

// Nearly every island that is finished has one of each.
const ALWAYS: IconKind[] = ['museum', 'campsite', 'nookShop', 'residentServices', 'ableSisters', 'airport']

export function findIcons(picture: Picture, paints: Uint8Array, frame: Frame): Icon[] {
  const { width, height } = picture
  const px = (cells: number, origin: number, limit: number) => Math.min(limit, Math.max(0, Math.round(origin + cells * frame.pitch)))
  const box: [number, number, number, number] = [
    px(-MARGIN, frame.x, width),
    px(-2, frame.y, height),
    px(GRID_WIDTH + MARGIN, frame.x, width),
    px(GRID_HEIGHT + 2, frame.y, height),
  ]
  const size = (b: Blob) => [(b.x1 - b.x0) / frame.pitch, (b.y1 - b.y0) / frame.pitch]
  const icons: Icon[] = []
  const pins: Blob[] = []
  const housePaint = (p: number) => p === Paint.Yellow || p === Paint.Pink || p === Paint.Orange
  for (const blob of blobs(paints, width, box, housePaint)) {
    const [w, h] = size(blob)
    if (w < HOUSE.min || w > HOUSE.max || h < HOUSE.min || h > HOUSE.max) continue
    let pink = 0
    let yellow = 0
    let orange = 0
    for (let y = blob.y0; y < blob.y1; y++) {
      for (let x = blob.x0; x < blob.x1; x++) {
        const p = paints[y * width + x]
        if (p === Paint.Pink) pink++
        else if (p === Paint.Yellow) yellow++
        else if (p === Paint.Orange) orange++
      }
    }
    const fill = (pink + yellow + orange) / ((blob.x1 - blob.x0) * (blob.y1 - blob.y0))
    let kind: IconKind
    if (orange > pink + yellow) kind = h > w * 1.2 ? 'pin' : w >= 4.8 ? 'playerHouse' : 'villagerHouse'
    else if (pink > yellow) kind = fill < 0.6 ? 'playerTent' : 'playerHouse'
    else kind = 'villagerHouse'
    if (kind === 'pin') pins.push(blob)
    // Under the tip of the pin, its white outline fills a cell and reads as sand: that cell is hidden too. On the
    // sides, the outline covers a sliver of a cell, and a wider box would hide the ground beside the pin.
    icons.push(toIcon(kind, kind === 'pin' ? { ...blob, y1: blob.y1 + PIN_OUTLINE * frame.pitch } : blob, frame))
  }
  const discs: Icon[] = []
  const unread: Icon[] = []
  for (const blob of blobs(paints, width, box, (p) => p === Paint.Dark)) {
    for (const disc of discsOf(blob, pins, frame.pitch)) {
      const kind = matchGlyph(glyphOf(paints, width, disc, pins, frame.pitch))
      const icon = toIcon(kind ?? 'unknown', disc, frame)
      discs.push(icon)
      if (!kind && pins.some((p) => near(p, disc, PIN_OUTLINE * frame.pitch))) unread.push(icon)
    }
  }
  // The only icon the pin makes unreadable is the only one the island lacks. Another unknown icon stays unknown: the
  // boat of Redd at the secret beach.
  const missing = ALWAYS.filter((kind) => !discs.some((icon) => icon.kind === kind))
  if (unread.length === 1 && missing.length === 1) unread[0].kind = missing[0]
  return [...discs, ...icons]
}
