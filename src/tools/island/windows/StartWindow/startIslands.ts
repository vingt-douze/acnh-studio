import { type IslandFile, islandFile, parseIsland } from '@/tools/island/storage/islandApi'
import { applyGuideChoice, basicIsland, completeGuide, GUIDE_SLOTS } from '@/tools/island/terrain/coastGuide'
import { COAST_SLOTS } from '@/tools/island/terrain/coastCatalog'
import type { Grid } from '@/tools/island/terrain/grid'
import stored from './startIslands.json'

export type StartIsland = 'basic' | 'guide'

// The layers are mostly long runs of sea and flat land: "value*count,…" keeps the bundle 400 kB smaller.
type StoredIsland = { file: Record<string, unknown>; layers: Record<string, string> }

// The guide picture: the west and south acres already have a game piece, the others still wait, one under the pointer
// in the middle of the east side.
export const OPEN_SLOTS = GUIDE_SLOTS.filter((slot) => COAST_SLOTS[slot][0] !== 0 && COAST_SLOTS[slot][1] !== 5)

// Building their coast takes about half a second, so startIslands.test.ts stores them in startIslands.json.
export function buildStartIslands(): Record<StartIsland, Grid> {
  const guide = basicIsland()
  completeGuide(guide, () => 0)
  applyGuideChoice(guide, { pieces: {}, resets: OPEN_SLOTS })
  return { basic: basicIsland(), guide }
}

export function storeIsland(grid: Grid): StoredIsland {
  const island: StoredIsland = { file: {}, layers: {} }
  for (const [key, value] of Object.entries(islandFile(grid))) {
    if (Array.isArray(value) && value.length > 0 && value.every((n) => typeof n === 'number')) {
      const runs: string[] = []
      for (let i = 0, j = 0; i < value.length; i = j) {
        while (value[j] === value[i]) j++
        runs.push(`${value[i]}*${j - i}`)
      }
      island.layers[key] = runs.join(',')
    } else island.file[key] = value
  }
  return island
}

export function startIsland(kind: StartIsland): Grid {
  const { file, layers } = (stored as Record<StartIsland, StoredIsland>)[kind]
  const values = Object.entries(layers).map(([key, runs]) => [
    key,
    runs.split(',').flatMap((run) => {
      const [value, count] = run.split('*').map(Number)
      return Array<number>(count).fill(value)
    }),
  ])
  return parseIsland({ ...file, ...Object.fromEntries(values) } as IslandFile)
}
