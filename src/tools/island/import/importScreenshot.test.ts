/// <reference types="node" />
import { readdirSync } from 'node:fs'
import type jpeg from 'jpeg-js'
import { beforeAll, describe, expect, it } from 'vitest'
import { Cover, Floor, type Grid, GRID_WIDTH, Shape, Water } from '@/tools/island/terrain/grid'
import { fixShoreEdges, SIDES } from '@/tools/island/terrain/coast'
import { respectsStep } from '@/tools/island/terrain/rules'
import { isValidWater } from '@/tools/island/terrain/water'
import { findGameCoast } from './gamePieces'
import { importScreenshot } from './importScreenshot'
import { findFrame, Paint, paintOf } from './picture'
import { CAPTURES, crop, hasCaptures, readCapture } from './testCaptures'

const imports = new Map<string, Grid>()

function load(name: string, edit?: (picture: jpeg.UintArrRet) => void) {
  const cached = !edit && imports.get(name)
  if (cached) return structuredClone(cached)
  const picture = readCapture(name)
  edit?.(picture)
  const result = importScreenshot(picture)
  if (!('grid' in result)) throw new Error('not imported')
  if (!edit) imports.set(name, structuredClone(result.grid))
  return result.grid
}

describe.skipIf(!hasCaptures)('importScreenshot', () => {
  let grid: Grid
  let types: string[]
  beforeAll(() => {
    grid = load('27.jpg')
    types = grid.buildings.map((b) => b.type)
  })

  it('refuses a picture without a map', () => {
    expect(importScreenshot({ width: 400, height: 400, data: new Uint8Array(400 * 400 * 4) })).toEqual({ error: 'shape' })
  })

  // The map moves with the crop; a crop that cuts lines and land still finds it.
  it('finds the map on a cropped screenshot', () => {
    const full = readCapture('27.jpg')
    const frame = findFrame(full)!
    for (const [x, y, width, height] of [[200, 60, 900, 600], [256, 72, 832, 612]]) {
      const found = findFrame(crop(full, x, y, width, height))!
      expect(Math.abs(found.x + x - frame.x)).toBeLessThan(1)
      expect(Math.abs(found.y + y - frame.y)).toBeLessThan(1)
      expect(Math.abs(found.pitch - frame.pitch)).toBeLessThan(0.02)
    }
    const whole = importScreenshot(crop(full, 200, 60, 900, 600))
    if (!('grid' in whole)) throw new Error('not imported')
    let same = 0
    for (let i = 0; i < grid.levels.length; i++) if (whole.grid.levels[i] === grid.levels[i] && whole.grid.water[i] === grid.water[i]) same++
    expect(same).toBeGreaterThan(grid.levels.length * 0.99)
  })

  it('finds the river mouths', () => {
    expect(grid.mouths).toEqual([
      { side: 'W', acre: 2, variant: 'W00' },
      { side: 'S', acre: 4, variant: 'S00' },
    ])
  })

  it('finds the shape of each river mouth', () => {
    for (const [name, first, second] of [['03', 'W01', 'S01'], ['13', 'W00', 'S02'], ['34', 'E01', 'S00'], ['37', 'E00', 'S00']]) {
      const mouths = load(`${name}.jpg`).mouths.toSorted((a, b) => Number(a.side === 'S') - Number(b.side === 'S'))
      expect([name, ...mouths.map((m) => m.variant)]).toEqual([name, first, second])
    }
  }, 30000)

  it('finds the buildings', () => {
    expect(types.filter((t) => t === 'villagerHouse')).toHaveLength(10)
    for (const t of ['museum', 'nookShop', 'ableSisters', 'campsite', 'residentServices', 'airport']) expect(types).toContain(t)
    expect(types.some((t) => t.startsWith('hotelPier'))).toBe(true)
    const rs = grid.buildings.find((b) => b.type === 'residentServices')!
    expect([rs.x, rs.y]).toEqual([53, 51])
  })

  // Measured in game: Able Sisters sits one row above the middle of its 3 rows.
  it('centres the icon of Able Sisters on its 4 rows', () => {
    const able = grid.buildings.find((b) => b.type === 'ableSisters')!
    expect([able.x, able.y]).toEqual([100, 79])
  })

  // The ground under a building comes from the cells right around its icon.
  it('lays a building on the beach when sand surrounds its icon', () => {
    const ground = (types: string[], buildings = grid.buildings, g = grid) =>
      buildings.filter((b) => types.includes(b.type)).map((b) => [b.x, b.y, g.island[b.y * GRID_WIDTH + b.x] === Cover.None] as const)
    expect(ground(['villagerHouse']).filter(([x, y]) => y === 85 && x >= 84)).toEqual([
      [84, 85, true],
      [91, 85, true],
    ])
    for (const x of [84, 85, 86, 87, 88]) expect(grid.beach[87 * GRID_WIDTH + x]).toBe(Cover.Full)
    expect(ground(['ableSisters'])).toEqual([[100, 79, true]])
    const map37 = load('37.jpg')
    expect(ground(['ableSisters'], map37.buildings, map37)[0][2]).toBe(false)
  })

  // The airport has one place in its acre and stands on rock.
  it('lays the airport on its rock, at its place in the acre', () => {
    const airport = grid.buildings.find((b) => b.type === 'airport')!
    expect([airport.x % 16, airport.y]).toEqual([11, 83])
    expect(grid.rocks[(airport.y + 5) * GRID_WIDTH + airport.x + 5]).toBe(Cover.Full)
    expect(grid.beach[(airport.y + 5) * GRID_WIDTH + airport.x + 5]).toBe(Cover.None)
    expect(grid.rocks[(airport.y + 1) * GRID_WIDTH + airport.x + 2]).toBe(Cover.NE)
    // Capture 13: the pin hides the rock above the airport.
    const map13 = load('13.jpg')
    expect(map13.island[83 * GRID_WIDTH + 47]).toBe(Cover.None)
  })

  it('finds the pier without the hotel from its bar', () => {
    const map45 = load('45.jpg')
    expect(map45.buildings.find((b) => b.type.startsWith('hotelPier'))).toEqual({ type: 'hotelPierWest', x: -12, y: 76 })
    expect(map45.floors[85 * GRID_WIDTH + 3]).toBe(Floor.None)
    // Capture 35: squares of path in a pond, with no grass around, stay paths.
    const map35 = load('35.jpg')
    expect(map35.floors[57 * GRID_WIDTH + 39]).not.toBe(Floor.None)
    expect(map35.buildings.filter((b) => b.type.startsWith('hotelPier'))).toEqual([{ type: 'hotelPierWest', x: -12, y: 76 }])
  })

  it('keeps Nook shop and Able Sisters on one row when their icons are', () => {
    const { buildings } = load('14.jpg')
    const y = (type: string) => buildings.find((b) => b.type === type)!.y
    expect(y('ableSisters')).toBe(y('nookShop'))
  })

  const typesOf = (capture: string) => load(`${capture}.jpg`).buildings.map((b) => b.type)

  it('finds Resident Services, and the tent an island starts with', () => {
    expect(typesOf('02')).toContain('residentServices')
    const types03 = typesOf('03')
    expect(types03).toContain('residentServices')
    expect(types03).not.toContain('campsite')
  })

  it('guesses the path under the pin', () => {
    const { floors, island } = load('23.jpg')
    for (let y = 58; y <= 65; y++) {
      for (let x = 34; x <= 38; x++) expect([x, y, island[y * GRID_WIDTH + x], floors[y * GRID_WIDTH + x]]).toEqual([x, y, Cover.Full, Floor.Dirt])
    }
  })

  it('reads the icons under the pin, and two icons that touch', () => {
    const buildings45 = load('45.jpg').buildings
    expect(buildings45.filter((b) => ['ableSisters', 'nookShop'].includes(b.type))).toEqual([
      { type: 'ableSisters', x: 28, y: 61 },
      { type: 'nookShop', x: 34, y: 61 },
    ])
    expect(typesOf('41')).toContain('campsite')
    const types35 = typesOf('35')
    expect(types35.filter((t) => t === 'ableSisters')).toHaveLength(1)
    expect(types35).toContain('museum')
  })

  it('finds the bridges and the inclines', () => {
    expect(grid.bridges).toHaveLength(5)
    expect(grid.inclines.map(({ side, x, y }) => [side, x, y])).toEqual([
      ['e', 77, 18],
      ['n', 63, 20],
      ['e', 81, 24],
      ['w', 6, 53],
    ])
  })

  it('reads the length of a bridge on the solid part of its bar', () => {
    const bridges = (name: string) => load(name).bridges.map(({ axis, length, u, v }) => [axis, length, u, v])
    expect(bridges('45.jpg')).toEqual([
      ['ew', 4, 21, 34],
      ['ew', 4, 37, 34],
      ['ew', 4, 21, 46],
      ['ew', 4, 37, 46],
      ['ns', 4, 51, 30],
      ['ns', 4, 51, 65],
      ['ew', 4, 21, 79],
      ['ew', 4, 85, 79],
    ])
    expect(bridges('28.jpg')).toEqual([
      ['nwse', 5, 106, 46],
      ['nesw', 4, 20, 83],
      ['ew', 5, 87, 50],
      ['nwse', 3, 116, -40],
      ['ew', 5, 68, 77],
    ])
    // A dash of an acre line cuts the bar in two.
    expect(bridges('04.jpg')).toContainEqual(['ew', 4, 44, 52])
    // The line between the rocks and the beach of the north shore is no bridge.
    expect(bridges('12.jpg')).toEqual([['ns', 4, 42, 81]])
  })

  it('ends a patch of path at an incline', () => {
    const map45 = load('45.jpg')
    expect(map45.inclines.map(({ side, x, y }) => [side, x, y])).toEqual(expect.arrayContaining([['n', 18, 38], ['n', 44, 38]]))
    expect(map45.levels[30 * GRID_WIDTH + 44]).toBe(1)
    expect(map45.levels[43 * GRID_WIDTH + 50]).toBe(0)
  })

  it('changes the level of a river where its two banks change', () => {
    const river = (g: typeof grid, x: number, y: number) => (g.water[y * GRID_WIDTH + x] === Water.Full ? g.levels[y * GRID_WIDTH + x] : -1)
    const map28 = load('28.jpg')
    for (const y of [37, 38, 39, 40]) expect([river(map28, 21, y), river(map28, 22, y)]).toEqual([0, 1])
    const map34 = load('34.jpg')
    expect([river(map34, 87, 56), river(map34, 87, 57)]).toEqual([0, 1])
    const map12 = load('12.jpg')
    for (let x = 68; x <= 78; x++) expect([27, 28, 31, 32].map((y) => river(map12, x, y))).toEqual([2, 1, 1, 0])
  })

  it('repairs the level of a river before the coast pieces', () => {
    const map28 = load('28.jpg')
    for (const [x, y] of [[45, 28], [45, 29], [92, 22], [92, 23]]) expect(map28.water[y * GRID_WIDTH + x]).toBe(Water.Full)
  })

  // Tested in game: x105 y18 can be walked on, x106 y25 cannot. The map draws both rocks alike.
  it('finds the tall rock from the pieces of the game', () => {
    const map28 = load('28.jpg')
    expect(findGameCoast(map28).layout).toBe('23')
    expect([[105, 18], [106, 25]].map(([x, y]) => map28.tallRocks[y * GRID_WIDTH + x])).toEqual([Cover.None, Cover.Full])
    expect(findGameCoast(load('34.jpg')).layout).toBe('34')
    expect(findGameCoast(load('45.jpg')).layout).toBe('06')
  })

  it('finds the rock slope down to the sand from the pieces of the game', () => {
    const map28 = load('28.jpg')
    const slope = (x: number, y: number) => map28.rockSlopes[y * GRID_WIDTH + x]
    expect([[102, 14], [104, 14], [101, 15]].map(([x, y]) => slope(x, y))).toEqual([Cover.Full, Cover.Full, Cover.Full])
    // Sand only on a diagonal cell, the slope a triangle.
    expect([[106, 17], [105, 18]].map(([x, y]) => slope(x, y))).toEqual([Cover.NW, Cover.NW])
    expect([[104, 15], [98, 14], [107, 12], [101, 13]].map(([x, y]) => slope(x, y))).toEqual([0, 0, 0, 0])
  })

  // The game draws the water a little to the south-east of the grid lines: these corners read as full or as dry.
  it('reads the corners of the water', () => {
    const map34 = load('34.jpg')
    const water = [[90, 21], [89, 26], [51, 18], [25, 36], [62, 27]].map(([x, y]) => map34.water[y * GRID_WIDTH + x])
    expect(water).toEqual([Water.NW, Water.NW, Water.SE, Water.SE, Water.NE])
  })

  it('puts a building on the level of the ground in front of it', () => {
    const levels = (g: typeof grid, cells: number[][]) => cells.map(([x, y]) => g.levels[y * GRID_WIDTH + x])
    // Campsite, museum and 2 houses.
    expect(levels(load('34.jpg'), [[24, 20], [72, 20], [42, 23], [63, 36]])).toEqual([2, 1, 1, 0])
    // Museum, campsite and Nook shop.
    expect(levels(load('28.jpg'), [[55, 14], [90, 14], [51, 37]])).toEqual([2, 2, 0])
  })

  const inclinesOf = (g: typeof grid) => g.inclines.map(({ side, x, y }) => [side, x, y])

  it('keeps the sand between the beach houses of capture 36 without an incline', () => {
    const map36 = load('36.jpg', (picture) => {
      // Browser-decoded JPEG pixels: the yellow house blends into the colour of steps, unlike jpeg-js.
      picture.data.set([247, 209, 110], (546 * picture.width + 444) * 4)
      picture.data.set([248, 228, 141], (547 * picture.width + 442) * 4)
    })
    expect(map36.inclines).toEqual([])
    for (let y = 85; y <= 88; y++) {
      for (let x = 15; x <= 16; x++) {
        const i = y * GRID_WIDTH + x
        expect([map36.island[i], map36.beach[i], map36.levels[i]]).toEqual([Cover.None, Cover.Full, 0])
      }
    }
  })

  it('ignores the same house artefacts when grass replaces the sand', () => {
    const map36 = load('36.jpg', (picture) => {
      picture.data.set([247, 209, 110], (546 * picture.width + 444) * 4)
      picture.data.set([248, 228, 141], (547 * picture.width + 442) * 4)
      const frame = findFrame(picture)!
      for (let y = Math.ceil(frame.y + 84 * frame.pitch); y < frame.y + 90 * frame.pitch; y++) {
        for (let x = Math.ceil(frame.x + 14 * frame.pitch); x < frame.x + 18 * frame.pitch; x++) {
          const i = (y * picture.width + x) * 4
          if (paintOf(picture.data[i], picture.data[i + 1], picture.data[i + 2]) === Paint.Sand) picture.data.set([68, 124, 64], i)
        }
      }
    })
    expect(map36.inclines).toEqual([])
    for (let y = 85; y <= 88; y++) expect(map36.levels[y * GRID_WIDTH + 15]).toBe(0)
  })

  it('does not read the beach house of capture 18 as an incline', () => {
    expect(inclinesOf(load('18.jpg'))).toEqual([
      ['n', 85, 60], ['n', 19, 69], ['n', 26, 69], ['n', 59, 75],
    ])
  })

  it('rejects steps outside the icon but inside the Resident Services plaza', () => {
    const edited = load('27.jpg', (picture) => {
      const frame = findFrame(picture)!
      for (let y = Math.ceil(frame.y + 57 * frame.pitch); y < frame.y + 61 * frame.pitch; y++) {
        for (let x = Math.ceil(frame.x + 53 * frame.pitch); x < frame.x + 55 * frame.pitch; x++) {
          picture.data.set([240, 219, 157], (y * picture.width + x) * 4)
        }
      }
    })
    expect(inclinesOf(edited)).toEqual(inclinesOf(grid))
    expect(edited.levels[60 * GRID_WIDTH + 53]).toBe(grid.levels[60 * GRID_WIDTH + 53])
  })

  it.each([
    ['04.jpg', 'n', 78, 26],
    ['08.jpg', 'w', 85, 55],
    ['42.jpg', 'w', 22, 69],
  ] as const)('keeps the incline partly hidden by an icon on capture %s', (name, side, x, y) => {
    expect(inclinesOf(load(name))).toContainEqual([side, x, y])
  })

  it('does not turn a fragment below the pin of capture 01 into an incline', () => {
    expect(inclinesOf(load('01.jpg'))).toEqual([
      ['e', 20, 38], ['s', 60, 60], ['s', 69, 60], ['s', 76, 77],
    ])
  })

  it('finds an incline whose steps follow the cells', () => {
    expect(inclinesOf(load('41.jpg'))).toEqual([['n', 71, 28], ['n', 27, 31], ['n', 82, 45]])
    expect(inclinesOf(load('21.jpg'))).toEqual([['n', 58, 18], ['e', 52, 25], ['n', 91, 66]])
    // Two inclines in line, one cell apart, stay two.
    expect(inclinesOf(load('04.jpg'))).toHaveLength(10)
  })

  it('puts the two ends of an incline on two levels', () => {
    const map14 = load('14.jpg')
    const level = (x: number, y: number) => map14.levels[y * GRID_WIDTH + x]
    expect(inclinesOf(map14)).toEqual(expect.arrayContaining([['n', 52, 28], ['n', 69, 45], ['n', 69, 50]]))
    // The grass around both plazas shows one level: the incline between them tells that the north one is higher.
    expect([level(48, 24), level(48, 36)]).toEqual([2, 1])
    // Two inclines in line: the path climbs twice. The house on the top path, under its icon, follows.
    expect([level(73, 55), level(60, 47), level(60, 43), level(62, 39)]).toEqual([0, 1, 2, 2])
  })

  it('leaves valid water only', () => {
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) if (grid.water[y * GRID_WIDTH + x]) expect(isValidWater(grid, x, y)).toBe(true)
    }
  })

  // The map shows one colour for every path and hides the ground under it.
  it('puts each patch of path on one level', () => {
    for (const [x0, x1, y0, y1] of [
      [53, 60, 20, 27],
      [29, 39, 45, 52],
    ]) {
      const levels = new Set<number>()
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = y * GRID_WIDTH + x
          if (grid.floors[i] !== Floor.None && grid.floorShapes[i] === Shape.Full) levels.add(grid.levels[i])
        }
      }
      expect(levels.size).toBe(1)
    }
  })

  it('lays a rock on the beach it hides, with no speck of sand around rocks', () => {
    const at = (x: number, y: number) => y * GRID_WIDTH + x
    // Half on the beach, half on the ocean.
    expect(grid.beach[at(8, 68)]).toBe(Cover.Full)
    expect(grid.rocks[at(8, 68)]).toBe(Cover.Full)
    expect(grid.beach[at(4, 67)]).toBe(Cover.None)
    // The light outline of a rock read as sand.
    for (const [x, y] of [[3, 66], [82, 11], [86, 11], [104, 9], [105, 8], [107, 7]]) expect(grid.beach[at(x, y)]).toBe(Cover.None)
  })

  it('lays the rock of the game piece, except on the rock of the airport', () => {
    const map28 = load('28.jpg')
    const at = (x: number, y: number) => map28.rocks[y * GRID_WIDTH + x]
    expect([at(107, 7), at(104, 9), at(5, 12), at(86, 11)]).toEqual([Cover.SE, Cover.Full, Cover.NE, Cover.None])
    const airport = map28.buildings.find((b) => b.type === 'airport')!
    expect(at(airport.x, airport.y + 2)).toBe(Cover.None)
  })

  it('stops the sand where the sea of the game starts on the west edges', () => {
    const at = (x: number, y: number) => y * GRID_WIDTH + x
    // The two turns of the beach, one cell short of the map.
    expect(grid.beach[at(6, 58)]).toBe(Cover.Full)
    expect(grid.beach[at(6, 60)]).toBe(Cover.None)
    expect(grid.beach[at(6, 61)]).toBe(Cover.None)
    expect(grid.beach[at(7, 60)]).toBe(Cover.Full)
    expect(grid.beach[at(6, 63)]).toBe(Cover.Full)
  })

  it('reads no sand where the capture shows a thin strip of it', () => {
    const at = (x: number, y: number) => y * GRID_WIDTH + x
    // About 0.2 cell of sand on the capture.
    for (const [x, y] of [[20, 95], [21, 95], [22, 95], [71, 6]]) expect(grid.beach[at(x, y)]).toBe(Cover.None)
  })

  it('keeps the grass along the south beach', () => {
    for (const x of [33, 35, 39, 52, 56]) expect(grid.island[82 * GRID_WIDTH + x]).toBe(Cover.Full)
  })

  it('finds the map where the game moved it', () => {
    // Higher with a Dream Address, also to the right with 3 columns of residents.
    for (const [name, x, y] of [
      ['27.jpg', 354.2, 117.5],
      ['13.jpg', 354.2, 90.8],
      ['43.jpg', 399.5, 90.9],
    ] as const) {
      const frame = findFrame(readCapture(name))!
      expect(frame.x).toBeCloseTo(x, 0)
      expect(frame.y).toBeCloseTo(y, 0)
    }
    const moved = load('13.jpg')
    expect(moved.mouths).toHaveLength(2)
    // The banner with the name of the island hides the top rows.
    expect(moved.island.slice(0, 2 * GRID_WIDTH).every((c) => c === Cover.None)).toBe(true)
  })

  it('reads the level 3', () => {
    const high = load('28.jpg')
    expect(high.levels[78 * GRID_WIDTH + 89]).toBe(3)
    expect(grid.levels[78 * GRID_WIDTH + 89]).toBeLessThan(3)
  })

  it('rounds the whole shore, so that the first stroke changes nothing near the mouths', () => {
    const high = load('28.jpg')
    const island = [...high.island]
    const beach = [...high.beach]
    fixShoreEdges(high)
    expect([...high.island]).toEqual(island)
    expect([...high.beach]).toEqual(beach)
  })

  it('lays the peninsula and the secret beach as coast pieces', () => {
    const pieces = (g: typeof grid) => g.coastPieces.map(({ kind, side, acre, variant }) => [kind, `${side}${acre}`, variant])
    expect(pieces(grid)).toEqual([
      ['peninsula', 'W3', 1],
      ['secretBeach', 'N4', 2],
    ])
    // The campsite icon hides the neck of the peninsula: the grass beyond it stays, and the campsite stands on it.
    const map30 = load('30.jpg')
    expect(pieces(map30)[0]).toEqual(['peninsula', 'W3', 0])
    const camp = map30.buildings.find((b) => b.type === 'campsite')!
    expect(map30.island[camp.y * GRID_WIDTH + camp.x]).toBe(Cover.Full)
    // Capture 12 has the N00 beach in A2, with a level 2 cliff behind its rocks.
    expect(pieces(load('12.jpg'))[1]).toEqual(['secretBeach', 'N1', 0])
  })

  it('leaves a few ground pixels alone in the sea as sea', () => {
    // The blend of the yellow bar at the top of the screen with the sea, as a browser decodes it, reads as Path.
    const specked = load('27.jpg', (picture) => {
      for (let y = 118; y < 124; y++) {
        for (let x = 786; x < 797; x++) picture.data.set([181, 183, 99], (y * picture.width + x) * 4)
      }
    })
    expect(specked.island[81]).toBe(Cover.None)
    expect(specked.island[82]).toBe(Cover.None)
  })

  // A level 1 ledge between level 2 and the river.
  it('leaves no step of 2 levels', () => {
    const names = readdirSync(CAPTURES).filter((name) => name.endsWith('.jpg'))
    for (const name of names) {
      const g = load(name)
      const broken: string[] = []
      for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) if (!respectsStep(g, x, y)) broken.push(`${x},${y}`)
      expect(broken, name).toEqual([])
    }
    const high = load('28.jpg')
    for (const [x, y] of [[86, 75], [87, 75], [86, 76]]) expect(high.levels[y * GRID_WIDTH + x]).toBe(1)
  }, 60_000)

  it('ends the grass in the north on one straight row, with no hole in its corners', () => {
    const map44 = load('44.jpg')
    expect([...map44.island.subarray(0, 13 * GRID_WIDTH)].every((cover) => cover === Cover.None)).toBe(true)
    const map43 = load('43.jpg')
    for (let x = 70; x <= 78; x++) expect(map43.island[13 * GRID_WIDTH + x]).toBe(Cover.Full)
    const map35 = load('35.jpg')
    for (const [x, y] of [[13, 13], [14, 13], [13, 14]]) {
      const i = y * GRID_WIDTH + x
      const covers = [map35.island[i], map35.rocks[i], map35.beach[i]] as Cover[]
      expect(SIDES[Cover.None].map((_, k) => covers.some((cover) => SIDES[cover][k]))).toEqual([true, true, true, true])
    }
  })
})
