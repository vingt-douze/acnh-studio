import { MAP_WAVE_COLOR } from './levelColors'

// In cells from the north-west corner of the grid, measured on a video of the game map.
// `y`: bottom of the marks. `x`: centre of the first mark at rest. Each row swings as a whole by `amplitude · sin(2πt / period + phase)`.
type WaveRow = { y: number; x: number; marks: number; amplitude: number; period: number; phase: number }

export const SEA_WAVE_ROWS: readonly WaveRow[] = [
  // Under the title banner in the video: estimated from the captures.
  { y: -4.6, x: 151, marks: 4, amplitude: 1.5, period: 33, phase: 1 },
  { y: -0.86, x: 19.2, marks: 4, amplitude: 2.44, period: 34.8, phase: 2.16 },
  { y: 0.08, x: 132.7, marks: 4, amplitude: 2.77, period: 30.8, phase: 0.65 },
  { y: 2.89, x: 11.6, marks: 8, amplitude: 2.06, period: 37.8, phase: 0.26 },
  { y: 5.7, x: 104.4, marks: 8, amplitude: 5.3, period: 43, phase: -0.21 },
  { y: 9.26, x: 36.1, marks: 4, amplitude: 3.03, period: 35.2, phase: -0.93 },
  { y: 10.2, x: 113.4, marks: 4, amplitude: 4.55, period: 40, phase: -2.98 },
  { y: 21.63, x: -7.4, marks: 5, amplitude: 2.85, period: 33, phase: 2.43 },
  { y: 42.62, x: 116.6, marks: 4, amplitude: 3.79, period: 35.8, phase: -0.91 },
  { y: 46.18, x: 107.2, marks: 4, amplitude: 4.42, period: 40, phase: -2.65 },
  { y: 66.8, x: 121.6, marks: 4, amplitude: 5.68, period: 31.8, phase: -2.62 },
  { y: 69.8, x: 133.2, marks: 8, amplitude: 10.3, period: 32, phase: 2.4 },
  { y: 76.92, x: 130.3, marks: 2, amplitude: 2.69, period: 32, phase: -2.81 },
  { y: 94.53, x: 130.3, marks: 4, amplitude: 10.63, period: 34, phase: -0.82 },
  // Never seen whole in the video: estimated.
  { y: 103.9, x: 115.3, marks: 4, amplitude: 2, period: 34, phase: 1.5 },
  { y: 104.65, x: 76.2, marks: 4, amplitude: 6.94, period: 35.5, phase: -0.08 },
  { y: 105.22, x: -6.2, marks: 8, amplitude: 7.81, period: 34.2, phase: 1.01 },
  { y: 108.22, x: 91.3, marks: 8, amplitude: 13.86, period: 32, phase: 0.79 },
  { y: 108.59, x: 7.1, marks: 8, amplitude: 2.58, period: 28.8, phase: -0.29 },
]

export const WAVE_SPACING = 4
const HALF_WIDTH = 1.2
const HEIGHT = 1.3

export function waveRowX(row: WaveRow, seconds: number): number {
  return row.x + row.amplitude * Math.sin(2 * Math.PI * seconds / row.period + row.phase)
}

function addMark(path: Path2D, cx: number, by: number): void {
  path.moveTo(cx - HALF_WIDTH, by)
  path.quadraticCurveTo(cx - 0.35, by - 0.25, cx, by - HEIGHT)
  path.quadraticCurveTo(cx + 0.35, by - 0.25, cx + HALF_WIDTH, by)
  path.closePath()
}

// Drawn under the land of the map: the caller keeps the transform of the grid, in pixels per cell `s`.
export function drawSeaWaves(ctx: CanvasRenderingContext2D, s: number, seconds: number): void {
  const path = new Path2D()
  for (const row of SEA_WAVE_ROWS) {
    const x = waveRowX(row, seconds)
    for (let i = 0; i < row.marks; i++) addMark(path, x + i * WAVE_SPACING, row.y)
  }
  ctx.save()
  ctx.scale(s, s)
  ctx.fillStyle = MAP_WAVE_COLOR
  ctx.fill(path)
  ctx.restore()
}
