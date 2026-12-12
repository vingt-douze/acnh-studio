import { describe, expect, it } from 'vitest'
import { type Grid, Water, createGrid } from './grid'
import type { Bridge, Incline } from './infrastructure'
import { clampMove, liveSelection, moveSelection, refusedInSelection, removeSelection, selectInRect } from './selection'

const SIZE = 30

// Level 1 land with a river of full water across rows 20 to 22, and a level 2 cliff top on rows 0 to 3.
function islandGrid(): Grid {
  const grid = createGrid(SIZE, SIZE)
  grid.levels.fill(1)
  grid.levels.fill(2, 0, 4 * SIZE)
  for (let y = 20; y <= 22; y++) grid.water.fill(Water.Full, y * SIZE, (y + 1) * SIZE)
  return grid
}

const bridge: Bridge = { type: 'stone', axis: 'ns', length: 3, u: 19, v: 5 }
const incline: Incline = { type: 'natural', side: 'n', x: 20, y: 3 }

describe('area selection', () => {
  it('picks what takes a cell in the rectangle, from any corner', () => {
    const grid = islandGrid()
    grid.buildings = [{ type: 'campsite', x: 5, y: 8 }, { type: 'campsite', x: 15, y: 8 }]
    grid.bridges = [bridge]
    grid.inclines = [incline]
    expect(selectInRect(grid, [8.5, 11.5], [4, 25])).toEqual([grid.buildings[0], bridge])
    expect(selectInRect(grid, [30, 0], [16, 9])).toEqual([grid.buildings[1], incline])
    expect(selectInRect(grid, [10, 13], [14, 18])).toEqual([])
  })

  it('moves the whole selection by whole cells, bridges along their axis', () => {
    const grid = islandGrid()
    grid.buildings = [{ type: 'campsite', x: 5, y: 8 }, { type: 'campsite', x: 15, y: 8 }]
    grid.bridges = [bridge]
    const moved = moveSelection(grid, [grid.buildings[0], bridge], 2, -1)
    expect(grid.buildings).toEqual([{ type: 'campsite', x: 7, y: 7 }, { type: 'campsite', x: 15, y: 8 }])
    expect(grid.bridges).toEqual([{ ...bridge, u: 18, v: 7 }])
    expect(moved).toEqual([grid.buildings[0], grid.bridges[0]])
  })

  it('moves a diagonal bridge on its own lattice', () => {
    const grid = islandGrid()
    grid.bridges = [{ type: 'stone', axis: 'nwse', length: 3, u: 10, v: 2 }]
    moveSelection(grid, grid.bridges, 1, 2)
    expect(grid.bridges[0]).toMatchObject({ u: 13, v: 1 })
  })

  it('stops at the edge of the grid without changing the shape of the group', () => {
    const grid = islandGrid()
    grid.buildings = [{ type: 'campsite', x: 2, y: 8 }, { type: 'campsite', x: 10, y: 8 }]
    expect(clampMove(grid, grid.buildings, -5, 3)).toEqual([-2, 3])
    expect(clampMove(grid, [grid.buildings[1]], -5, 3)).toEqual([-5, 3])
  })

  it('checks each object with the rest of the group in its new place', () => {
    const grid = islandGrid()
    grid.buildings = [{ type: 'campsite', x: 5, y: 8 }, { type: 'campsite', x: 10, y: 8 }]
    expect(refusedInSelection(grid, grid.buildings)).toEqual([])
    // Up 5 rows: the first row of both footprints is on the cliff top. Together they stay 1 cell apart.
    const moved = moveSelection(grid, grid.buildings, 0, -5)
    expect(refusedInSelection(grid, moved)).toEqual(moved)
    moveSelection(grid, moved, 0, 6)
    expect(refusedInSelection(grid, grid.buildings)).toEqual([])
  })

  it('selects a text by its middle and keeps it on the map as the group moves', () => {
    const grid = islandGrid()
    grid.buildings = [{ type: 'campsite', x: 5, y: 8 }]
    grid.texts = [{ x: 1.5, y: 9.25, text: 'Camp', size: 'small', color: 'gold' }]
    const selected = selectInRect(grid, [0, 7], [10, 12])
    expect(selected).toEqual([grid.buildings[0], grid.texts[0]])
    expect(clampMove(grid, selected, -5, 0)).toEqual([-1, 0])
    moveSelection(grid, selected, -1, 2)
    expect(grid.texts).toEqual([{ x: 0.5, y: 11.25, text: 'Camp', size: 'small', color: 'gold' }])
  })

  it('deletes the selection, and forgets what an undo replaced', () => {
    const grid = islandGrid()
    grid.buildings = [{ type: 'campsite', x: 5, y: 8 }, { type: 'campsite', x: 15, y: 8 }]
    grid.bridges = [bridge]
    const selected = [grid.buildings[1], bridge]
    removeSelection(grid, selected)
    expect(grid.buildings).toEqual([{ type: 'campsite', x: 5, y: 8 }])
    expect(grid.bridges).toEqual([])
    expect(liveSelection(grid, selected)).toEqual([])
  })
})
