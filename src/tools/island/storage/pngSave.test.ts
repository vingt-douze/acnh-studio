import { describe, expect, it } from 'vitest'
import { embedSave, readSave } from './pngSave'

// A 1×1 PNG.
const PIXEL = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))

describe('pngSave', () => {
  it('reads back the save embedded in a PNG', async () => {
    const text = JSON.stringify({ version: 1, levels: Array(1000).fill(1), name: 'Île' })
    const png = await embedSave(new Blob([PIXEL]), text)
    expect(await readSave(png)).toBe(text)
  })

  it('keeps the PNG valid: same chunks, with the save after IHDR', async () => {
    const bytes = new Uint8Array(await (await embedSave(new Blob([PIXEL]), 'x')).arrayBuffer())
    const types: string[] = []
    const view = new DataView(bytes.buffer)
    for (let at = 8; at < bytes.length; at += 12 + view.getUint32(at)) types.push(String.fromCharCode(...bytes.subarray(at + 4, at + 8)))
    expect(types).toEqual(['IHDR', 'iTXt', 'IDAT', 'IEND'])
  })

  it('finds no save in another image', async () => {
    expect(await readSave(new Blob([PIXEL]))).toBeUndefined()
    expect(await readSave(new Blob(['not a png']))).toBeUndefined()
  })
})
