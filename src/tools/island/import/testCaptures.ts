/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs'
import jpeg from 'jpeg-js'

// Private test maps, ignored by Git: the public CI has none, so the tests that read them are skipped there.
export const CAPTURES = 'src/tools/island/import/captures'
export const hasCaptures = existsSync(CAPTURES)
export const readCapture = (name: string) => jpeg.decode(readFileSync(`${CAPTURES}/${name}`), { useTArray: true })
