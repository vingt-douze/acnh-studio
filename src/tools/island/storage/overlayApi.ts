import { getItem } from './store'

export function loadOverlay(id: string): Promise<Blob | undefined> {
  return getItem<Blob>(`overlay:${id}`)
}
