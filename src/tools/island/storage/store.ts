import { createStore, get, keys, promisifyRequest, set, type UseStore } from 'idb-keyval'

export class RevisionConflictError extends Error {}

let store: UseStore | undefined

function getStore(): UseStore {
  return store ??= createStore('keyval-store', 'keyval')
}

// The island and its optional reference change together, after checking the revision in the same transaction.
export async function updateIslandFile<T extends { revision?: number }>(id: string, expected: number | null, value: T | null, overlay?: Blob | null): Promise<number> {
  const key = `island:${id}`
  const revision = (expected ?? 0) + 1
  const next = value && { ...value, revision }
  if (import.meta.env.DEV) {
    let reference: string | null | undefined
    if (overlay instanceof Blob) {
      const bytes = new Uint8Array(await overlay.arrayBuffer())
      reference = btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
    } else reference = overlay
    const res = await fetch(`/api/store/${key}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ expected, value: next, overlay: reference }),
    })
    if (res.status === 409) throw new RevisionConflictError()
    if (!res.ok) throw new Error(`Save failed: ${res.status}`)
    return revision
  }
  return getStore()('readwrite', (store) => new Promise<number>((resolve, reject) => {
    const done = promisifyRequest(store.transaction)
    let conflict = false
    void done.then(() => resolve(revision), (error) => reject(conflict ? new RevisionConflictError() : error))
    const request = store.get(key)
    request.onsuccess = () => {
      const current = request.result as T | undefined
      if ((current ? current.revision : null) !== expected) {
        conflict = true
        store.transaction.abort()
        return
      }
      if (next) store.put(next, key)
      else store.delete(key)
      if (!next || overlay === null) store.delete(`overlay:${id}`)
      else if (overlay) store.put(overlay, `overlay:${id}`)
    }
  }))
}

// Keys: `island:<id>` (IslandFile), `overlay:<id>` (PNG), `currentIsland` (id). In dev the middleware of vite.config.ts keeps
// them in data/, ignored by Git. The published app keeps them in IndexedDB.
export async function getItem<T>(key: string): Promise<T | undefined> {
  if (!import.meta.env.DEV) return get<T>(key, getStore())
  const res = await fetch(`/api/store/${key}`)
  if (res.status === 404) return undefined
  if (!res.ok) throw new Error(`Load failed: ${res.status}`)
  return (res.headers.get('Content-Type') === 'image/png' ? res.blob() : res.json()) as Promise<T>
}

export async function setItem(key: string, value: unknown): Promise<void> {
  if (!import.meta.env.DEV) return set(key, value, getStore())
  const res = await fetch(`/api/store/${key}`, { method: 'PUT', body: value instanceof Blob ? value : JSON.stringify(value) })
  if (!res.ok) throw new Error(`Save failed: ${res.status}`)
}

export async function listKeys(): Promise<string[]> {
  if (!import.meta.env.DEV) return (await keys(getStore())).filter((key) => typeof key === 'string')
  const res = await fetch('/api/store')
  if (!res.ok) throw new Error(`List failed: ${res.status}`)
  return res.json()
}
