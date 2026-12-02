import { MAP_WAVE_COLOR } from './levelColors'

// In cells from the north-west corner of the grid, measured on a video of the game map.
// `y`: bottom of the marks. `x`: centre of the first mark at rest. Each row swings as a whole by `amplitude · sin(2πt / period + phase)`.
// The marks of a row also swell together, taller then flatter on a fixed base, every 2/3 s from their `pulse` phase.
type WaveRow = { y: number; x: number; marks: number; amplitude: number; period: number; phase: number; pulse: number }

export const SEA_WAVE_ROWS: readonly WaveRow[] = [
  // Under the title banner in the video: estimated from the captures.
  { y: -4.6, x: 151, marks: 4, amplitude: 1.5, period: 33, phase: 1, pulse: -1.5 },
  { y: -0.86, x: 19.2, marks: 4, amplitude: 2.44, period: 34.8, phase: 2.16, pulse: -1.49 },
  { y: 0.08, x: 132.7, marks: 4, amplitude: 2.77, period: 30.8, phase: 0.65, pulse: 2.2 },
  { y: 2.89, x: 11.6, marks: 8, amplitude: 2.06, period: 37.8, phase: 0.26, pulse: -0.06 },
  { y: 5.7, x: 104.4, marks: 8, amplitude: 5.3, period: 43, phase: -0.21, pulse: -0.53 },
  { y: 9.26, x: 36.1, marks: 4, amplitude: 3.03, period: 35.2, phase: -0.93, pulse: -1.57 },
  { y: 10.2, x: 113.4, marks: 4, amplitude: 4.55, period: 40, phase: -2.98, pulse: -1.57 },
  { y: 21.63, x: -7.4, marks: 5, amplitude: 2.85, period: 33, phase: 2.43, pulse: -1.5 },
  { y: 42.62, x: 116.6, marks: 4, amplitude: 3.79, period: 35.8, phase: -0.91, pulse: -1.49 },
  { y: 46.18, x: 107.2, marks: 4, amplitude: 4.42, period: 40, phase: -2.65, pulse: 0.98 },
  { y: 66.8, x: 121.6, marks: 4, amplitude: 5.68, period: 31.8, phase: -2.62, pulse: -1.43 },
  { y: 69.8, x: 133.2, marks: 8, amplitude: 10.3, period: 32, phase: 2.4, pulse: -1.36 },
  { y: 76.92, x: 130.3, marks: 2, amplitude: 2.69, period: 32, phase: -2.81, pulse: -1.42 },
  { y: 94.53, x: 130.3, marks: 4, amplitude: 10.63, period: 34, phase: -0.82, pulse: -1.43 },
  // Never seen whole in the video: estimated.
  { y: 103.9, x: 115.3, marks: 4, amplitude: 2, period: 34, phase: 1.5, pulse: -1.5 },
  { y: 104.65, x: 76.2, marks: 4, amplitude: 6.94, period: 35.5, phase: -0.08, pulse: 0.11 },
  { y: 105.22, x: -6.2, marks: 8, amplitude: 7.81, period: 34.2, phase: 1.01, pulse: 1.99 },
  { y: 108.22, x: 91.3, marks: 8, amplitude: 13.86, period: 32, phase: 0.79, pulse: 2 },
  { y: 108.59, x: 7.1, marks: 8, amplitude: 2.58, period: 28.8, phase: -0.29, pulse: -1.51 },
]

export const WAVE_SPACING = 4
const HALF_WIDTH = 1.2
export const WAVE_HEIGHT = 1.3
const SWELL = 0.08
export const SWELL_PERIOD = 2 / 3

export function waveRowX(row: WaveRow, seconds: number): number {
  return row.x + row.amplitude * Math.sin(2 * Math.PI * seconds / row.period + row.phase)
}

// The height of the marks of a row, in cells.
export function waveRowHeight(row: WaveRow, seconds: number): number {
  return WAVE_HEIGHT * (1 + SWELL * Math.sin(2 * Math.PI * seconds / SWELL_PERIOD + row.pulse))
}

function addMark(path: Path2D, cx: number, by: number, height: number): void {
  const shoulder = 0.25 * height / WAVE_HEIGHT
  path.moveTo(cx - HALF_WIDTH, by)
  path.quadraticCurveTo(cx - 0.35, by - shoulder, cx, by - height)
  path.quadraticCurveTo(cx + 0.35, by - shoulder, cx + HALF_WIDTH, by)
  path.closePath()
}

// Drawn under the land of the map: the caller keeps the transform of the grid, in pixels per cell `s`.
export function drawSeaWaves(ctx: CanvasRenderingContext2D, s: number, seconds: number): void {
  const path = new Path2D()
  for (const row of SEA_WAVE_ROWS) {
    const x = waveRowX(row, seconds)
    const height = waveRowHeight(row, seconds)
    for (let i = 0; i < row.marks; i++) addMark(path, x + i * WAVE_SPACING, row.y, height)
  }
  ctx.save()
  ctx.scale(s, s)
  ctx.fillStyle = MAP_WAVE_COLOR
  ctx.fill(path)
  ctx.restore()
}
