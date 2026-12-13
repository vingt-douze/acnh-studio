import { type IslandText, TEXT_SIZES } from '@/tools/island/terrain/texts'

// Light letters with a dark outline, like the labels of a game map: they read on grass and on water.
const FILL = '#fffae4'
const OUTLINE_COLOR = '#4e3b2a'
// In letter heights. The stroke is centred on the letter edge, so half of it shows.
const OUTLINE = 0.24
const LINE_HEIGHT = 1.2
const MEASURE_SIZE = 100

let measurer: CanvasRenderingContext2D | null | undefined

function font(size: number): string {
  return `800 ${size}px "Nunito Variable", sans-serif`
}

// In letter heights.
function lettersWidth(text: string): number {
  measurer ??= document.createElement('canvas').getContext('2d')
  if (!measurer) return 0.6 * text.length
  measurer.font = font(MEASURE_SIZE)
  return measurer.measureText(text).width / MEASURE_SIZE
}

export type TextBox = { x: number; y: number; width: number; height: number }

// In cells, outline included.
export function textBox(t: IslandText): TextBox {
  const h = TEXT_SIZES[t.size]
  const width = (lettersWidth(t.text) + OUTLINE) * h
  const height = (LINE_HEIGHT + OUTLINE) * h
  return { x: t.x - width / 2, y: t.y - height / 2, width, height }
}

// The last text is drawn on top, so it is found first.
export function textAt(texts: IslandText[], x: number, y: number): number {
  for (let i = texts.length - 1; i >= 0; i--) {
    const b = textBox(texts[i])
    if (x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height) return i
  }
  return -1
}

export function drawTexts(ctx: CanvasRenderingContext2D, texts: IslandText[], s: number): void {
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = OUTLINE_COLOR
  ctx.fillStyle = FILL
  for (const t of texts) {
    const h = TEXT_SIZES[t.size] * s
    // Nunito sits a little high on the middle line.
    const [x, y] = [t.x * s, t.y * s + 0.06 * h]
    ctx.font = font(h)
    ctx.lineWidth = OUTLINE * h
    ctx.strokeText(t.text, x, y)
    ctx.fillText(t.text, x, y)
  }
  ctx.restore()
}
