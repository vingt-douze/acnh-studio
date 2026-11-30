import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let store: typeof import('./store')
type File = { revision?: number; name: string }

beforeEach(async () => {
  vi.resetModules()
  vi.stubEnv('DEV', false)
  vi.stubGlobal('indexedDB', new IDBFactory())
  store = await import('./store')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('revision transactions in IndexedDB', () => {
  it('increments the stored revision', async () => {
    await store.setItem('island:a', { name: 'Original', revision: 1 })
    expect(await store.updateIslandFile<File>('a', 1, { name: 'Latest' })).toBe(2)
    expect(await store.getItem('island:a')).toEqual({ name: 'Latest', revision: 2 })
  })

  it('accepts only one concurrent writer of the same revision', async () => {
    await store.setItem('island:a', { name: 'Original', revision: 1 })
    const results = await Promise.allSettled([
      store.updateIslandFile<File>('a', 1, { name: 'First' }),
      store.updateIslandFile<File>('a', 1, { name: 'Second' }),
    ])
    expect(results.map((result) => result.status)).toEqual(['fulfilled', 'rejected'])
    expect(await store.getItem('island:a')).toEqual({ name: 'First', revision: 2 })
  })

  it('checks creation too, and never recreates a deleted island from a late save', async () => {
    await store.updateIslandFile<File>('a', null, { name: 'Created' })
    await expect(store.updateIslandFile<File>('a', null, { name: 'Duplicate' })).rejects.toBeInstanceOf(store.RevisionConflictError)
    await store.updateIslandFile('a', 1, null)
    await expect(store.updateIslandFile<File>('a', 1, { name: 'Late' })).rejects.toBeInstanceOf(store.RevisionConflictError)
    expect(await store.getItem('island:a')).toBeUndefined()
  })

  it('commits the island and its reference together, leaving both intact on a conflict', async () => {
    await store.updateIslandFile<File>('a', null, { name: 'First' }, new Blob(['first']))
    await store.updateIslandFile<File>('a', 1, { name: 'Second' }, new Blob(['second']))
    await expect(store.updateIslandFile<File>('a', 1, { name: 'Stale' }, null)).rejects.toBeInstanceOf(store.RevisionConflictError)
    expect(await store.getItem('island:a')).toEqual({ name: 'Second', revision: 2 })
    expect(await (await store.getItem<Blob>('overlay:a'))!.text()).toBe('second')
    await expect(store.updateIslandFile('a', 1, null)).rejects.toBeInstanceOf(store.RevisionConflictError)
    expect(await store.getItem('overlay:a')).toBeDefined()
  })

  it('removes the reference on replacement or deletion without touching other islands', async () => {
    await store.updateIslandFile<File>('a', null, { name: 'A' }, new Blob(['a']))
    await store.updateIslandFile<File>('b', null, { name: 'B' }, new Blob(['b']))
    await store.updateIslandFile<File>('a', 1, { name: 'Reset' }, null)
    expect(await store.getItem('overlay:a')).toBeUndefined()
    await store.updateIslandFile('b', 1, null)
    expect(await store.getItem('island:b')).toBeUndefined()
    expect(await store.getItem('overlay:b')).toBeUndefined()
    expect(await store.getItem('island:a')).toEqual({ name: 'Reset', revision: 2 })
  })
})
