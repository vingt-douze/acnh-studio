import { type SavedIsland, loadIsland, saveCurrentIsland } from './islandApi'
import { loadOverlay } from './overlayApi'

export type OpenedIsland = { island: SavedIsland; overlay?: ImageBitmap }

// Loading is preparatory: a pending deletion can still prevent the transition.
export async function openIsland(island: SavedIsland): Promise<OpenedIsland> {
  const latest = await loadIsland(island.id)
  if (!latest) throw new Error('Island not found')
  const png = await loadOverlay(island.id).catch(() => undefined)
  const overlay = png ? await createImageBitmap(png).catch(() => undefined) : undefined
  return { island: latest, overlay }
}

export function rememberIsland(id: string): void {
  window.history.replaceState({ ...window.history.state, islandId: id }, '')
  void saveCurrentIsland(id).catch(() => {})
}
