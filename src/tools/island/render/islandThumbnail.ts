import type { Grid } from '@/tools/island/terrain/grid'
import { drawGrid } from './drawGrid'
import { OCEAN_COLOR } from './levelColors'

export function drawThumbnail(canvas: HTMLCanvasElement, grid: Grid, width: number): void {
  const pixels = Math.round(width * window.devicePixelRatio)
  const cell = pixels / grid.width
  canvas.width = pixels
  canvas.height = Math.round(grid.height * cell)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = OCEAN_COLOR
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  drawGrid(ctx, grid, cell, { cells: false, acres: false }, 'map', undefined)
}
