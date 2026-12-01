/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs'
import jpeg from 'jpeg-js'
import type { Picture } from './picture'

// Private test maps, ignored by Git: the public CI has none, so the tests that read them are skipped there.
export const CAPTURES = 'src/tools/island/import/captures'
export const hasCaptures = existsSync(CAPTURES)
export const readCapture = (name: string) => jpeg.decode(readFileSync(`${CAPTURES}/${name}`), { useTArray: true })

export function crop(picture: Picture, x: number, y: number, width: number, height: number): Picture {
  const data = new Uint8Array(width * height * 4)
  for (let row = 0; row < height; row++) data.set(picture.data.subarray(((row + y) * picture.width + x) * 4, ((row + y) * picture.width + x + width) * 4), row * width * 4)
  return { width, height, data }
}
