import { afterEach, expect, test, vi } from 'vitest'
import { Cover, createGrid } from '@/tools/island/terrain/grid'
import { drawMargins } from './drawMargins'
import { LEVEL_COLORS, SHORE_COLORS } from './levelColors'

class CellPath {
  rect = vi.fn()
  moveTo = vi.fn()
  lineTo = vi.fn()
  closePath = vi.fn()
  addPath = vi.fn()
}

function context() {
  vi.stubGlobal('Path2D', CellPath)
  const widths: string[] = []
  const fills: string[] = []
  let lineWidth = 1
  let fillStyle = ''
  let clipped = false
  const ctx = new Proxy({}, {
    get: (_target, key) => {
      if (key === 'stroke') return () => widths.push(`${fillStyle} ${lineWidth}`)
      if (key === 'fill') return () => fills.push(fillStyle + (clipped ? ' clip' : ''))
      if (key === 'clip') return () => { clipped = true }
      if (key === 'restore') return () => { clipped = false }
      if (key === 'getTransform') return () => ({ a: 10 })
      return key === 'lineWidth' ? lineWidth : vi.fn()
    },
    set: (_target, key, value) => {
      if (key === 'lineWidth') lineWidth = value
      if (key === 'fillStyle') fillStyle = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D
  return { ctx, widths, fills }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

test('the wet sand goes a pixel past the beach along the foam and the slope', () => {
  const grid = createGrid(16, 16)
  for (let i = 0; i < 16 * 4; i++) grid.island[i] = Cover.None
  for (let i = 16; i < 16 * 4; i++) grid.beach[i] = Cover.Full
  const { ctx, widths } = context()
  drawMargins(ctx, grid, 10, false, false)
  expect(widths).toContain(`${SHORE_COLORS.wetSand} ${2 / 10}`)
  expect(widths).toContain(`${SHORE_COLORS.slope} ${2 / 10}`)
})

test('an island with no beach has no ocean line', () => {
  const { ctx, widths } = context()
  drawMargins(ctx, createGrid(16, 16), 10, false, false)
  expect(widths).toEqual([])
})

test('the grass fills the margin of the rock on the island side', () => {
  const grid = createGrid(16, 16)
  for (let i = 0; i < 16; i++) [grid.island[i], grid.rocks[i]] = [Cover.None, Cover.Full]
  const { ctx, fills } = context()
  drawMargins(ctx, grid, 10, false, false)
  expect(fills).toEqual([SHORE_COLORS.rocks, LEVEL_COLORS[0]])
})

test('the tall rock is drawn inside the outline it shares with the rock slope', () => {
  const grid = createGrid(16, 16)
  for (let i = 0; i < 32; i++) [grid.island[i], grid.rocks[i]] = [Cover.None, Cover.Full]
  grid.tallRocks[0] = Cover.Full
  grid.rockSlopes[1] = Cover.Full
  const { ctx, fills } = context()
  drawMargins(ctx, grid, 10, false, false)
  expect(fills).toEqual([SHORE_COLORS.rocks, SHORE_COLORS.rockSlope, `${SHORE_COLORS.tallRocks} clip`, LEVEL_COLORS[0]])
})
