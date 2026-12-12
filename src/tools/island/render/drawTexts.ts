import { type IslandText, TEXT_COLORS, TEXT_SIZES } from '@/tools/island/terrain/texts'

const CREAM = '#fffae4'
// In letter heights, like the name tags of the app.
const PAD_X = 0.55
const LABEL_HEIGHT = 1.45
const OUTLINE = 0.16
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
  const width = (lettersWidth(t.text) + 2 * PAD_X + 2 * OUTLINE) * h
  const height = (LABEL_HEIGHT + 2 * OUTLINE) * h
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
  for (const t of texts) {
    const h = TEXT_SIZES[t.size] * s
    const width = (lettersWidth(t.text) + 2 * PAD_X) * h
    const height = LABEL_HEIGHT * h
    const [x, y] = [t.x * s, t.y * s]
    ctx.beginPath()
    ctx.roundRect(x - width / 2, y - height / 2, width, height, height / 2)
    ctx.lineWidth = 2 * OUTLINE * h
    ctx.strokeStyle = CREAM
    ctx.stroke()
    ctx.fillStyle = TEXT_COLORS[t.color].fill
    ctx.fill()
    ctx.fillStyle = CREAM
    ctx.font = font(h)
    // Nunito sits a little high on the middle line.
    ctx.fillText(t.text, x, y + 0.06 * h)
  }
  ctx.restore()
}
