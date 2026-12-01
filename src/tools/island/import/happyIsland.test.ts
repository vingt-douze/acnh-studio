/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { decode } from 'fast-png'
import { beforeAll, describe, expect, it } from 'vitest'
import { Floor, GRID_HEIGHT, GRID_WIDTH } from '@/tools/island/terrain/grid'
import { happyMatch, importHappyIsland, importHappyPicture, readHappyIsland } from './happyIsland'
import type { Picture } from './picture'
import { CAPTURES, crop, hasCaptures, readCapture } from './testCaptures'

// A shared picture has lost the alpha of the hidden map: only its colours count.
function readShared(name: string): Picture {
  const png = decode(readFileSync(`${CAPTURES}/${name}`))
  const data = new Uint8Array(png.width * png.height * 4).fill(255)
  for (let i = 0; i < png.width * png.height; i++) for (let c = 0; c < 3; c++) data[i * 4 + c] = png.data[i * png.channels + c]
  return { width: png.width, height: png.height, data }
}

describe.skipIf(!hasCaptures)('Happy Island Designer', () => {
  let picture: Picture
  let map: NonNullable<ReturnType<typeof readHappyIsland>>
  beforeAll(() => {
    // Capture 48: an export of the layout 24 of Happy Island Designer, with its stone path.
    const png = decode(readFileSync(`${CAPTURES}/48.png`))
    picture = { width: png.width, height: png.height, data: png.data as Uint8Array }
    map = readHappyIsland(picture)!
  })

  it('reads the map hidden in the export', () => {
    expect(Object.keys(map.drawing).sort()).toEqual(['level1', 'level2', 'level3', 'pathStone', 'rock', 'sand'])
    expect(map.edgeTiles).toBeUndefined()
    expect(map.objects).toEqual([{ type: 'dock', x: 3, y: 90 }])
  })

  it('ignores a picture with no map', () => {
    const plain = { width: 4, height: 4, data: new Uint8Array(64).fill(255) }
    expect(readHappyIsland(plain)).toBeUndefined()
  })

  it('builds the terrain and the paths', () => {
    const result = importHappyIsland(map)
    if (!('grid' in result)) throw new Error('not imported')
    const { grid } = result
    const count = (f: (i: number) => boolean) => Array.from({ length: GRID_WIDTH * GRID_HEIGHT }, (_, i) => i).filter(f).length
    for (let level = 0; level <= 2; level++) expect(count((i) => grid.levels[i] === level)).toBeGreaterThan(100)
    expect(count((i) => grid.floors[i] === Floor.Dirt)).toBe(0)
    expect(grid.buildings).toEqual([expect.objectContaining({ type: 'hotelPierWest' })])
  })

  // A v2 map: ground everywhere, its border drawn by the tiles of the map.
  it('draws the border tiles of a v2 map', () => {
    const v2 = {
      drawing: { level1: [[0, 0, 112, 0, 112, 96, 0, 96]], water: [[20, 40, 90, 40, 90, 44, 20, 44]], pathBrick: [[40, 60, 70, 60, 70, 62, 40, 62]] },
      // Left river (62) at acre A3, south river (45) at F3, pier (43) in the south-east corner, secret beach (16) at A4.
      edgeTiles: [54, 62, 54, 54, 48, 29, 45, 29, 29, 29, 43, 1, 1, 1, 1, 13, 19, 19, 16, 19, 19, 26],
      objects: [],
    }
    const result = importHappyIsland(v2)
    if (!('grid' in result)) throw new Error('not imported')
    const { grid } = result
    expect(grid.mouths.map((m) => m.side).sort()).toEqual(['S', 'W'])
    expect(grid.coastPieces).toEqual([expect.objectContaining({ kind: 'secretBeach', side: 'N', acre: 3 })])
    expect(grid.buildings).toEqual([expect.objectContaining({ type: 'hotelPierEast' })])
    expect(grid.floors[60 * GRID_WIDTH + 45]).toBe(Floor.Brick)
    expect(grid.water[42 * GRID_WIDTH + 45]).not.toBe(0)
  })

  it('lays its objects on the terrain', () => {
    const result = importHappyIsland({
      drawing: {
        level1: [[0, 0, 112, 0, 112, 96, 0, 96]],
        level2: [[60, 10, 100, 10, 100, 30, 60, 30]],
        water: [[20, 40, 90, 40, 90, 44, 20, 44]],
      },
      objects: [
        { type: 'museumIcon', x: 20, y: 60 },
        { type: 'townhallIcon', x: 45, y: 70 },
        { type: 'hut', x: 80, y: 60 },
        { type: 'antiquesIcon', x: 90, y: 70 },
        { type: 'bridgeIconVertical4', x: 50, y: 40 },
        { type: 'stairsStoneUp', x: 70, y: 30 },
        { type: 'treeApple', x: 30, y: 20 },
        { type: 'pine', x: 10.4, y: 20 },
        { type: 'tulipRed', x: 12, y: 50 },
        { type: 'roseBlue', x: 14, y: 50 },
        { type: 'weedClover', x: 16, y: 50 },
      ],
    })
    if (!('grid' in result)) throw new Error('not imported')
    const { grid } = result
    expect(grid.buildings).toEqual([
      { type: 'museum', x: 20, y: 60 },
      { type: 'residentServices', x: 42, y: 68 },
      { type: 'villagerHouse', x: 80, y: 60 },
    ])
    expect(grid.bridges).toEqual([expect.objectContaining({ type: 'log', axis: 'ns', length: 4 })])
    expect(grid.inclines).toEqual([expect.objectContaining({ type: 'stone', side: 'n', x: 70, y: 29 })])
    expect(grid.trees).toEqual([
      { type: 'fruit', x: 30, y: 20, fruit: 'apple' },
      { type: 'cedar', x: 10, y: 20 },
      { type: 'flowers', x: 12, y: 50, color: 'red' },
      { type: 'flowers', x: 14, y: 50, color: 'pink' },
      { type: 'weeds', x: 16, y: 50 },
    ])
  })

  // A shared copy loses the hidden map: the pixels alone give the same terrain and paths.
  it('reads an export by its pixels', () => {
    const fromMap = importHappyIsland(map)
    const fromPixels = importHappyPicture(picture)
    if (!('grid' in fromMap) || !fromPixels || !('grid' in fromPixels)) throw new Error('not imported')
    const cell = ({ levels, shapes, water, island, beach, rocks, floors, floorShapes }: typeof fromMap.grid, i: number) =>
      [levels[i], shapes[i], water[i], island[i], beach[i], rocks[i], floors[i], floorShapes[i]].join()
    let same = 0
    for (let i = 0; i < GRID_WIDTH * GRID_HEIGHT; i++) if (cell(fromMap.grid, i) === cell(fromPixels.grid, i)) same++
    expect(same).toBeGreaterThan(GRID_WIDTH * GRID_HEIGHT * 0.99)
    expect(importHappyPicture({ width: 1920, height: 1080, data: new Uint8Array(1920 * 1080 * 4) })).toBeUndefined()
    expect(importHappyPicture({ width: 1348, height: 1102, data: new Uint8Array(1348 * 1102 * 4).fill(255) })).toBeUndefined()
  }, 20000)

  // A crop at another shape that cuts the first acre line and the top of the map.
  it('finds the map on a cropped export', () => {
    const { frame } = happyMatch(picture)!
    const found = happyMatch(crop(picture, 270, 110, 876, 937))?.frame
    if (!found) throw new Error('not found')
    expect(Math.abs(found.x + 270 - frame.x)).toBeLessThan(1)
    expect(Math.abs(found.y + 110 - frame.y)).toBeLessThan(1)
    expect(Math.abs(found.pitch - frame.pitch)).toBeLessThan(0.02)
  }, 20000)

  // The game colours differ a little from those of the export: a cropped screenshot goes to the screenshot import.
  it('leaves a cropped game screenshot', () => {
    for (const name of ['01.jpg', '27.jpg']) expect(happyMatch(crop(readCapture(name), 256, 0, 832, 720))).toBeUndefined()
  }, 20000)

  // Capture 49, a real picture without its map: RGB, blurred colours, many drawings of objects.
  it('reads a shared picture by its pixels', () => {
    const result = importHappyPicture(readShared('49.png'))
    if (!result || !('grid' in result)) throw new Error('not imported')
    const { grid } = result
    const count = (f: (i: number) => boolean) => Array.from({ length: GRID_WIDTH * GRID_HEIGHT }, (_, i) => i).filter(f).length
    for (let level = 0; level <= 2; level++) expect(count((i) => grid.island[i] === 5 && grid.levels[i] === level)).toBeGreaterThan(300)
    expect(count((i) => grid.water[i] !== 0)).toBeGreaterThan(300)
    expect(count((i) => grid.island[i] !== 5 && grid.beach[i] !== 0)).toBeGreaterThan(300)
    expect(count((i) => grid.floors[i] !== Floor.None)).toBeGreaterThan(500)
  })

  // Capture 50, a picture cropped by a tester at another shape, the top of the map cut, its alpha all opaque.
  it('reads a cropped shared picture', () => {
    const shared = readShared('50.png')
    const frame = happyMatch(shared)?.frame
    if (!frame) throw new Error('not found')
    expect(Math.abs(frame.x - 86)).toBeLessThan(1)
    expect(Math.abs(frame.y + 8.7)).toBeLessThan(1)
    expect(Math.abs(frame.pitch - 9.38)).toBeLessThan(0.02)
    const result = importHappyPicture(shared)
    if (!result || !('grid' in result)) throw new Error('not imported')
    const { grid } = result
    const count = (f: (i: number) => boolean) => Array.from({ length: GRID_WIDTH * GRID_HEIGHT }, (_, i) => i).filter(f).length
    for (let level = 0; level <= 2; level++) expect(count((i) => grid.island[i] === 5 && grid.levels[i] === level)).toBeGreaterThan(300)
    expect(count((i) => grid.water[i] !== 0)).toBeGreaterThan(300)
    expect(count((i) => grid.island[i] !== 5 && grid.beach[i] !== 0)).toBeGreaterThan(300)
    expect(count((i) => grid.floors[i] !== Floor.None)).toBeGreaterThan(500)
  }, 20000)
})
