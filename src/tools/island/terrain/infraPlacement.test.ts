import { describe, expect, it } from 'vitest'
import { BRUSHES, applyTool } from './brush'
import { canPlaceBuilding, footprintParts } from './buildings'
import { stampFloor } from './floor'
import { Floor, type Grid, Water, createGrid } from './grid'
import { createHistory, record, snapshot, undo } from './history'
import {
  bridgeRefusal,
  canPlaceBridge,
  canPlaceIncline,
  findBridge,
  findIncline,
  inclineRefusal,
  infraAt,
  moveInfra,
  movedInfraRefusal,
  newInfraRefusal,
  placeBridge,
  placeIncline,
} from './infraPlacement'
import type { Bridge, Incline } from './infrastructure'
import { removeSelection } from './selection'
import { stampWater } from './water'

const SIZE = 20

// Level 1 land with a river of full water across rows 8 to 10.
function riverGrid(): Grid {
  const grid = createGrid(SIZE, SIZE)
  grid.levels.fill(1)
  for (let y = 8; y <= 10; y++) grid.water.fill(Water.Full, y * SIZE, (y + 1) * SIZE)
  return grid
}

// Level 1 land with a river running NW–SE: bank triangles on x + y = 9 and 14, full water between them.
function diagonalRiverGrid(): Grid {
  const grid = createGrid(SIZE, SIZE)
  grid.levels.fill(1)
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const s = x + y
      grid.water[y * SIZE + x] = s === 9 ? Water.SE : s === 14 ? Water.NW : s > 9 && s < 14 ? Water.Full : Water.Dry
    }
  }
  return grid
}

// Level 1 land under a level 2 cliff top on rows 0 to 5.
function cliffGrid(): Grid {
  const grid = createGrid(SIZE, SIZE)
  grid.levels.fill(1)
  grid.levels.fill(2, 0, 6 * SIZE)
  return grid
}

const bridge = (length: 3 | 4 | 5, u = 7, v = 5): Bridge => ({ type: 'stone', axis: 'ns', length, u, v })
const incline = (x: number, y = 5): Incline => ({ type: 'natural', side: 'n', x, y })

describe('straight bridges', () => {
  it('spans a river as wide as its length', () => {
    const grid = riverGrid()
    expect(canPlaceBridge(grid, bridge(3))).toBe(true)
    expect(canPlaceBridge(grid, bridge(4))).toBe(false)
    expect(canPlaceBridge(grid, bridge(3, 6))).toBe(false)
  })

  it('needs banks at the level of the water', () => {
    const grid = riverGrid()
    for (let x = 5; x < 9; x++) grid.levels[11 * SIZE + x] = 2
    expect(canPlaceBridge(grid, bridge(3))).toBe(false)
  })

  it('needs 2 rows at its level then a row at most one level up past each end', () => {
    const grid = riverGrid()
    grid.levels.fill(2, 5 * SIZE, 6 * SIZE)
    expect(canPlaceBridge(grid, bridge(3))).toBe(true)
    grid.levels.fill(3, 5 * SIZE, 6 * SIZE)
    expect(canPlaceBridge(grid, bridge(3))).toBe(false)
    grid.levels.fill(1, 5 * SIZE, 6 * SIZE)
    grid.levels.fill(2, 6 * SIZE, 7 * SIZE)
    expect(canPlaceBridge(grid, bridge(3))).toBe(false)
  })

  it('does not overlap another bridge', () => {
    const grid = riverGrid()
    expect(placeBridge(grid, bridge(3))).toBe(true)
    expect(placeBridge(grid, bridge(3, 7, 7))).toBe(false)
    expect(placeBridge(grid, bridge(3, 7, 9))).toBe(true)
  })

  it('allows the ninth and tenth bridges, then stops', () => {
    const grid = riverGrid()
    grid.bridges = Array(8).fill(bridge(3, 7, 0))
    expect(placeBridge(grid, bridge(3, 7, 9))).toBe(true)
    expect(placeBridge(grid, bridge(3, 7, 14))).toBe(true)
    expect(placeBridge(grid, bridge(3, 7, 5))).toBe(false)
    expect(grid.bridges).toHaveLength(10)
  })

  it('takes the length of the river in Auto and refuses another fixed size', () => {
    const grid = riverGrid()
    expect(findBridge(grid, 'stone', 'ns', 'auto', 7.4, 9.2)).toEqual({ bridge: bridge(3), valid: true })
    expect(findBridge(grid, 'stone', 'ns', 4, 7.4, 9.2).valid).toBe(false)
    expect(findBridge(grid, 'stone', 'ew', 'auto', 7.4, 9.2).valid).toBe(false)
  })

  it('snaps to the river from a pointer one cell off', () => {
    const grid = riverGrid()
    expect(findBridge(grid, 'stone', 'ns', 'auto', 7, 11)).toEqual({ bridge: bridge(3), valid: true })
  })
})

describe('diagonal bridges', () => {
  it('spans facing bank triangles 2.5√2 cells apart', () => {
    const grid = diagonalRiverGrid()
    const diagonal: Bridge = { type: 'stone', axis: 'nwse', length: 3, u: 9, v: -3 }
    expect(canPlaceBridge(grid, diagonal)).toBe(true)
    expect(canPlaceBridge(grid, { ...diagonal, length: 4 })).toBe(false)
    expect(canPlaceBridge(grid, { ...diagonal, axis: 'nesw' })).toBe(false)
  })

  it('takes full water at an end of a bank, where another river joins', () => {
    const grid = diagonalRiverGrid()
    const diagonal: Bridge = { type: 'log', axis: 'nwse', length: 3, u: 9, v: -3 }
    grid.water[6 * SIZE + 3] = Water.Full
    grid.water[3 * SIZE + 6] = Water.Full
    expect(canPlaceBridge(grid, diagonal)).toBe(true)
    grid.water[5 * SIZE + 4] = Water.Full
    expect(canPlaceBridge(grid, diagonal)).toBe(false)
  })

  it('takes the length of the river in Auto', () => {
    const grid = diagonalRiverGrid()
    expect(findBridge(grid, 'iron', 'nwse', 'auto', 6.25, 6.25)).toEqual({
      bridge: { type: 'iron', axis: 'nwse', length: 3, u: 9, v: -3 },
      valid: true,
    })
  })
})

describe('inclines', () => {
  it('climbs one level, its top row on the cliff', () => {
    const grid = cliffGrid()
    expect(canPlaceIncline(grid, incline(5))).toBe(true)
    expect(canPlaceIncline(grid, incline(5, 4))).toBe(false)
    expect(canPlaceIncline(grid, { ...incline(5), side: 's' })).toBe(false)
  })

  it('does not climb to level 3', () => {
    const grid = cliffGrid()
    for (let i = 0; i < grid.levels.length; i++) grid.levels[i] += 1
    expect(canPlaceIncline(grid, incline(5))).toBe(false)
  })

  it('needs flat dry land in front of its foot', () => {
    const grid = cliffGrid()
    grid.water[9 * SIZE + 5] = Water.Full
    expect(canPlaceIncline(grid, incline(5))).toBe(false)
  })

  it('keeps one cell from another incline', () => {
    const grid = cliffGrid()
    expect(placeIncline(grid, incline(5))).toBe(true)
    expect(canPlaceIncline(grid, incline(7))).toBe(false)
    expect(canPlaceIncline(grid, incline(8))).toBe(true)
  })

  it('allows the ninth and tenth inclines, then stops', () => {
    const grid = cliffGrid()
    grid.inclines = Array(8).fill(incline(0))
    expect(placeIncline(grid, incline(5))).toBe(true)
    expect(placeIncline(grid, incline(10))).toBe(true)
    expect(newInfraRefusal(grid, { kind: 'incline', value: incline(15) })).toBe('limit')
    expect(placeIncline(grid, incline(15))).toBe(false)
    expect(grid.inclines).toHaveLength(10)
    expect(placeIncline(grid, incline(15), true)).toBe(true)
  })

  it('snaps to the cliff from a pointer one cell off', () => {
    const grid = cliffGrid()
    expect(findIncline(grid, 'natural', 'n', 6, 8)).toEqual({ incline: incline(5), valid: true })
  })
})

describe('refusal reasons', () => {
  it('names the rule a bridge breaks', () => {
    const grid = riverGrid()
    expect(bridgeRefusal(grid, bridge(3))).toBeUndefined()
    expect(bridgeRefusal(grid, bridge(4))).toBe('notAcross')
    grid.levels.fill(3, 5 * SIZE, 6 * SIZE)
    expect(bridgeRefusal(grid, bridge(3))).toBe('noAccess')
    grid.levels.fill(1, 5 * SIZE, 6 * SIZE)
    placeBridge(grid, bridge(3))
    expect(bridgeRefusal(grid, bridge(3, 7, 7))).toBe('taken')
  })

  it('names the rule an incline breaks', () => {
    const grid = cliffGrid()
    expect(inclineRefusal(grid, incline(5, 6))).toBe('notCliff')
    grid.water[9 * SIZE + 5] = Water.Full
    expect(inclineRefusal(grid, incline(5))).toBe('blockedFront')
    grid.water[9 * SIZE + 5] = Water.Dry
    placeIncline(grid, incline(5))
    expect(inclineRefusal(grid, incline(6))).toBe('taken')
    expect(inclineRefusal(grid, incline(7))).toBe('tooClose')
    for (let i = 0; i < grid.levels.length; i++) grid.levels[i] += 1
    expect(inclineRefusal(grid, incline(10))).toBe('tooHigh')
  })

  it('gives the limit first for a new one, and ignores the moved one itself', () => {
    const grid = riverGrid()
    grid.bridges = Array(10).fill(bridge(3, 7, 0))
    expect(newInfraRefusal(grid, { kind: 'bridge', value: bridge(3, 7, 9) })).toBe('limit')
    const hills = cliffGrid()
    placeIncline(hills, incline(5))
    const hit = { kind: 'incline', index: 0 } as const
    expect(movedInfraRefusal(hills, hit, { kind: 'incline', value: incline(6) })).toBeUndefined()
    expect(newInfraRefusal(hills, { kind: 'incline', value: incline(6) })).toBe('taken')
  })
})

describe('placed infrastructure', () => {
  it('moves, is found under the pointer and goes away', () => {
    const grid = cliffGrid()
    placeIncline(grid, incline(5))
    expect(infraAt(grid, 6, 7)).toEqual({ kind: 'incline', index: 0 })
    expect(moveInfra(grid, { kind: 'incline', index: 0 }, { kind: 'incline', value: incline(6) })).toBe(true)
    expect(moveInfra(grid, { kind: 'incline', index: 0 }, { kind: 'incline', value: incline(6, 3) })).toBe(false)
    expect(grid.inclines).toEqual([incline(6)])
    removeSelection(grid, grid.inclines)
    expect(infraAt(grid, 6, 7)).toBeUndefined()
  })

  it('keeps the terrain and the water under it', () => {
    const grid = riverGrid()
    placeBridge(grid, bridge(3))
    applyTool(grid, 6, 6, 'brush', 2, BRUSHES['3x3'])
    applyTool(grid, 15, 6, 'brush', 2, BRUSHES['3x3'])
    expect(grid.levels[7 * SIZE + 6]).toBe(1)
    expect(grid.levels[7 * SIZE + 15]).toBe(2)
    stampWater(grid, 6, 9, BRUSHES['3x3'], false)
    stampWater(grid, 15, 9, BRUSHES['3x3'], false)
    expect(grid.water[9 * SIZE + 6]).toBe(Water.Full)
    expect(grid.water[9 * SIZE + 15]).toBe(Water.Dry)
  })

  // Tested in the game: the incline stays, alone, once its cliff is gone.
  it('lets the cliff under its top go down and back up', () => {
    const grid = cliffGrid()
    placeIncline(grid, incline(5))
    applyTool(grid, 5, 4, 'eraser', 2, BRUSHES['3x3'])
    expect(grid.levels[5 * SIZE + 5]).toBe(1)
    expect(grid.inclines).toEqual([incline(5)])
    applyTool(grid, 5, 4, 'brush', 2, BRUSHES['3x3'])
    expect(grid.levels[5 * SIZE + 5]).toBe(2)
    applyTool(grid, 5, 6, 'brush', 2, BRUSHES['1x1'])
    expect(grid.levels[6 * SIZE + 5]).toBe(1)
  })

  it('keeps the terrain in front of its foot, as in front of a house', () => {
    const grid = cliffGrid()
    const control = cliffGrid()
    placeIncline(grid, incline(5))
    for (const g of [grid, control]) {
      applyTool(g, 5, 10, 'brush', 2, BRUSHES['3x3'])
      applyTool(g, 6, 10, 'eraser', 1, BRUSHES['3x3'])
    }
    expect(grid.levels[9 * SIZE + 5]).toBe(1)
    expect(grid.levels[9 * SIZE + 6]).toBe(1)
    expect(control.levels[9 * SIZE + 5]).not.toBe(1)
    expect(control.levels[9 * SIZE + 6]).not.toBe(1)
  })

  // Tested in the game: water may touch the top of the cliff, but not the foot of the incline.
  it('keeps the water one row away from its foot', () => {
    const grid = cliffGrid()
    placeIncline(grid, incline(5))
    stampWater(grid, 5, 9, BRUSHES['1x1'], true)
    expect(grid.water[9 * SIZE + 5]).toBe(Water.Dry)
    stampWater(grid, 5, 10, BRUSHES['1x1'], true)
    expect(grid.water[10 * SIZE + 5]).toBe(Water.Full)
    stampWater(grid, 5, 4, BRUSHES['1x1'], true)
    expect(grid.water[4 * SIZE + 5]).toBe(Water.Full)
  })

  it('takes no path, unlike the land ends of a bridge', () => {
    const grid = cliffGrid()
    stampFloor(grid, 5, 7, BRUSHES['1x1'], Floor.Stone)
    placeIncline(grid, incline(5))
    stampFloor(grid, 6, 7, BRUSHES['1x1'], Floor.Stone)
    expect(grid.floors[7 * SIZE + 6]).toBe(Floor.None)
    stampFloor(grid, 5, 7, BRUSHES['1x1'], Floor.None)
    expect(grid.floors[7 * SIZE + 5]).toBe(Floor.None)
    stampFloor(grid, 5, 9, BRUSHES['1x1'], Floor.Stone)
    expect(grid.floors[9 * SIZE + 5]).toBe(Floor.Stone)
    const river = riverGrid()
    placeBridge(river, bridge(3))
    stampFloor(river, 6, 7, BRUSHES['1x1'], Floor.Stone)
    expect(river.floors[7 * SIZE + 6]).toBe(Floor.Stone)
  })

  it('keeps buildings off it', () => {
    const grid = cliffGrid()
    const covers = (bx: number, by: number) =>
      footprintParts('playerTent').some((p) => bx + p.x <= 5 && 5 < bx + p.x + p.width && by + p.y <= 7 && 7 < by + p.y + p.height)
    const spots: [number, number][] = []
    for (let by = 0; by < SIZE; by++) {
      for (let bx = 0; bx < SIZE; bx++) if (covers(bx, by) && canPlaceBuilding(grid, 'playerTent', bx, by)) spots.push([bx, by])
    }
    expect(spots.length).toBeGreaterThan(0)
    placeIncline(grid, incline(5))
    expect(spots.some(([bx, by]) => canPlaceBuilding(grid, 'playerTent', bx, by))).toBe(false)
  })

  it('comes back with an undo', () => {
    const grid = cliffGrid()
    const history = createHistory()
    const before = snapshot(grid)
    placeIncline(grid, incline(5))
    record(history, grid, before)
    undo(history, grid)
    expect(grid.inclines).toEqual([])
  })
})

describe('Pro mode', () => {
  it('goes past 10 bridges, and needs no access rows', () => {
    const grid = riverGrid()
    grid.bridges = Array(10).fill(bridge(3, 7, 0))
    expect(newInfraRefusal(grid, { kind: 'bridge', value: bridge(3, 7, 9) }, true)).toBeUndefined()
    grid.levels.fill(3, 5 * SIZE, 6 * SIZE)
    expect(bridgeRefusal(grid, bridge(3), undefined, true)).toBeUndefined()
    expect(bridgeRefusal(grid, bridge(4), undefined, true)).toBe('notAcross')
  })

  it('allows water in front and a nearby incline, and still needs a cliff of one level', () => {
    const grid = cliffGrid()
    grid.water[9 * SIZE + 5] = Water.Full
    expect(placeIncline(grid, incline(5), true)).toBe(true)
    expect(canPlaceIncline(grid, incline(7), undefined, true)).toBe(true)
    expect(inclineRefusal(grid, incline(6), undefined, true)).toBe('taken')
    expect(inclineRefusal(grid, incline(10, 6), undefined, true)).toBe('notCliff')
    for (let i = 0; i < grid.levels.length; i++) grid.levels[i] += 1
    expect(inclineRefusal(grid, incline(10), undefined, true)).toBe('tooHigh')
  })
})
