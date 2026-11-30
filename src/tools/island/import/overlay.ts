import { MAP_MARGIN } from '@/tools/island/render/drawGrid'
import { OVERLAY_SIDE_MARGIN, OVERLAY_TOP_MARGIN } from '@/tools/island/render/drawOverlay'
import { GRID_HEIGHT, GRID_WIDTH } from '@/tools/island/terrain/grid'
import { happyMatch } from './happyIsland'
import { blobs, findIcons } from './icons'
import { type Frame, Paint, type Picture, findFrame, paintPicture } from './picture'

// Keep the whole name banner above the map, in pixels of the screenshot and in cells.
export function overlaySource(frame: Frame) {
  return {
    x: frame.x - OVERLAY_SIDE_MARGIN * frame.pitch,
    y: frame.y - OVERLAY_TOP_MARGIN * frame.pitch,
    width: (GRID_WIDTH + 2 * OVERLAY_SIDE_MARGIN) * frame.pitch,
    height: (GRID_HEIGHT + OVERLAY_TOP_MARGIN + MAP_MARGIN) * frame.pitch,
    cellsX: GRID_WIDTH + 2 * OVERLAY_SIDE_MARGIN,
    cellsY: GRID_HEIGHT + OVERLAY_TOP_MARGIN + MAP_MARGIN,
  }
}

// A PNG of the map, at a whole number of pixels per cell so it lines up with the grid: a screenshot of the game or a
// picture of Happy Island Designer. Undefined for another shape.
export async function cropOverlay(picture: Picture): Promise<Blob | undefined> {
  const frame = findFrame(picture) ?? happyMatch(picture)?.frame
  if (!frame) return undefined
  const source = new OffscreenCanvas(picture.width, picture.height)
  source.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(picture.data), picture.width, picture.height), 0, 0)
  const { x, y, width, height, cellsX, cellsY } = overlaySource(frame)
  const k = Math.ceil(frame.pitch)
  const target = new OffscreenCanvas(cellsX * k, cellsY * k)
  const ctx = target.getContext('2d')!
  ctx.beginPath()
  ctx.rect(OVERLAY_SIDE_MARGIN * k, 0, GRID_WIDTH * k, (GRID_HEIGHT + OVERLAY_TOP_MARGIN) * k)
  const paints = paintPicture(picture)
  const right = frame.x + GRID_WIDTH * frame.pitch
  const box: [number, number, number, number] = [
    Math.max(0, Math.floor(x)), Math.max(0, Math.floor(frame.y)),
    Math.min(picture.width, Math.ceil(x + width)), Math.min(picture.height, Math.ceil(frame.y + GRID_HEIGHT * frame.pitch)),
  ]
  // Only a pier's wooden bar crosses the map's sea edge. Keep its platform too, without opening the whole side.
  for (const b of blobs(paints, picture.width, box, (p) => p === Paint.Path)) {
    if (!((b.x0 < frame.x && b.x1 > frame.x) || (b.x0 < right && b.x1 > right))) continue
    if (b.x1 - b.x0 < 2 * frame.pitch || b.y1 - b.y0 < 0.5 * frame.pitch) continue
    ctx.rect(((b.x0 - x) / frame.pitch - 0.25) * k, ((b.y0 - y) / frame.pitch - 0.25) * k,
      ((b.x1 - b.x0) / frame.pitch + 0.5) * k, ((b.y1 - b.y0) / frame.pitch + 0.5) * k)
  }
  for (const icon of findIcons(picture, paints, frame)) {
    if (icon.kind !== 'hotel') continue
    const cx = (OVERLAY_SIDE_MARGIN + icon.x) * k
    const cy = (OVERLAY_TOP_MARGIN + icon.y) * k
    ctx.moveTo(cx + 4 * k, cy)
    ctx.arc(cx, cy, 4 * k, 0, 2 * Math.PI)
  }
  ctx.clip()
  ctx.drawImage(source, x, y, width, height, 0, 0, target.width, target.height)
  return target.convertToBlob({ type: 'image/png' })
}
