import { describe, expect, it } from 'vitest'
import { applyTool, squareBrush } from './brush'
import {
  buildingAt,
  buildingOrigin,
  buildingRefusal,
  canPlaceBuilding,
  isLocked,
  mirrorOf,
  moveBuilding,
  placeBuilding,
  placedCount,
  protectedBuildingLevel,
} from './buildings'
import { stampIsland, stampShore } from './coast'
import { Cover, Floor, Shape, Water, createGrid } from './grid'
import { createHistory, record, snapshot, undo } from './history'
import { stampFloor } from './floor'
import { stampWater } from './water'

describe('buildings', () => {
  it('centres the 7×4 Nook shop on the pointer', () => {
    const grid = createGrid()
    // Odd width: the column under the pointer is the middle one. Even height: the nearest line.
    expect(buildingOrigin(grid, 'nookShop', 20.3, 30.4)).toEqual([17, 28])
    expect(buildingOrigin(grid, 'nookShop', 20.3, 30.6)).toEqual([17, 29])
  })

  it('keeps the footprint inside the grid', () => {
    const grid = createGrid()
    expect(buildingOrigin(grid, 'nookShop', 0.5, 0.5)).toEqual([0, 0])
    expect(buildingOrigin(grid, 'nookShop', 111.5, 95.5)).toEqual([105, 92])
  })

  it('moves the Nook shop when it is placed again', () => {
    const grid = createGrid()
    placeBuilding(grid, 'nookShop', 10, 10)
    placeBuilding(grid, 'nookShop', 40, 20)
    expect(grid.buildings).toEqual([{ type: 'nookShop', x: 40, y: 20 }])
  })

  // The 7×4 footprint at (1, 1) of a 9×6 grid covers x 1..7, y 1..4.
  describe('needs flat, dry land', () => {
    const at = (x: number, y: number) => y * 9 + x

    it('accepts flat land at any level', () => {
      const grid = createGrid(9, 6)
      grid.levels.fill(2)
      expect(canPlaceBuilding(grid, 'nookShop', 1, 1)).toBe(true)
    })

    it('refuses two levels under the footprint', () => {
      const grid = createGrid(9, 6)
      grid.levels[at(7, 4)] = 1
      expect(canPlaceBuilding(grid, 'nookShop', 1, 1)).toBe(false)
      // The cell just outside does not count.
      expect(canPlaceBuilding(grid, 'nookShop', 0, 0)).toBe(true)
    })

    it('refuses a cliff corner', () => {
      const grid = createGrid(9, 6)
      grid.levels[at(4, 2)] = 1
      grid.shapes[at(4, 2)] = Shape.NW
      expect(canPlaceBuilding(grid, 'nookShop', 1, 1)).toBe(false)
    })

    it('refuses water, even a corner', () => {
      const grid = createGrid(9, 6)
      grid.water[at(1, 1)] = Water.SE
      expect(canPlaceBuilding(grid, 'nookShop', 1, 1)).toBe(false)
    })

    it('keeps the building where it was on a refused spot', () => {
      const grid = createGrid(9, 6)
      placeBuilding(grid, 'nookShop', 0, 0)
      grid.water[at(7, 4)] = Water.Full
      placeBuilding(grid, 'nookShop', 1, 1)
      expect(grid.buildings).toEqual([{ type: 'nookShop', x: 0, y: 0 }])
    })
  })

  describe('buildings leave at least one cell between footprints', () => {
    it('refuses a footprint over another building', () => {
      const grid = createGrid()
      placeBuilding(grid, 'nookShop', 10, 10)
      placeBuilding(grid, 'museum', 16, 13)
      expect(grid.buildings).toEqual([{ type: 'nookShop', x: 10, y: 10 }])
    })

    it.each([
      [17, 10, 18, 10],
      [10, 14, 10, 15],
      [17, 14, 18, 15],
    ])('refuses contact at (%i, %i) and allows a gap at (%i, %i)', (x, y, gapX, gapY) => {
      const grid = createGrid()
      placeBuilding(grid, 'nookShop', 10, 10)
      expect(canPlaceBuilding(grid, 'museum', x, y)).toBe(false)
      expect(canPlaceBuilding(grid, 'museum', gapX, gapY)).toBe(true)
    })

    it('lets a unique building move onto its own footprint', () => {
      const grid = createGrid()
      placeBuilding(grid, 'nookShop', 10, 10)
      placeBuilding(grid, 'nookShop', 11, 10)
      expect(grid.buildings).toEqual([{ type: 'nookShop', x: 11, y: 10 }])
    })

    it('ignores the dragged building', () => {
      const grid = createGrid()
      placeBuilding(grid, 'nookShop', 10, 10)
      moveBuilding(grid, 0, 11, 10)
      expect(canPlaceBuilding(grid, 'nookShop', 11, 10, 0)).toBe(true)
      expect(canPlaceBuilding(grid, 'nookShop', 11, 10)).toBe(false)
    })
  })

  describe.each(['nookShop', 'museum'] as const)('B5: the row in front of %s stays clear', (type) => {
    const at = (x: number, y: number) => y * 12 + x

    it('refuses water or uneven ground in the row outside the footprint', () => {
      const grid = createGrid(12, 8)
      const front = at(8, 5)
      grid.water[front] = Water.Full
      expect(canPlaceBuilding(grid, type, 2, 1)).toBe(false)
      grid.water[front] = Water.Dry
      grid.levels[front] = 1
      expect(canPlaceBuilding(grid, type, 2, 1)).toBe(false)
      grid.levels[front] = 0
      grid.water[at(8, 6)] = Water.Full
      expect(canPlaceBuilding(grid, type, 2, 1)).toBe(true)
    })

    it('protects the footprint and the row in front while letting paths and nearby edits through', () => {
      const grid = createGrid(12, 8)
      const brush = squareBrush(3, false)
      placeBuilding(grid, type, 2, 1)
      stampFloor(grid, 3, 5, squareBrush(1, false), Floor.Stone)
      applyTool(grid, 3, 5, 'brush', 1, brush)
      expect([4, 5, 6].map((y) => grid.levels[at(3, y)])).toEqual([0, 0, 1])
      expect(grid.floors[at(3, 5)]).toBe(Floor.Stone)
      applyTool(grid, 3, 6, 'eraser', 1, squareBrush(1, false))
      stampWater(grid, 3, 5, brush, true)
      expect([4, 5, 6].map((y) => grid.water[at(3, y)])).toEqual([Water.Dry, Water.Dry, Water.Full])
      expect(grid.floors[at(3, 5)]).toBe(Floor.Stone)
    })

    it('keeps the row at the building level when erasing cliffs', () => {
      const grid = createGrid(12, 8)
      grid.levels.fill(1)
      placeBuilding(grid, type, 2, 1)
      applyTool(grid, 3, 5, 'eraser', 1, squareBrush(3, false))
      expect([4, 5, 6].map((y) => grid.levels[at(3, y)])).toEqual([1, 1, 0])
    })
  })

  it('adds houses up to their limit', () => {
    const grid = createGrid()
    for (let i = 0; i < 9; i++) placeBuilding(grid, 'playerHouse', 10 * i, 0)
    expect(grid.buildings.filter((b) => b.type === 'playerHouse')).toHaveLength(8)
    for (let i = 0; i < 11; i++) placeBuilding(grid, 'villagerHouse', 10 * i, 20)
    expect(grid.buildings.filter((b) => b.type === 'villagerHouse')).toHaveLength(10)
  })

  it('counts the placed buildings of a group', () => {
    const grid = createGrid()
    placeBuilding(grid, 'playerTent', 0, 0)
    placeBuilding(grid, 'playerHouse', 10, 0)
    placeBuilding(grid, 'villagerHouse', 20, 0)
    expect(placedCount(grid.buildings, 'playerHouseSmall')).toBe(2)
    expect(placedCount(grid.buildings, 'villagerHouse')).toBe(1)
    expect(placedCount(grid.buildings, 'museum')).toBe(0)
  })

  it('shares the player house limit between the tent and every house size', () => {
    const grid = createGrid()
    for (let i = 0; i < 2; i++) placeBuilding(grid, 'playerTent', 10 * i, 40)
    placeBuilding(grid, 'playerHouseTiny', 0, 60)
    for (let i = 0; i < 4; i++) placeBuilding(grid, 'playerHouseSmall', 10 * i, 0)
    for (let i = 0; i < 5; i++) placeBuilding(grid, 'playerHouse', 10 * i, 20)
    expect(grid.buildings.filter((b) => b.type === 'playerTent')).toHaveLength(2)
    expect(grid.buildings.filter((b) => b.type === 'playerHouseTiny')).toHaveLength(1)
    expect(grid.buildings.filter((b) => b.type === 'playerHouseSmall')).toHaveLength(4)
    expect(grid.buildings.filter((b) => b.type === 'playerHouse')).toHaveLength(1)
  })

  it('finds the building under a cell', () => {
    const grid = createGrid()
    placeBuilding(grid, 'villagerHouse', 0, 0)
    placeBuilding(grid, 'nookShop', 10, 10)
    expect(buildingAt(grid, 10, 10)).toBe(1)
    expect(buildingAt(grid, 16, 13)).toBe(1)
    expect(buildingAt(grid, 17, 13)).toBe(-1)
    expect(buildingAt(grid, 16, 14)).toBe(-1)
  })

  it('moves a dragged building onto any spot, kept inside the grid', () => {
    const grid = createGrid(9, 6)
    placeBuilding(grid, 'nookShop', 0, 0)
    grid.water.fill(Water.Full)
    moveBuilding(grid, 0, 1, 1)
    expect(grid.buildings).toEqual([{ type: 'nookShop', x: 1, y: 1 }])
    moveBuilding(grid, 0, 5, -3)
    expect(grid.buildings).toEqual([{ type: 'nookShop', x: 2, y: 0 }])
  })

  it('moves only the dragged house', () => {
    const grid = createGrid()
    placeBuilding(grid, 'villagerHouse', 0, 0)
    placeBuilding(grid, 'villagerHouse', 10, 0)
    moveBuilding(grid, 1, 20, 20)
    expect(grid.buildings).toEqual([
      { type: 'villagerHouse', x: 0, y: 0 },
      { type: 'villagerHouse', x: 20, y: 20 },
    ])
  })

  it.each([
    ['ableSisters', 5],
    ['villagerHouse', 4],
    ['playerHouseTiny', 5],
    ['playerHouseSmall', 5],
    ['playerHouse', 5],
    ['museum', 7],
    ['campsite', 4],
    ['playerTent', 5],
  ] as const)('reserves the front row inside the footprint of %s', (type, width) => {
    const grid = createGrid(width, 4)
    const front = width * 3
    grid.floors.fill(Floor.Stone)
    grid.water[front] = Water.Full
    expect(canPlaceBuilding(grid, type, 0, 0)).toBe(false)
    grid.water[front] = Water.Dry
    grid.levels[front] = 1
    expect(canPlaceBuilding(grid, type, 0, 0)).toBe(false)
    grid.levels[front] = 0
    expect(canPlaceBuilding(grid, type, 0, 0)).toBe(true)
  })

  // The east pier: a 19×2 walkway on rows 8 and 9, the hotel platform on columns 9..14, rows 0..7.
  describe('the pier goes out over the sea', () => {
    it('leaves the grid sideways while one column stays in', () => {
      const grid = createGrid(20, 10)
      expect(buildingOrigin(grid, 'hotelPierEast', 40.5, 5)).toEqual([19, 0])
      expect(buildingOrigin(grid, 'hotelPierWest', -40.5, 5)).toEqual([-18, 0])
      expect(canPlaceBuilding(grid, 'hotelPierEast', 19, 0)).toBe(true)
      expect(canPlaceBuilding(grid, 'hotelPierEast', 20, 0)).toBe(false)
      expect(canPlaceBuilding(grid, 'hotelPierEast', 10, 1)).toBe(false)
    })

    it('stands on water and cliffs', () => {
      const grid = createGrid(20, 10)
      grid.water.fill(Water.Full)
      grid.levels[3 * 20 + 19] = 2
      expect(canPlaceBuilding(grid, 'hotelPierEast', 10, 0)).toBe(true)
    })

    it('measures the gap from the walkway and platform only', () => {
      const grid = createGrid(30, 12)
      placeBuilding(grid, 'hotelPierEast', 5, 1)
      expect(buildingAt(grid, 5, 9)).toBe(0)
      expect(buildingAt(grid, 23, 10)).toBe(0)
      expect(buildingAt(grid, 14, 1)).toBe(0)
      expect(buildingAt(grid, 5, 1)).toBe(-1)
      expect(canPlaceBuilding(grid, 'villagerHouse', 5, 4)).toBe(true)
      expect(canPlaceBuilding(grid, 'villagerHouse', 9, 4)).toBe(true)
      expect(canPlaceBuilding(grid, 'villagerHouse', 10, 4)).toBe(false)
      expect(canPlaceBuilding(grid, 'villagerHouse', 5, 5)).toBe(false)
    })

    it('keeps one pier, switching sides when the other is placed', () => {
      const grid = createGrid(20, 10)
      placeBuilding(grid, 'hotelPierEast', 10, 0)
      placeBuilding(grid, 'hotelPierWest', -10, 0)
      expect(grid.buildings).toEqual([{ type: 'hotelPierWest', x: -10, y: 0 }])
    })

    it('mirrors only the pier', () => {
      expect(mirrorOf('hotelPierEast')).toBe('hotelPierWest')
      expect(mirrorOf('hotelPierWest')).toBe('hotelPierEast')
      expect(mirrorOf('museum')).toBe('museum')
    })
  })

  // The beach holds a building, all on sand. The 7×4 Nook shop at (1, 1) of a 9×6 grid.
  describe('on the beach', () => {
    const at = (x: number, y: number) => y * 9 + x
    const beachRows = (grid: ReturnType<typeof createGrid>, from: number) => {
      for (let i = at(0, from); i < grid.island.length; i++) {
        grid.island[i] = Cover.None
        grid.beach[i] = Cover.Full
      }
    }

    it('places a building on the beach', () => {
      const grid = createGrid(9, 6)
      beachRows(grid, 0)
      expect(placeBuilding(grid, 'nookShop', 1, 1)).toBeUndefined()
    })

    it('refuses a building across grass and sand', () => {
      const grid = createGrid(9, 6)
      beachRows(grid, 3)
      expect(buildingRefusal(grid, 'nookShop', 1, 1)).toBe('mixedGround')
      beachRows(grid, 0)
      grid.island[at(1, 4)] = Cover.Full
      expect(buildingRefusal(grid, 'nookShop', 1, 1)).toBe('mixedGround')
    })

    it('refuses a building on a cell half grass, half sand', () => {
      const grid = createGrid(9, 6)
      grid.island[at(3, 2)] = Cover.NW
      grid.beach[at(3, 2)] = Cover.SE
      expect(buildingRefusal(grid, 'nookShop', 1, 1)).toBe('mixedGround')
    })

    it('lets the front row mix grass and sand', () => {
      const grid = createGrid(9, 6)
      beachRows(grid, 5)
      grid.island[at(3, 5)] = Cover.Full
      grid.beach[at(3, 5)] = Cover.None
      expect(placeBuilding(grid, 'nookShop', 1, 1)).toBeUndefined()
    })

    it('keeps a building on the beach all on sand', () => {
      const grid = createGrid(9, 6)
      beachRows(grid, 0)
      placeBuilding(grid, 'nookShop', 1, 1)
      stampIsland(grid, 3, 2, squareBrush(1, false), true)
      expect(grid.island[at(3, 2)]).toBe(Cover.None)
      expect(buildingRefusal(grid, 'nookShop', 1, 1, 0)).toBeUndefined()
    })

    it('keeps the beach under a building and its front row', () => {
      const grid = createGrid(9, 6)
      beachRows(grid, 0)
      placeBuilding(grid, 'nookShop', 1, 1)
      for (let y = 1; y <= 5; y++) stampShore(grid, 3, y, squareBrush(1, false), 'beach', false)
      stampShore(grid, 4, 3, squareBrush(1, false), 'rocks', true)
      for (let y = 1; y <= 5; y++) expect(grid.beach[at(3, y)]).toBe(Cover.Full)
      expect(grid.rocks[at(4, 3)]).toBe(Cover.None)
      expect(buildingRefusal(grid, 'nookShop', 1, 1, 0)).toBeUndefined()
    })

    it('lets the sand brush fill the sea under the rocks of a building', () => {
      const grid = createGrid(9, 6)
      beachRows(grid, 0)
      grid.buildings.push({ type: 'nookShop', x: 1, y: 1 })
      grid.beach[at(4, 2)] = Cover.None
      grid.rocks[at(4, 2)] = Cover.Full
      stampShore(grid, 4, 2, squareBrush(1, false), 'beach', true)
      expect(grid.beach[at(4, 2)]).toBe(Cover.Full)
      stampShore(grid, 4, 2, squareBrush(1, false), 'beach', false)
      expect(grid.beach[at(4, 2)]).toBe(Cover.Full)
      expect(grid.rocks[at(4, 2)]).toBe(Cover.Full)
    })

    // Tested in game: the sand next to the sea is wet.
    it('refuses a building on wet sand, outside Pro mode', () => {
      const grid = createGrid(9, 6)
      beachRows(grid, 0)
      grid.beach[at(8, 2)] = Cover.None
      expect(buildingRefusal(grid, 'nookShop', 1, 1)).toBe('wetSand')
      expect(buildingRefusal(grid, 'nookShop', 1, 1, -1, true)).toBeUndefined()
    })

    // Tested in game: a house backs onto a rock with no free cell between them, so sand lies under it.
    it('sees the wet sand without the rocks', () => {
      const grid = createGrid(9, 6)
      beachRows(grid, 0)
      grid.rocks[at(8, 2)] = Cover.Full
      expect(buildingRefusal(grid, 'nookShop', 1, 1)).toBeUndefined()
      grid.beach[at(8, 2)] = Cover.None
      expect(buildingRefusal(grid, 'nookShop', 1, 1)).toBe('wetSand')
    })

    // The sand next to the grass is a slope.
    it('refuses a building on the slope between grass and beach, in both modes', () => {
      const grid = createGrid(9, 6)
      beachRows(grid, 0)
      grid.island[at(8, 2)] = Cover.Full
      grid.beach[at(8, 2)] = Cover.None
      expect(buildingRefusal(grid, 'nookShop', 1, 1)).toBe('beachSlope')
      expect(buildingRefusal(grid, 'nookShop', 1, 1, -1, true)).toBe('beachSlope')
    })
  })

  // The airport at (1, 1) of a 12×11 grid, its walkway on rows 1 to 3 and its deck on rows 4 to 9: grass on rows
  // 0 to 5, sand on rows 6 and 7, rocks below.
  describe('the airport on the coast', () => {
    const at = (x: number, y: number) => y * 12 + x
    const coast = () => {
      const grid = createGrid(12, 11)
      for (let i = at(0, 6); i < grid.island.length; i++) {
        grid.island[i] = Cover.None
        grid.beach[i] = Cover.Full
      }
      grid.beach.fill(Cover.None, at(0, 8))
      grid.rocks.fill(Cover.Full, at(0, 8))
      return grid
    }

    it('mixes grass, sand and rocks, with the sea right in front', () => {
      const grid = coast()
      grid.rocks.fill(Cover.None, at(0, 10))
      grid.island[at(4, 5)] = Cover.NW
      grid.beach[at(4, 5)] = Cover.SE
      expect(placeBuilding(grid, 'airport', 1, 1)).toBeUndefined()
    })

    it('stands on the sea', () => {
      const grid = coast()
      grid.rocks.fill(Cover.None, at(0, 9))
      grid.rocks[at(4, 8)] = Cover.NE
      expect(placeBuilding(grid, 'airport', 1, 1)).toBeUndefined()
    })

    it('stays flat and dry', () => {
      const grid = coast()
      grid.water[at(4, 9)] = Water.Full
      expect(buildingRefusal(grid, 'airport', 1, 1)).toBe('water')
      grid.water[at(4, 9)] = Water.Dry
      grid.levels[at(4, 4)] = 1
      expect(buildingRefusal(grid, 'airport', 1, 1)).toBe('notFlat')
    })

    it('takes only its walkway and its deck', () => {
      const grid = coast()
      grid.water[at(5, 2)] = Water.Full
      grid.levels[at(8, 1)] = 1
      expect(placeBuilding(grid, 'airport', 1, 1)).toBeUndefined()
      expect([buildingAt(grid, 2, 3), buildingAt(grid, 3, 3), buildingAt(grid, 10, 9)]).toEqual([0, -1, 0])
      expect([protectedBuildingLevel(grid, 2, 2), protectedBuildingLevel(grid, 5, 2), protectedBuildingLevel(grid, 5, 10)]).toEqual([0, undefined, undefined])
      grid.buildings = []
      grid.water[at(2, 3)] = Water.Full
      expect(buildingRefusal(grid, 'airport', 1, 1)).toBe('water')
    })

    it('keeps the other buildings off the rocks', () => {
      expect(buildingRefusal(coast(), 'nookShop', 1, 4)).toBe('mixedGround')
    })
  })

  // The 7×4 Nook shop at (1, 1) of a 9×6 grid: footprint x 1..7, y 1..4, front row y 5.
  describe('names the rule a refused spot breaks', () => {
    const at = (x: number, y: number) => y * 9 + x

    it.each([
      ['offIsland', 'island', Cover.None, 2],
      ['water', 'water', Water.Full, 2],
      ['notFlat', 'levels', 1, 2],
      ['notFlat', 'shapes', Shape.NW, 2],
      ['blockedFront', 'water', Water.Full, 5],
    ] as const)('%s', (refusal, layer, value, y) => {
      const grid = createGrid(9, 6)
      grid[layer][at(3, y)] = value
      expect(buildingRefusal(grid, 'nookShop', 1, 1)).toBe(refusal)
      expect(placeBuilding(grid, 'nookShop', 1, 1)).toBe(refusal)
      expect(grid.buildings).toEqual([])
    })

    it('offIsland on rocks', () => {
      const grid = createGrid(9, 6)
      grid.island[at(3, 2)] = Cover.None
      grid.beach[at(3, 2)] = Cover.Full
      grid.rocks[at(3, 2)] = Cover.Full
      expect(buildingRefusal(grid, 'nookShop', 1, 1)).toBe('offIsland')
    })

    it('tooClose and outside', () => {
      const grid = createGrid()
      placeBuilding(grid, 'nookShop', 10, 10)
      expect(buildingRefusal(grid, 'museum', 17, 10)).toBe('tooClose')
      expect(buildingRefusal(grid, 'museum', -1, 0)).toBe('outside')
    })

    it('limit, before the spot', () => {
      const grid = createGrid()
      for (let i = 0; i < 10; i++) expect(placeBuilding(grid, 'villagerHouse', 10 * i, 20)).toBeUndefined()
      expect(placeBuilding(grid, 'villagerHouse', 10, 40)).toBe('limit')
    })
  })

  it('undoes a placement', () => {
    const grid = createGrid()
    const history = createHistory()
    const before = snapshot(grid)
    placeBuilding(grid, 'nookShop', 10, 10)
    record(history, grid, before)
    expect(undo(history, grid)).toBe(true)
    expect(grid.buildings).toEqual([])
  })
})

describe('Pro mode', () => {
  it('adds a unique building placed again, and goes past the limit of houses', () => {
    const grid = createGrid()
    placeBuilding(grid, 'museum', 10, 10, true)
    expect(placeBuilding(grid, 'museum', 30, 10, true)).toBeUndefined()
    expect(grid.buildings.filter((b) => b.type === 'museum')).toHaveLength(2)
    for (let i = 0; i < 11; i++) placeBuilding(grid, 'villagerHouse', 10 * i, 40, true)
    expect(grid.buildings.filter((b) => b.type === 'villagerHouse')).toHaveLength(11)
  })

  it('lifts the gap and the row in front, and still refuses an overlap', () => {
    const grid = createGrid()
    placeBuilding(grid, 'nookShop', 10, 10, true)
    expect(buildingRefusal(grid, 'museum', 17, 10, -1, true)).toBeUndefined()
    expect(buildingRefusal(grid, 'museum', 16, 10, -1, true)).toBe('overlap')
    expect(placeBuilding(grid, 'nookShop', 10, 14, true)).toBeUndefined()
  })

  it('still needs flat, dry land', () => {
    const grid = createGrid()
    stampWater(grid, 12, 12, squareBrush(1, false), true)
    expect(buildingRefusal(grid, 'nookShop', 10, 10, -1, true)).toBe('water')
  })

  it('locks the fixed buildings outside Pro mode only', () => {
    expect(isLocked({ type: 'airport', x: 0, y: 0 }, false)).toBe(true)
    expect(isLocked({ type: 'airport', x: 0, y: 0 }, true)).toBe(false)
    expect(isLocked({ type: 'museum', x: 0, y: 0 }, false)).toBe(false)
  })
})
