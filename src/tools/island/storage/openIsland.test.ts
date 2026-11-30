import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGrid } from '@/tools/island/terrain/grid'
import { loadIsland, saveCurrentIsland, type SavedIsland } from './islandApi'
import { openIsland, rememberIsland } from './openIsland'
import { loadOverlay } from './overlayApi'

vi.mock('./islandApi', () => ({ loadIsland: vi.fn(), saveCurrentIsland: vi.fn() }))
vi.mock('./overlayApi', () => ({ loadOverlay: vi.fn() }))

const island = (): SavedIsland => ({ id: 'a', name: 'Bonbon', createdAt: 1, grid: createGrid(), revision: 0 })

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('window', { history: { state: {}, replaceState: vi.fn() } })
  vi.mocked(saveCurrentIsland).mockResolvedValue()
  vi.mocked(loadOverlay).mockResolvedValue(undefined)
  vi.mocked(loadIsland).mockResolvedValue(island())
})

afterEach(() => vi.unstubAllGlobals())

describe('openIsland', () => {
  it('prepares an island without changing the current island before the transition succeeds', async () => {
    await openIsland(island())
    expect(window.history.replaceState).not.toHaveBeenCalled()
    expect(saveCurrentIsland).not.toHaveBeenCalled()
  })

  it('remembers the destination only when the prepared transition is committed', async () => {
    vi.stubGlobal('window', { history: { state: { islandId: 'previous', islandView: { mode: 'map' } }, replaceState: vi.fn() } })
    const opened = await openIsland(island())
    expect(window.history.replaceState).not.toHaveBeenCalled()
    expect(saveCurrentIsland).not.toHaveBeenCalled()
    rememberIsland(opened.island.id)
    expect(window.history.replaceState).toHaveBeenCalledExactlyOnceWith({ islandId: 'a', islandView: { mode: 'map' } }, '')
    expect(saveCurrentIsland).toHaveBeenCalledExactlyOnceWith('a')
  })

  it('allows two tabs to open the same island without blocking', async () => {
    const results = await Promise.allSettled([openIsland(island()), openIsland(island())])
    expect(results.map((result) => result.status)).toEqual(['fulfilled', 'fulfilled'])
  })

  it('reloads the latest save when opening an island from an older list', async () => {
    vi.mocked(loadIsland).mockResolvedValue({ ...island(), name: 'Latest', revision: 2 })
    const opened = await openIsland(island())
    expect(opened.island.name).toBe('Latest')
    expect(opened.island.revision).toBe(2)
  })

  it('does not reopen an island deleted since the list was loaded', async () => {
    vi.mocked(loadIsland).mockResolvedValueOnce(undefined)
    await expect(openIsland(island()).then(() => 'opened')).rejects.toThrow()
    expect(saveCurrentIsland).not.toHaveBeenCalled()
  })
})
