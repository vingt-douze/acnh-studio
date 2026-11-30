import { readFileSync } from 'node:fs'
import { decode } from 'fast-png'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { drawOverlay, overlayOrigin } from '@/tools/island/render/drawOverlay'
import { cropOverlay, overlaySource } from './overlay'
import { frameOf } from './picture'
import { CAPTURES, hasCaptures, readCapture } from './testCaptures'

describe('overlaySource', () => {
  it('crops the map and its margin at the same place of the screen at every size', () => {
    const small = overlaySource(frameOf(1280, 720)!)
    const large = overlaySource(frameOf(1920, 1080)!)
    expect(small.cellsX).toBe(140)
    expect(small.cellsY).toBe(118)
    expect(small.x).toBeCloseTo(353.6 - 14 * 5.336)
    expect(small.y).toBeCloseTo(117.8 - 16 * 5.336)
    expect(small.y).toBeLessThan(44)
    expect(small.width).toBeCloseTo(140 * 5.336)
    expect(large.x).toBeCloseTo(small.x * 1.5)
    expect(large.height).toBeCloseTo(small.height * 1.5)
  })
})

describe('overlayOrigin', () => {
  it('finds the grid in the capture of the import', () => {
    expect(overlayOrigin({ width: 840, height: 708 })).toEqual({ pixels: 6, x: 14, y: 16 })
  })
})

describe('drawOverlay', () => {
  it('keeps transparent pier extensions at their original scale and position', () => {
    const image = { width: 840, height: 708 } as ImageBitmap
    const drawImage = vi.fn()
    drawOverlay({ drawImage } as unknown as CanvasRenderingContext2D, image, 10)

    expect(drawImage).toHaveBeenCalledExactlyOnceWith(image, -140, -160, 1400, 1180)
  })
  it.each([3, 6, 12])('keeps the full title and aligns the map at cell size %i', (s) => {
    const image = { width: 840, height: 708 } as ImageBitmap
    const drawImage = vi.fn()
    drawOverlay({ drawImage } as unknown as CanvasRenderingContext2D, image, s)

    expect(drawImage).toHaveBeenCalledExactlyOnceWith(image, -14 * s, -16 * s, 140 * s, 118 * s)
  })
})

afterEach(() => vi.unstubAllGlobals())

function stubCanvas() {
  const contexts: Record<'rect' | 'arc' | 'drawImage', ReturnType<typeof vi.fn>>[] = []
  vi.stubGlobal('ImageData', class {})
  vi.stubGlobal('OffscreenCanvas', class {
    width: number
    height: number
    ctx = { putImageData: vi.fn(), beginPath: vi.fn(), rect: vi.fn(), moveTo: vi.fn(), arc: vi.fn(), clip: vi.fn(), drawImage: vi.fn() }
    constructor(width: number, height: number) {
      this.width = width
      this.height = height
      contexts.push(this.ctx)
    }
    getContext() { return this.ctx }
    convertToBlob() { return Promise.resolve(new Blob()) }
  })
  return contexts
}

it.skipIf(!hasCaptures)('crops the map of a Happy Island Designer picture', async () => {
  const contexts = stubCanvas()
  const png = decode(readFileSync(`${CAPTURES}/48.png`))
  expect(await cropOverlay({ width: png.width, height: png.height, data: png.data as Uint8Array })).toBeDefined()
  const [, x, y] = contexts[1].drawImage.mock.calls[0]
  expect(x).toBeCloseTo(108.3 - 14 * 9.84, 0)
  expect(y).toBeCloseTo(59 - 16 * 9.84, 0)
})

it.skipIf(!hasCaptures).each([
  ['27.jpg', 121.5, 85.5],
  ['43.jpg', -9.3, 85.5],
] as const)('keeps the pier but hides coordinates and side panels in %s', async (name, tipX, tipY) => {
  const contexts = stubCanvas()
  const picture = readCapture(name)
  await cropOverlay(picture)
  const ctx = contexts[1]
  const k = 6
  const visible = (x: number, y: number) => {
    const px = (x + 14) * k
    const py = (y + 16) * k
    return ctx.rect.mock.calls.some(([rx, ry, w, h]) => px >= rx && px < rx + w && py >= ry && py < ry + h)
      || ctx.arc.mock.calls.some(([cx, cy, r]) => (px - cx) ** 2 + (py - cy) ** 2 <= r ** 2)
  }
  expect(visible(tipX, tipY)).toBe(true)
  expect(visible(tipX > 0 ? 116 : -4, 78)).toBe(true)
  expect(visible(56, -10)).toBe(true)
  for (let row = 0; row < 6; row++) expect(visible(-2, 8 + row * 16)).toBe(false)
  for (let col = 0; col < 7; col++) expect(visible(8 + col * 16, 100)).toBe(false)
  expect(visible(-12, 40)).toBe(false)
  expect(visible(125, 40)).toBe(false)
})
