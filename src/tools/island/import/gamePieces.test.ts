/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { islandAcres } from '@/tools/island/coastLab/islandAcres'
import { findFrame } from './picture'
import { importScreenshot } from './importScreenshot'
import { hasCaptures, readCapture } from './testCaptures'

describe.skipIf(!hasCaptures)('game coast pieces', () => {
  it.each([
    ['28.jpg', 'E_Beach_00', 96, 32],
    ['16.jpg', 'E_Beach_03', 96, 48],
    ['16.jpg', 'S_Beach_03', 16, 80],
    ['16.jpg', 'SE_Beach_03', 96, 80],
    ['31.jpg', 'SE_Beach_00', 96, 80],
    ['11.jpg', 'S_Beach_01', 16, 80],
    ['33.jpg', 'W_Beach_03', 0, 64],
  ])('recognizes the coast of %s before assigning its workshop capture', (file, name, x, y) => {
    const picture = readCapture(file)
    const result = importScreenshot(picture)
    if (!('grid' in result)) throw new Error('not imported')
    expect(islandAcres(result.grid, result.coast).get(name)).toEqual([x, y])
  })

  it('reads the coast from a cropped capture instead of an already imported island', () => {
    const picture = readCapture('31.jpg')
    const frame = findFrame(picture)!
    const [left, top] = [Math.floor(frame.x - 14 * frame.pitch), Math.floor(frame.y - 16 * frame.pitch)]
    const [width, height] = [Math.ceil(140 * frame.pitch), Math.ceil(118 * frame.pitch)]
    const data = new Uint8Array(width * height * 4)
    for (let y = 0; y < height; y++) {
      const start = ((top + y) * picture.width + left) * 4
      data.set(picture.data.subarray(start, start + width * 4), y * width * 4)
    }
    const result = importScreenshot({ width, height, data }, { ...frame, x: frame.x - left, y: frame.y - top })
    if (!('grid' in result)) throw new Error('not imported')
    expect(islandAcres(result.grid, result.coast).get('SE_Beach_00')).toEqual([96, 80])
  })
})
