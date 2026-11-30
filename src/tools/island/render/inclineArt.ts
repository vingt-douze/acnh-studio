import bluePlankUrl from '@/tools/island/assets/inclines/blue-plank.svg'
import blueSteelUrl from '@/tools/island/assets/inclines/blue-steel.svg'
import brickUrl from '@/tools/island/assets/inclines/brick.svg'
import logUrl from '@/tools/island/assets/inclines/log.svg'
import naturalUrl from '@/tools/island/assets/inclines/natural.svg'
import redSteelUrl from '@/tools/island/assets/inclines/red-steel.svg'
import stoneUrl from '@/tools/island/assets/inclines/stone.svg'
import whitePlankUrl from '@/tools/island/assets/inclines/white-plank.svg'
import { type Incline, type InclineSide, type InclineType, inclineSize } from '@/tools/island/terrain/infrastructure'
import { MARGIN_INSET } from './drawMargins'
import { LEVEL_COLORS, MAP_INCLINE_COLOR, MAP_INCLINE_STEP_COLOR } from './levelColors'

// One top view per incline climbing north, 100 units per cell: the top row on the cliff, the 3 rows of the slope below.
export const INCLINE_ART: Record<InclineType, string> = {
  natural: naturalUrl,
  bluePlank: bluePlankUrl,
  whitePlank: whitePlankUrl,
  log: logUrl,
  stone: stoneUrl,
  brick: brickUrl,
  blueSteel: blueSteelUrl,
  redSteel: redSteelUrl,
}

const TURNS: Record<InclineSide, number> = { n: 0, e: 1, s: 2, w: 3 }

const images = new Map<InclineType, HTMLImageElement>()

function inclineImage(type: InclineType): HTMLImageElement | undefined {
  const url = INCLINE_ART[type]
  if (!url) return undefined
  let image = images.get(type)
  if (!image) {
    image = new Image()
    image.src = url
    images.set(type, image)
  }
  return image.complete && image.naturalWidth > 0 ? image : undefined
}

export function loadInclineArt(): Promise<void> {
  const types = Object.keys(INCLINE_ART) as InclineType[]
  return Promise.all(
    types.map((type) => {
      inclineImage(type)
      return images.get(type)?.decode().catch(() => {})
    }),
  ).then(() => {})
}

// The gradient keeps its upper colour past its endpoint, across the cliff margin or the palette tile's top row.
function drawSlope(ctx: CanvasRenderingContext2D, type: InclineType, level: number, s: number, top: number): void {
  if (type !== 'natural') return
  const upper = LEVEL_COLORS[Math.min(level + 1, LEVEL_COLORS.length - 1)]
  const gradient = ctx.createLinearGradient(0, 2 * s, 0, -s)
  gradient.addColorStop(0, LEVEL_COLORS[level])
  gradient.addColorStop(1, upper)
  ctx.fillStyle = gradient
  ctx.fillRect(-s, -s - top, 2 * s, 3 * s + top)
}

// Draws in the frame of the incline climbing north: the footprint spans x from -s to s, y from -2s (top) to 2s (foot).
function inInclineFrame(ctx: CanvasRenderingContext2D, { side, x, y }: Incline, s: number, alpha: number, draw: () => void): void {
  const { width, height } = inclineSize(side)
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate((x + width / 2) * s, (y + height / 2) * s)
  ctx.rotate((TURNS[side] * Math.PI) / 2)
  draw()
  ctx.restore()
}

/** `level` is the level of the foot. */
export function drawInclineArt(ctx: CanvasRenderingContext2D, incline: Incline, level: number, s: number, alpha: number): boolean {
  const image = inclineImage(incline.type)
  if (!image) return false
  // Overlap the cliff's antialiased edge by one device pixel.
  const cliffOverlap = Math.min(s, MARGIN_INSET * s + 1 / ctx.getTransform().a)
  inInclineFrame(ctx, incline, s, alpha, () => {
    drawSlope(ctx, incline.type, level, s, cliffOverlap)
    ctx.drawImage(image, -s, -2 * s, 2 * s, 4 * s)
  })
  return true
}

// "Carte du jeu": one sand rectangle, 5 step lines and a landing of about 1 cell at the top, as on the game map.
const MAP_STEP_LINES = [0.5, 1.1, 1.7, 2.3, 2.9]
const MAP_STEP_LINE_WIDTH = 0.16
// Only the 2 corners of the foot are round: the top meets the cliff.
const MAP_FOOT_RADIUS = 0.5

export function drawMapIncline(ctx: CanvasRenderingContext2D, incline: Incline, s: number, alpha: number): void {
  inInclineFrame(ctx, incline, s, alpha, () => {
    ctx.beginPath()
    ctx.roundRect(-s, -2 * s, 2 * s, 4 * s, [0, 0, MAP_FOOT_RADIUS * s, MAP_FOOT_RADIUS * s])
    ctx.clip()
    ctx.fillStyle = MAP_INCLINE_COLOR
    ctx.fillRect(-s, -2 * s, 2 * s, 4 * s)
    ctx.fillStyle = MAP_INCLINE_STEP_COLOR
    for (const d of MAP_STEP_LINES) ctx.fillRect(-s, (2 - d - MAP_STEP_LINE_WIDTH / 2) * s, 2 * s, MAP_STEP_LINE_WIDTH * s)
  })
}

export function drawInclineTile(canvas: HTMLCanvasElement, type: InclineType, height: number): boolean {
  const image = inclineImage(type)
  if (!image) return false
  const px = Math.round(height * devicePixelRatio)
  canvas.width = px / 2
  canvas.height = px
  const ctx = canvas.getContext('2d')
  if (!ctx) return true
  const s = px / 4
  ctx.translate(s, 2 * s)
  drawSlope(ctx, type, 0, s, s)
  ctx.drawImage(image, -s, -2 * s, 2 * s, 4 * s)
  return true
}
