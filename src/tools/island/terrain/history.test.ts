import { describe, expect, it } from 'vitest'
import { BRUSHES, squareBrush, stampBrush } from './brush'
import { stampIsland, stampShore } from './coast'
import { stampFloor } from './floor'
import { Cover, type Grid, Floor, Water, createGrid } from './grid'
import { type History, createHistory, record, redo, snapshot, undo } from './history'
import { stampWater } from './water'

function stroke(grid: Grid, history: History, x: number, level: number) {
  const before = snapshot(grid)
  stampBrush(grid, x, 2, level, BRUSHES['1x1'])
  record(history, grid, before)
}

describe('history', () => {
  it('undoes and redoes strokes in order', () => {
    const grid = createGrid(6, 5)
    const history = createHistory()
    stroke(grid, history, 1, 1)
    const afterFirst = snapshot(grid)
    stroke(grid, history, 3, 1)
    const afterSecond = snapshot(grid)

    expect(undo(history, grid)).toBe(true)
    expect(snapshot(grid)).toEqual(afterFirst)
    expect(undo(history, grid)).toBe(true)
    expect(snapshot(grid)).toEqual(snapshot(createGrid(6, 5)))
    expect(undo(history, grid)).toBe(false)

    expect(redo(history, grid)).toBe(true)
    expect(redo(history, grid)).toBe(true)
    expect(snapshot(grid)).toEqual(afterSecond)
    expect(redo(history, grid)).toBe(false)
  })

  it('clears redo after a new stroke', () => {
    const grid = createGrid(6, 5)
    const history = createHistory()
    stroke(grid, history, 1, 1)
    undo(history, grid)
    stroke(grid, history, 3, 1)
    expect(redo(history, grid)).toBe(false)
  })

  it('skips a stroke that changes nothing', () => {
    const grid = createGrid(6, 5)
    const history = createHistory()
    stroke(grid, history, 1, 0)
    expect(history.undo).toHaveLength(0)
  })

  it('undoes and redoes a water stroke', () => {
    const grid = createGrid(6, 5)
    const history = createHistory()
    const before = snapshot(grid)
    stampWater(grid, 2, 2, BRUSHES['1x1'], true)
    record(history, grid, before)
    expect(history.undo).toHaveLength(1)

    undo(history, grid)
    expect(grid.water[2 * 6 + 2]).toBe(Water.Dry)
    redo(history, grid)
    expect(grid.water[2 * 6 + 2]).toBe(Water.Full)
  })

  it('undoes and redoes a floor stroke', () => {
    const grid = createGrid(6, 5)
    const history = createHistory()
    const before = snapshot(grid)
    stampFloor(grid, 2, 2, BRUSHES['3x3'], Floor.Wood)
    record(history, grid, before)
    const after = snapshot(grid)
    expect(history.undo).toHaveLength(1)

    undo(history, grid)
    expect(snapshot(grid)).toEqual(before)
    redo(history, grid)
    expect(snapshot(grid)).toEqual(after)
  })

  it('undoes and redoes a rounded shore stroke without erasing the other layer', () => {
    const grid = createGrid(5, 5)
    const history = createHistory()
    grid.island.fill(Cover.None)
    stampShore(grid, 3, 3, BRUSHES['1x1'], 'rocks', true)
    const before = snapshot(grid)
    stampShore(grid, 2, 2, squareBrush(3, true), 'beach', true)
    record(history, grid, before)
    expect(grid.beach[6]).toBe(Cover.SE)
    expect(grid.rocks[18]).toBe(Cover.Full)

    expect(undo(history, grid)).toBe(true)
    expect(grid.beach[6]).toBe(Cover.None)
    expect(redo(history, grid)).toBe(true)
    expect(grid.beach[6]).toBe(Cover.SE)

    stampShore(grid, 2, 2, squareBrush(3, true), 'beach', false)
    expect(grid.beach).toEqual(before.beach)
    expect(grid.rocks).toEqual(before.rocks)
  })

  it('undoes an erased island', () => {
    const grid = createGrid(5, 5)
    const history = createHistory()
    const before = snapshot(grid)
    stampIsland(grid, 2, 2, BRUSHES['3x3'], false)
    record(history, grid, before)
    expect(grid.island[12]).toBe(Cover.None)
    undo(history, grid)
    expect(grid.island[12]).toBe(Cover.Full)
  })

  it('keeps the grid arrays in place', () => {
    const grid = createGrid(6, 5)
    const { levels, shapes, water } = grid
    const history = createHistory()
    stroke(grid, history, 1, 1)
    undo(history, grid)
    expect(grid.levels).toBe(levels)
    expect(grid.shapes).toBe(shapes)
    expect(grid.water).toBe(water)
  })
})
