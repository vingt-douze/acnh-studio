import { GRID_WIDTH } from '@/tools/island/terrain/grid'

export const OVERLAY_TOP_MARGIN = 16
export const OVERLAY_SIDE_MARGIN = 14

export function overlayOrigin(image: { width: number; height: number }): { pixels: number; x: number; y: number } {
  return { pixels: image.width / (GRID_WIDTH + 2 * OVERLAY_SIDE_MARGIN), x: OVERLAY_SIDE_MARGIN, y: OVERLAY_TOP_MARGIN }
}

export function drawOverlay(ctx: CanvasRenderingContext2D, image: ImageBitmap, s: number): void {
  const { pixels, x, y } = overlayOrigin(image)
  ctx.drawImage(image, -x * s, -y * s, (image.width / pixels) * s, (image.height / pixels) * s)
}
