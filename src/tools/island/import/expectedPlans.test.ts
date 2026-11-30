/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { type Grid, GRID_HEIGHT, GRID_WIDTH } from '@/tools/island/terrain/grid'
import { importScreenshot } from './importScreenshot'
import { diffReport, planDiff } from './planDiff'
import { CAPTURES, hasCaptures, readCapture } from './testCaptures'

function loadPlan(name: string): Grid {
  const file = JSON.parse(readFileSync(`${CAPTURES}/${name}-plan.json`, 'utf8'))
  const grid = { ...file, width: GRID_WIDTH, height: GRID_HEIGHT }
  for (const layer of ['levels', 'shapes', 'water', 'floors', 'floorShapes', 'island', 'beach', 'rocks', 'tallRocks', 'rockSlopes']) grid[layer] = Uint8Array.from(file[layer])
  return grid
}

const plans = hasCaptures ? readdirSync(CAPTURES).filter((f) => f.endsWith('-plan.json')).map((f) => f.replace('-plan.json', '')) : []

// `NN-diff.json` lists what the import still reads differently from the plan. A changed line fails the test:
// read the diff, then update the files with `pnpm vitest run -u`.
describe.skipIf(plans.length === 0)('expected plans', () => {
  it.each(plans)('keeps the differences with the plan of capture %s', async (name) => {
    const result = importScreenshot(readCapture(`${name}.jpg`))
    if (!('grid' in result)) throw new Error('not imported')
    await expect(diffReport(planDiff(loadPlan(name), result.grid, result.hidden))).toMatchFileSnapshot(`./captures/${name}-diff.json`)
  })
})
