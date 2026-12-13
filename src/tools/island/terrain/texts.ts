// Letter height in cells.
export const TEXT_SIZES = { small: 1, medium: 1.6, large: 2.6 } as const
export type TextSize = keyof typeof TEXT_SIZES
export const TEXT_SIZE_ORDER: readonly TextSize[] = ['small', 'medium', 'large']

export const TEXT_MAX_LENGTH = 40

export type TextStyle = { size: TextSize }

// Free position, in cells: the middle of the text.
export type IslandText = TextStyle & { x: number; y: number; text: string }

export function isTextSize(value: unknown): value is TextSize {
  return typeof value === 'string' && Object.hasOwn(TEXT_SIZES, value)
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
