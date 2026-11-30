import { beforeEach, describe, expect, it, vi } from 'vitest'
import { seaGrid } from '@/tools/island/terrain/coastGuide'
import { saveIsland } from './islandApi'
import { resetData } from './resetData'

vi.mock('./islandApi', () => ({ saveIsland: vi.fn() }))

beforeEach(() => vi.resetAllMocks())

const INFO = { name: 'Bonbon', createdAt: 1 }

describe('resetData', () => {
  it('replaces only the open island with the sea, under the start window, and deletes its screenshot', async () => {
    await resetData('a', INFO, 2)
    expect(saveIsland).toHaveBeenCalledExactlyOnceWith('a', seaGrid(), { ...INFO, welcome: true }, 2, null)
  })

  it('reports a failed reset instead of pretending that the data was deleted', async () => {
    vi.mocked(saveIsland).mockRejectedValueOnce(new Error('Save failed'))
    await expect(resetData('a', INFO, 2)).rejects.toThrow('Save failed')
  })
})
