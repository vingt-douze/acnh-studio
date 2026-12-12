import type { ParseKeysWithoutVariables } from 'i18next'

// Letter height in cells.
export const TEXT_SIZES = { small: 1, medium: 1.6, large: 2.6 } as const
export type TextSize = keyof typeof TEXT_SIZES
export const TEXT_SIZE_ORDER: readonly TextSize[] = ['small', 'medium', 'large']

// The label behind the letters. The letters are cream, like the name tags of the app.
export const TEXT_COLORS = {
  gold: { fill: '#bfa43f', nameKey: 'textPicker.colors.gold' },
  brown: { fill: '#7b6b54', nameKey: 'textPicker.colors.brown' },
  green: { fill: '#5e9b45', nameKey: 'textPicker.colors.green' },
  teal: { fill: '#00968e', nameKey: 'textPicker.colors.teal' },
  blue: { fill: '#4a86c5', nameKey: 'textPicker.colors.blue' },
  red: { fill: '#d0604a', nameKey: 'textPicker.colors.red' },
} as const satisfies Record<string, { fill: string; nameKey: ParseKeysWithoutVariables }>
export type TextColor = keyof typeof TEXT_COLORS

export const TEXT_MAX_LENGTH = 40

export type TextStyle = { size: TextSize; color: TextColor }

// Free position, in cells: the middle of the label.
export type IslandText = TextStyle & { x: number; y: number; text: string }

export function isTextSize(value: unknown): value is TextSize {
  return typeof value === 'string' && Object.hasOwn(TEXT_SIZES, value)
}

export function isTextColor(value: unknown): value is TextColor {
  return typeof value === 'string' && Object.hasOwn(TEXT_COLORS, value)
}

export function stepTextSize(size: TextSize, step: number): TextSize {
  const index = TEXT_SIZE_ORDER.indexOf(size) + step
  return TEXT_SIZE_ORDER[Math.min(TEXT_SIZE_ORDER.length - 1, Math.max(0, index))]
}

export function cleanText(text: string): string {
  return text.trim().slice(0, TEXT_MAX_LENGTH)
}

// An eighth of a cell keeps the saves short: a step that small does not show.
export function textPosition(width: number, height: number, x: number, y: number): [number, number] {
  const snap = (v: number, max: number) => Math.min(max, Math.max(0, Math.round(v * 8) / 8))
  return [snap(x, width), snap(y, height)]
}
