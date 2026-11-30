import { seaGrid } from '@/tools/island/terrain/coastGuide'
import { type IslandInfo, saveIsland } from './islandApi'

// Only the open island: the other islands and the language stay. It starts again from the sea, under the start window.
export async function resetData(id: string, info: IslandInfo, revision: number): Promise<number> {
  return saveIsland(id, seaGrid(), { ...info, welcome: true }, revision, null)
}
