import type { Grid } from '@/tools/island/terrain/grid'
import { type GridLines, MAP_MARGIN, type RenderMode, drawGrid } from './drawGrid'
import { drawTexts } from './drawTexts'
import { OCEAN_COLOR } from './levelColors'

const CELL = 10

export function renderIsland(grid: Grid, lines: GridLines, mode: RenderMode, margins: boolean): Promise<Blob | null> {
  const m = MAP_MARGIN * CELL
  const canvas = document.createElement('canvas')
  canvas.width = grid.width * CELL + 2 * m
  canvas.height = grid.height * CELL + 2 * m
  const ctx = canvas.getContext('2d')
  if (!ctx) return Promise.resolve(null)
  ctx.fillStyle = OCEAN_COLOR
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.translate(m, m)
  drawGrid(ctx, grid, CELL, lines, mode, undefined, margins)
  drawTexts(ctx, grid.texts, CELL)
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}
