import { Cover, type Grid } from '@/tools/island/terrain/grid'
import { MOUTH_WIDTH, type Mouth, mouthCells } from '@/tools/island/terrain/mouths'
import { MARGIN_INSET } from './drawMargins'
import type { RenderMode } from './drawGrid'
import { MAP_WATER_COLOR, OCEAN_COLOR, WATER_COLORS } from './levelColors'

// The channel and the ocean have different colours: a gradient joins them.
export function drawMouths(ctx: CanvasRenderingContext2D, grid: Grid, s: number, mode: RenderMode, margins: boolean): void {
  for (const mouth of grid.mouths) drawMouth(ctx, grid, mouth, s, mode, margins)
}

function bankInset(grid: Grid, i: number): number {
  // The island runs out by the margin over every bank that is not island, the ocean too: cover it along the channel.
  return grid.island[i] === Cover.None ? -MARGIN_INSET : MARGIN_INSET
}

function drawMouth(ctx: CanvasRenderingContext2D, grid: Grid, mouth: Mouth, s: number, mode: RenderMode, margins: boolean): void {
  const { water } = mouthCells(grid, mouth)
  const horizontal = mouth.side !== 'S'
  const [sx, sy] = water[0]
  const direction = mouth.side === 'W' ? 1 : -1
  const seaEdge = (horizontal ? sx : sy) + (direction < 0 ? 1 : 0)
  const bank = horizontal ? sy : sx
  const rows = water.length / MOUTH_WIDTH
  // End inside the last row, where the river contour takes over, including a closed end.
  const reach = rows - 0.5
  const point = (depth: number, across: number): [number, number] => {
    const along = (seaEdge + direction * depth) * s
    return horizontal ? [along, across * s] : [across * s, along]
  }
  const bankCells = (after: boolean) => {
    const across = bank + (after ? MOUTH_WIDTH : -1)
    return Array.from({ length: rows }, (_, row) => {
      const along = (horizontal ? sx : sy) + direction * row
      return horizontal ? across * grid.width + along : along * grid.width + across
    })
  }
  const before = bankCells(false)
  const after = bankCells(true)
  // Rocks can change the bank outline, but the gradient starts at the underlying shore.
  const firstBank = (cells: number[]) => {
    const row = cells.findIndex((i) => grid.island[i] !== Cover.None || grid.beach[i] !== Cover.None)
    return row < 0 ? rows : row
  }
  const blendStart = Math.min(reach - 1, Math.max(firstBank(before), firstBank(after)))
  const gradient = ctx.createLinearGradient(...point(blendStart, bank), ...point(reach, bank))
  gradient.addColorStop(0, OCEAN_COLOR)
  gradient.addColorStop(1, mode === 'map' ? MAP_WATER_COLOR : WATER_COLORS[0])
  ctx.fillStyle = gradient

  // Go a pixel past the island contour under the channel where it opens into the sea: on the same line, its antialiased
  // edge shows as a thin line.
  const seaOverlap = 1 / (s * ctx.getTransform().a)
  const banks = (cells: number[], after: boolean) => {
    const insets = cells.map((i) => bankInset(grid, i))
    const bankEdge = bank + (after ? MOUTH_WIDTH : 0)
    const sign = after ? -1 : 1
    const points = insets.map((inset, row) => {
      // Keep the shore covered up to the edge of its cell, then taper into the inland bank.
      const shoreInset = Math.min(inset, insets[Math.max(0, row - 1)])
      const offset = (margins ? shoreInset : 0) - (shoreInset < 0 ? seaOverlap : 0)
      return point(row === 0 ? -MARGIN_INSET - seaOverlap : row, bankEdge + sign * offset)
    })
    points.push(point(reach, bankEdge + sign * (margins ? MARGIN_INSET : 0)))
    return points
  }

  const path = new Path2D()
  const [start, ...rest] = [...banks(before, false), ...banks(after, true).reverse()]
  path.moveTo(...start)
  for (const p of rest) path.lineTo(...p)
  path.closePath()
  ctx.fill(path)
}
