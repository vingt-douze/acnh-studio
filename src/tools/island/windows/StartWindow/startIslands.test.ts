import { expect, it } from 'vitest'
import { buildStartIslands, startIsland, storeIsland } from './startIslands'

// After a change of the coast pieces or of the terrain rules: pnpm vitest run src/tools/island/windows/StartWindow/startIslands.test.ts -u
it('stores the start islands as the coast pieces build them', async () => {
  const built = buildStartIslands()
  await expect(JSON.stringify({ basic: storeIsland(built.basic), guide: storeIsland(built.guide) })).toMatchFileSnapshot('./startIslands.json')
  expect(startIsland('basic')).toEqual(built.basic)
  expect(startIsland('guide')).toEqual(built.guide)
})
