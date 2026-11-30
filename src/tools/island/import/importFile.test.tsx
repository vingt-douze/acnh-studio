/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { decode, encode } from 'fast-png'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Editor } from '@/tools/island/editor/Editor/Editor'
import i18n, { loadLanguage } from '@/i18n/i18n'
import { islandFile } from '@/tools/island/storage/islandApi'
import * as islandApi from '@/tools/island/storage/islandApi'
import { embedSave } from '@/tools/island/storage/pngSave'
import * as pngSave from '@/tools/island/storage/pngSave'
import { Cover, GRID_WIDTH, createGrid } from '@/tools/island/terrain/grid'
import * as happyIsland from './happyIsland'
import * as screenshot from './importScreenshot'
import { cropOverlay } from './overlay'
import { findFrame } from './picture'
import { readPicture } from './readPicture'
import { CAPTURES, hasCaptures, readCapture } from './testCaptures'

let onImport: (file: File) => void

vi.mock('@/tools/island/windows/Settings/Settings', () => ({
  Settings: (props: { onImport: typeof onImport }) => { onImport = props.onImport; return null },
}))
vi.mock('./readPicture', () => ({ readPicture: vi.fn() }))
vi.mock('./overlay', () => ({ cropOverlay: vi.fn(async () => new Blob(['overlay'])) }))

const capture = hasCaptures ? readCapture('27.jpg') : undefined
const blankPng = Uint8Array.from(encode({ width: 1, height: 1, data: new Uint8Array(4) }))
const happy = hasCaptures ? decode(readFileSync(`${CAPTURES}/48.png`)) : undefined
const happyPicture = happy && { width: happy.width, height: happy.height, data: happy.data as Uint8Array }

beforeEach(async () => {
  vi.stubGlobal('window', { history: { state: {} }, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 })
  vi.mocked(readPicture).mockResolvedValue(capture)
  await loadLanguage('fr')
  await i18n.changeLanguage('fr')
  renderToStaticMarkup(createElement(Editor, {
    island: { id: 'test', name: 'Test', createdAt: 1, grid: createGrid(), revision: 1 },
    onOpen: () => {},
  }))
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  return i18n.changeLanguage('en')
})

async function pngFile(text: string): Promise<File> {
  return new File([await embedSave(new Blob([blankPng]), text)], 'island.png', { type: 'image/png' })
}

describe('file import fallback', () => {
  it('prefers a readable Island Studio save over the pixels', async () => {
    const parsed = vi.spyOn(islandApi, 'parseIsland')
    onImport(await pngFile(JSON.stringify(islandFile(createGrid()))))
    await vi.waitFor(() => expect(parsed).toHaveBeenCalledOnce())
    expect(readPicture).not.toHaveBeenCalled()
    expect(cropOverlay).not.toHaveBeenCalled()
  })

  it.skipIf(!hasCaptures).each(['{"version":13}', 'broken JSON'])('reads the image when embedded save %s cannot be loaded', async (text) => {
    const hidden = vi.spyOn(happyIsland, 'readHappyIsland')
    const pixels = vi.spyOn(happyIsland, 'importHappyPicture')
    const visual = vi.spyOn(screenshot, 'importScreenshot')
    onImport(await pngFile(text))
    await vi.waitFor(() => expect(cropOverlay).toHaveBeenCalledOnce())
    expect(hidden).toHaveBeenCalledWith(capture)
    expect(pixels).toHaveBeenCalledWith(capture)
    expect(visual).toHaveBeenCalledWith(capture)
    expect(cropOverlay).toHaveBeenCalledExactlyOnceWith(capture)
  })

  it.skipIf(!hasCaptures)('reads the image when the embedded compressed data is damaged', async () => {
    vi.spyOn(pngSave, 'readSave').mockRejectedValue(new Error('Invalid deflate stream'))
    onImport(new File([blankPng], 'island.png', { type: 'image/png' }))
    await vi.waitFor(() => expect(cropOverlay).toHaveBeenCalledOnce())
    expect(cropOverlay).toHaveBeenCalledExactlyOnceWith(capture)
  })

  it.skipIf(!hasCaptures)('tries the hidden Happy Island Designer map after an unreadable Island Studio save', async () => {
    vi.mocked(readPicture).mockResolvedValue(happyPicture)
    const hidden = vi.spyOn(happyIsland, 'importHappyIsland')
    const pixels = vi.spyOn(happyIsland, 'importHappyPicture')
    onImport(await pngFile('{"version":13}'))
    await vi.waitFor(() => expect(cropOverlay).toHaveBeenCalledOnce())
    expect(hidden).toHaveBeenCalledOnce()
    expect(pixels).not.toHaveBeenCalled()
    expect(cropOverlay).toHaveBeenCalledExactlyOnceWith(happyPicture)
  })

  it.skipIf(!hasCaptures)('tries Happy Island Designer pixels when its hidden map cannot be imported', async () => {
    vi.mocked(readPicture).mockResolvedValue(happyPicture)
    vi.spyOn(happyIsland, 'importHappyIsland').mockReturnValue({ error: 'shape' })
    const pixels = vi.spyOn(happyIsland, 'importHappyPicture')
    onImport(new File([blankPng], 'island.png', { type: 'image/png' }))
    await vi.waitFor(() => expect(cropOverlay).toHaveBeenCalledOnce())
    expect(pixels).toHaveBeenCalledExactlyOnceWith(happyPicture)
    expect(cropOverlay).toHaveBeenCalledExactlyOnceWith(happyPicture)
  })

  it('does not try to read pixels from an unreadable JSON file', async () => {
    const parsed = vi.spyOn(islandApi, 'parseIsland')
    onImport(new File(['{"version":13}'], 'island.json', { type: 'application/json' }))
    await vi.waitFor(() => expect(parsed).toHaveBeenCalledOnce())
    expect(readPicture).not.toHaveBeenCalled()
  })
})

describe('Island Studio export pixels', () => {
  it.each([0.5, 1, 2])('finds its map at scale %s', (scale) => {
    expect(findFrame({ width: 1240 * scale, height: 1080 * scale, data: new Uint8Array() }))
      .toEqual({ x: 60 * scale, y: 60 * scale, pitch: 10 * scale })
  })

  it('rebuilds the terrain from an export without readable metadata', async () => {
    const width = 1240
    const height = 1080
    const data = new Uint8Array(width * height * 4)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        data.set(x >= 200 && x < 1000 && y >= 200 && y < 900 ? [69, 161, 64, 255] : [121, 214, 194, 255], (y * width + x) * 4)
      }
    }
    const picture = { width, height, data }
    const result = screenshot.importScreenshot(picture)
    expect('grid' in result).toBe(true)
    if (!('grid' in result)) throw new Error('not imported')
    expect(result.grid.island[48 * GRID_WIDTH + 56]).toBe(Cover.Full)
    expect(result.grid.levels[48 * GRID_WIDTH + 56]).toBe(1)
    vi.mocked(readPicture).mockResolvedValue(picture)
    onImport(await pngFile('{"version":13}'))
    await vi.waitFor(() => expect(cropOverlay).toHaveBeenCalledOnce())
    expect(cropOverlay).toHaveBeenCalledExactlyOnceWith(picture)
  })
})
