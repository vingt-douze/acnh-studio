import i18n from '@/i18n/i18n'
import { ACRE_SIZE, GRID_HEIGHT, GRID_WIDTH } from './grid'

export type Cell = [number, number]

// The game names an acre by its row, A to F from the north, then its column, 1 to 7 from the west.
export function acreName(x: number, y: number): string {
  return `${'ABCDEF'[Math.floor(y / ACRE_SIZE)]}${Math.floor(x / ACRE_SIZE) + 1}`
}

export function clampCell(x: number, y: number): Cell {
  return [Math.min(GRID_WIDTH - 1, Math.max(0, x)), Math.min(GRID_HEIGHT - 1, Math.max(0, y))]
}

// The text the zone tool copies: cells from 0, ends included, then the size and the acres.
export function zoneText(a: Cell, b: Cell): string {
  const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])]
  const [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])]
  const first = acreName(x0, y0)
  const last = acreName(x1, y1)
  const acres = first === last ? i18n.t('zone.acre', { name: first }) : i18n.t('zone.acres', { first, last })
  if (x0 === x1 && y0 === y1) return i18n.t('zone.cell', { x: x0, y: y0, acres })
  return i18n.t('zone.area', { x0, x1, y0, y1, width: x1 - x0 + 1, height: y1 - y0 + 1, acres })
}
