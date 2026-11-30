import { afterEach, expect, test, vi } from 'vitest'
import { MAP_WAVE_COLOR } from './levelColors'
import { drawSeaWaves, SEA_WAVE_ROWS, WAVE_SPACING, waveRowX } from './seaWaves'

class MarkPath {
  moveTo = vi.fn()
  quadraticCurveTo = vi.fn()
  closePath = vi.fn()
}

afterEach(() => vi.unstubAllGlobals())

test('a row is at rest where its sine is zero and swings by its amplitude', () => {
  for (const row of SEA_WAVE_ROWS) {
    const rest = -row.phase * row.period / (2 * Math.PI)
    expect(waveRowX(row, rest)).toBeCloseTo(row.x)
    expect(waveRowX(row, rest + row.period / 4)).toBeCloseTo(row.x + row.amplitude)
    expect(waveRowX(row, rest + row.period)).toBeCloseTo(row.x)
  }
})

test('each row draws its marks on its base line, 4 cells apart, in one fill', () => {
  vi.stubGlobal('Path2D', MarkPath)
  const fill = vi.fn()
  const ctx = { save: vi.fn(), restore: vi.fn(), scale: vi.fn(), fill, fillStyle: '' } as unknown as CanvasRenderingContext2D
  drawSeaWaves(ctx, 10, 12)
  expect(ctx.scale).toHaveBeenCalledWith(10, 10)
  expect(fill).toHaveBeenCalledOnce()
  expect(ctx.fillStyle).toBe(MAP_WAVE_COLOR)
  const starts = (fill.mock.calls[0][0] as MarkPath).moveTo.mock.calls
  expect(starts).toHaveLength(SEA_WAVE_ROWS.reduce((sum, row) => sum + row.marks, 0))
  let i = 0
  for (const row of SEA_WAVE_ROWS) {
    const left = waveRowX(row, 12) - 1.2
    for (let mark = 0; mark < row.marks; mark++, i++) {
      expect(starts[i][0]).toBeCloseTo(left + mark * WAVE_SPACING)
      expect(starts[i][1]).toBe(row.y)
    }
  }
})
