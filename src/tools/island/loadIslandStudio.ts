import i18n from '@/i18n/i18n'
import { createIsland, loadStartIsland } from './storage/islandApi'
import { openIsland } from './storage/openIsland'

// The language is already loaded for the default name. IslandHost remembers the island: the history entry is still the hub's while the loader runs.
export async function loadIslandStudio() {
  const saved = await loadStartIsland(window.history.state?.islandId)
  return openIsland(saved ?? await createIsland(i18n.t('islands.defaultName')))
}
