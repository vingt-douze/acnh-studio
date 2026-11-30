import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import i18n from '@/i18n/i18n'
import { createGrid } from '@/tools/island/terrain/grid'
import { createIsland, deleteIsland, listIslands, type SavedIsland } from '@/tools/island/storage/islandApi'
import { openIsland } from '@/tools/island/storage/openIsland'
import { useIslandSession } from './useIslandSession'

vi.mock('@/tools/island/storage/islandApi', () => ({ createIsland: vi.fn(), deleteIsland: vi.fn(), listIslands: vi.fn() }))
vi.mock('@/tools/island/storage/openIsland', () => ({ openIsland: vi.fn() }))

const blank: SavedIsland = { id: 'new', name: 'New island', createdAt: 2, welcome: true, grid: createGrid(), revision: 1 }
const previous: SavedIsland = { ...blank, id: 'previous', createdAt: 1, welcome: undefined }

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('window', { location: { assign: vi.fn() } })
  vi.mocked(listIslands).mockResolvedValue([previous, blank])
  vi.mocked(openIsland).mockResolvedValue({ island: previous })
})
afterEach(() => vi.unstubAllGlobals())

function session(island = blank) {
  let result!: ReturnType<typeof useIslandSession>
  const onOpen = vi.fn()
  const showNotice = vi.fn()
  const info = { current: island }
  function Harness() {
    result = useIslandSession({
      island, info, setName: vi.fn(), beforeStroke: { current: null },
      namingOpen: { current: false }, canvas: { current: null }, showNotice, onOpen,
    })
    return null
  }
  renderToStaticMarkup(createElement(Harness))
  return { ...result, info, onOpen, showNotice }
}

it('cancels a new island after preparing another island to open', async () => {
  const current = session()
  await current.cancelCreation()
  expect(deleteIsland).toHaveBeenCalledExactlyOnceWith('new', 1)
  expect(vi.mocked(openIsland).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(deleteIsland).mock.invocationCallOrder[0]!)
  expect(current.onOpen).toHaveBeenCalledWith({ island: previous }, undefined, undefined, undefined)
  expect(createIsland).not.toHaveBeenCalled()
})

it('deletes the only new island before returning to the hub', async () => {
  vi.mocked(listIslands).mockResolvedValue([blank])
  await session().cancelCreation()
  expect(deleteIsland).toHaveBeenCalledExactlyOnceWith('new', 1)
  expect(window.location.assign).toHaveBeenCalledExactlyOnceWith('/')
  expect(vi.mocked(deleteIsland).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(window.location.assign).mock.invocationCallOrder[0]!)
  expect(createIsland).not.toHaveBeenCalled()
})

it('keeps the new island if the destination fails to open', async () => {
  vi.mocked(openIsland).mockRejectedValue(new Error('Load failed'))
  const current = session()
  await current.cancelCreation()
  expect(deleteIsland).not.toHaveBeenCalled()
  expect(current.onOpen).not.toHaveBeenCalled()
  expect(current.showNotice).toHaveBeenCalledWith(i18n.t('islands.error'))
})

it('keeps the start window open when deletion fails', async () => {
  vi.mocked(listIslands).mockResolvedValue([blank])
  vi.mocked(deleteIsland).mockRejectedValue(new Error('Delete failed'))
  const current = session()
  await current.cancelCreation()
  expect(window.location.assign).not.toHaveBeenCalled()
  expect(current.leaving.current).toBe(false)
  expect(current.showNotice).toHaveBeenCalledWith(i18n.t('islands.error'))
})

it('does not cancel an island once its creation is confirmed', async () => {
  await session(previous).cancelCreation()
  expect(deleteIsland).not.toHaveBeenCalled()
  expect(listIslands).not.toHaveBeenCalled()
})

it('waits for queued saves before deleting and ignores a second cancellation', async () => {
  const current = session()
  let finish!: () => void
  current.saveQueue.current = new Promise<void>((resolve) => { finish = resolve })
  const first = current.cancelCreation()
  await current.cancelCreation()
  expect(deleteIsland).not.toHaveBeenCalled()
  finish()
  await first
  expect(deleteIsland).toHaveBeenCalledExactlyOnceWith('new', 1)
})

it('waits for an import already being read before cancelling', async () => {
  const current = session()
  let finish!: () => void
  current.track(new Promise<void>((resolve) => { finish = resolve }))
  const cancelling = current.cancelCreation()
  expect(listIslands).not.toHaveBeenCalled()
  expect(deleteIsland).not.toHaveBeenCalled()
  finish()
  await cancelling
  expect(deleteIsland).toHaveBeenCalledExactlyOnceWith('new', 1)
})

it('keeps an island when an already confirmed import finishes during cancellation', async () => {
  const current = session()
  let finish!: () => void
  current.track(new Promise<void>((resolve) => { finish = resolve }).then(() => {
    current.info.current = { ...blank, welcome: undefined }
  }))
  const cancelling = current.cancelCreation()
  finish()
  await cancelling
  expect(deleteIsland).not.toHaveBeenCalled()
  expect(current.onOpen).not.toHaveBeenCalled()
  expect(current.leaving.current).toBe(false)
})
