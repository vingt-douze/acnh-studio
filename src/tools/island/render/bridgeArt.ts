import brickUrl from '@/tools/island/assets/bridges/brick.svg'
import ironUrl from '@/tools/island/assets/bridges/iron.svg'
import logUrl from '@/tools/island/assets/bridges/log.svg'
import redZenUrl from '@/tools/island/assets/bridges/red-zen.svg'
import stoneUrl from '@/tools/island/assets/bridges/stone.svg'
import suspensionUrl from '@/tools/island/assets/bridges/suspension.svg'
import woodUrl from '@/tools/island/assets/bridges/wood.svg'
import zenUrl from '@/tools/island/assets/bridges/zen.svg'
import { BRIDGE_LENGTHS, type Bridge, type BridgeType, bridgeExtent, fromAxis, isDiagonal } from '@/tools/island/terrain/infrastructure'
import { MAP_BRIDGE_RIM_COLOR } from './levelColors'

// One top view per bridge at its longest length, running down, 100 units per cell: the water and the same land
// at each end. The canvas cuts it in thirds: the middle third, a bit longer, near the centre, then the end thirds
// on top at the tips. Shorter bridges hide part of the middle, so every length and axis fits without stretching.
// Every third moves by whole cells, so a pattern that repeats each cell or half cell stays in line.
export const BRIDGE_ART: Record<BridgeType, string> = {
  log: logUrl,
  suspension: suspensionUrl,
  stone: stoneUrl,
  wood: woodUrl,
  brick: brickUrl,
  iron: ironUrl,
  redZen: redZenUrl,
  zen: zenUrl,
}

const UNITS_PER_CELL = 100
const LONGEST_WATER = Math.max(...BRIDGE_LENGTHS)
// Added to each side of the middle third, in cells, so no seam shows at the longest length.
const SEAM = 0.03

const images = new Map<string, HTMLImageElement>()

function image(url: string): HTMLImageElement | undefined {
  let img = images.get(url)
  if (!img) {
    img = new Image()
    img.src = url
    images.set(url, img)
  }
  return img.complete && img.naturalWidth > 0 ? img : undefined
}

export function loadBridgeArt(): Promise<void> {
  return Promise.all(
    Object.values(BRIDGE_ART).map((url) => {
      image(url)
      return images.get(url)?.decode().catch(() => {})
    }),
  ).then(() => {})
}

// Decks are cut from the rasters, so a see-through preview shows no overlap.
const cache = new Map<string, HTMLCanvasElement>()

function canvasOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] | undefined {
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width)
  canvas.height = Math.ceil(height)
  const ctx = canvas.getContext('2d')
  return ctx ? [canvas, ctx] : undefined
}

function deck(url: string, img: HTMLImageElement, length: number, scale: number): HTMLCanvasElement | undefined {
  const key = `${url} ${length.toFixed(3)} ${scale}`
  const cached = cache.get(key)
  if (cached) return cached
  if (cache.size > 64) cache.clear()
  const width = img.naturalWidth / UNITS_PER_CELL
  const height = img.naturalHeight / UNITS_PER_CELL
  const rasterKey = `${url} ${scale}`
  let raster = cache.get(rasterKey)
  if (!raster) {
    const made = canvasOf(width * scale, height * scale)
    if (!made) return undefined
    made[1].drawImage(img, 0, 0, made[0].width, made[0].height)
    raster = made[0]
    cache.set(rasterKey, raster)
  }
  const made = canvasOf(width * scale, length * scale)
  if (!made) return undefined
  const [canvas, ctx] = made
  const third = height / 3
  const px = raster.height / height
  const slice = (from: number, size: number, to: number) =>
    ctx.drawImage(raster, 0, from * px, raster.width, size * px, 0, to * scale, canvas.width, size * scale)
  // The exact centre is half a cell off at length 4: rounded either way, it still covers the gap between the ends.
  slice(third - SEAM, third + 2 * SEAM, third - SEAM + Math.round((length - height) / 2))
  slice(0, third, 0)
  slice(height - third, third, length - third)
  cache.set(key, canvas)
  return canvas
}

function inBridgeFrame(ctx: CanvasRenderingContext2D, { axis, length, u, v }: Bridge, s: number, alpha: number, draw: (water: number) => void): void {
  const { along, across } = bridgeExtent(axis, length)
  const unit = isDiagonal(axis) ? Math.SQRT1_2 : 1
  const [cx, cy] = fromAxis(axis, u + along / 2, v + across / 2)
  const [nx, ny] = fromAxis(axis, u + along / 2 + 1, v + across / 2)
  const dx = (nx - cx) / unit
  const dy = (ny - cy) / unit
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.transform(dy, -dx, dx, dy, cx * s, cy * s)
  draw((along - 2) * unit)
  ctx.restore()
}

function landOf(img: HTMLImageElement): number {
  return img.naturalHeight / UNITS_PER_CELL - LONGEST_WATER
}

export function drawBridgeArt(ctx: CanvasRenderingContext2D, bridge: Bridge, s: number, alpha: number): boolean {
  const url = BRIDGE_ART[bridge.type]
  const img = url && image(url)
  if (!url || !img) return false
  const land = landOf(img)
  const width = img.naturalWidth / UNITS_PER_CELL
  const { a, b } = ctx.getTransform()
  const scale = Math.round(s * Math.hypot(a, b))
  inBridgeFrame(ctx, bridge, s, alpha, (water) => {
    const deckLength = water + land
    const canvas = deck(url, img, deckLength, scale)
    if (canvas) ctx.drawImage(canvas, (-width * s) / 2, (-deckLength * s) / 2, width * s, deckLength * s)
  })
  return true
}

export function drawBridgeTile(canvas: HTMLCanvasElement, type: BridgeType, height: number): boolean {
  const url = BRIDGE_ART[type]
  const img = url && image(url)
  if (!url || !img) return false
  const length = BRIDGE_LENGTHS[0] + landOf(img)
  const made = deck(url, img, length, Math.round((height * devicePixelRatio) / length))
  if (!made) return false
  canvas.width = made.width
  canvas.height = made.height
  canvas.getContext('2d')?.drawImage(made, 0, 0)
  return true
}

// "Carte du jeu": every bridge is one bar with round corners and a pale rim on each long side.
const MAP_BRIDGE_WIDTH = 1.3
const MAP_BRIDGE_RIM = 0.35
const MAP_BRIDGE_LAND = 0.4
const MAP_BRIDGE_RADIUS = 0.5

// The rims do not overlap the deck, so a see-through preview stays even.
export function drawMapBridge(ctx: CanvasRenderingContext2D, bridge: Bridge, s: number, alpha: number, color: string): void {
  inBridgeFrame(ctx, bridge, s, alpha, (water) => {
    const core = (MAP_BRIDGE_WIDTH / 2) * s
    const rim = MAP_BRIDGE_RIM * s
    const length = (water + MAP_BRIDGE_LAND) * s
    ctx.beginPath()
    ctx.roundRect(-core - rim, -length / 2, 2 * (core + rim), length, MAP_BRIDGE_RADIUS * s)
    ctx.clip()
    ctx.fillStyle = MAP_BRIDGE_RIM_COLOR
    ctx.fillRect(core, -length / 2, rim, length)
    ctx.fillRect(-core - rim, -length / 2, rim, length)
    ctx.fillStyle = color
    ctx.fillRect(-core, -length / 2, 2 * core, length)
  })
}
