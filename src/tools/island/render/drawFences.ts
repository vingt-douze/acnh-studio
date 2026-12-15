import { FENCE_MATERIALS, type Fence, type Side, fenceArms } from '@/tools/island/terrain/fences'
import type { Grid } from '@/tools/island/terrain/grid'

export const FENCE_OUTLINE_COLOR = '#3a2a1d'
// In cells.
export const FENCE_OUTLINE_WIDTH = 0.31
export const FENCE_LINE_WIDTH = 0.17
// An arm with no fence to join stops short of the cell edge.
export const FENCE_FREE_END = 0.36
const SIDES: Record<Side, [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] }

// Every outline first: a joint then shows no dark seam between two cells.
export function drawFences(ctx: CanvasRenderingContext2D, grid: Grid, s: number, fences = grid.fences): void {
  const paths = fences.map((f) => [f, fencePath(grid, f, s)] as const)
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = FENCE_OUTLINE_COLOR
  ctx.lineWidth = FENCE_OUTLINE_WIDTH * s
  for (const [, path] of paths) ctx.stroke(path)
  ctx.lineWidth = FENCE_LINE_WIDTH * s
  for (const [f, path] of paths) {
    ctx.strokeStyle = FENCE_MATERIALS[f.material].color
    ctx.stroke(path)
  }
  ctx.restore()
}

function fencePath(grid: Grid, fence: Fence, s: number): Path2D {
  const path = new Path2D()
  const [cx, cy] = [(fence.x + 0.5) * s, (fence.y + 0.5) * s]
  for (const [side, joined] of fenceArms(grid, fence)) {
    const [dx, dy] = SIDES[side]
    const reach = (joined ? 0.5 : FENCE_FREE_END) * s
    path.moveTo(cx, cy)
    path.lineTo(cx + dx * reach, cy + dy * reach)
  }
  return path
}
