import { afterEach, expect, test, vi } from 'vitest'
import { Cover, createGrid } from '@/tools/island/terrain/grid'
import { layMouth, type Mouth, mouthCells } from '@/tools/island/terrain/mouths'
import { MARGIN_INSET } from './drawMargins'
import { drawMouths } from './mouthArt'

class Points {
  points: number[][] = []
  moveTo(x: number, y: number) { this.points.push([x, y]) }
  lineTo(x: number, y: number) { this.points.push([x, y]) }
  closePath() {}
}

afterEach(() => vi.unstubAllGlobals())

test('the channel covers the grass that runs out over an ocean bank, a pixel past its edge', () => {
  vi.stubGlobal('Path2D', Points)
  const grid = createGrid()
  const mouth: Mouth = { side: 'W', acre: 2, variant: 'W00' }
  grid.mouths.push(mouth)
  layMouth(grid, mouth)
  const [sx, sy] = mouthCells(grid, mouth).water[0]
  // Parcel C1 of a real island: the bank above the first 2 rows of the channel is ocean.
  for (const x of [sx, sx + 1]) {
    grid.island[(sy - 1) * grid.width + x] = Cover.None
    grid.beach[(sy - 1) * grid.width + x] = Cover.None
    grid.rocks[(sy - 1) * grid.width + x] = Cover.None
  }
  const fills: Points[] = []
  const ctx = {
    createLinearGradient: () => ({ addColorStop: () => {} }),
    getTransform: () => ({ a: 100 }),
    fill: (path: Points) => fills.push(path),
  } as unknown as CanvasRenderingContext2D
  drawMouths(ctx, grid, 1, 'plan', true)
  // One device pixel: 1 / (s × 100). On the grass edge itself, its antialiased pixels show as a thin line.
  const pixel = 0.01
  const [first, second] = fills[0].points
  expect(first[0]).toBeCloseTo(sx - MARGIN_INSET - pixel, 3)
  expect(first[1]).toBeCloseTo(sy - MARGIN_INSET - pixel, 3)
  expect(second[0]).toBeCloseTo(sx + 1, 3)
  expect(second[1]).toBeCloseTo(sy - MARGIN_INSET - pixel, 3)
})
