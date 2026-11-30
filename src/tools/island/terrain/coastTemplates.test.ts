import { describe, expect, it } from 'vitest'
import { COAST_PIECE_DEFS } from './coastCatalog'
import { coastTemplateNear, placeCoastTemplate, templateCells } from './coastTemplates'
import { ACRE_SIZE, Cover, createGrid, Water } from './grid'
import { createHistory, record, redo, snapshot, undo } from './history'
import { removeSelection } from './selection'
import { islandFile, parseIsland } from '@/tools/island/storage/islandApi'

const piece = (name: string) => COAST_PIECE_DEFS.find((p) => p.name === name)!

describe('coast template gallery placement', () => {
  it.each(COAST_PIECE_DEFS.map((p) => [p.name]))('places %s on its own edge, with an undoable and saveable result', (name) => {
    const grid = createGrid()
    const placement = coastTemplateNear(grid, piece(name), 55, 45)
    const before = snapshot(grid)
    expect(placeCoastTemplate(grid, placement)).toBeUndefined()
    expect(snapshot(grid)).not.toEqual(before)
    const history = createHistory()
    record(history, grid, before)
    const placed = snapshot(grid)
    expect(undo(history, grid)).toBe(true)
    expect(snapshot(grid)).toEqual(before)
    expect(redo(history, grid)).toBe(true)
    expect(snapshot(grid)).toEqual(placed)
    const restored = parseIsland(islandFile(grid))
    expect(snapshot(restored)).toEqual(snapshot(grid))
    for (const cell of templateCells(grid, placement)) {
      expect(cell.x).toBeGreaterThanOrEqual(0)
      expect(cell.x).toBeLessThan(grid.width)
      expect(cell.y).toBeGreaterThanOrEqual(0)
      expect(cell.y).toBeLessThan(grid.height)
    }
  })

  it('keeps the airport halves together, including at either end of the south edge', () => {
    const grid = createGrid()
    for (const name of ['S_Airport_L_00', 'S_Airport_R_00']) {
      for (const x of [-100, 200]) {
        const placement = coastTemplateNear(grid, piece(name), x, 95)
        expect(placement).toHaveLength(2)
        expect(placement[1].ax).toBe(placement[0].ax + 1)
        expect(placement[0].ax).toBeGreaterThanOrEqual(1)
        expect(placement[1].ax).toBeLessThan(6)
      }
    }
  })

  it('refuses an occupied cell without changing any layer', () => {
    const grid = createGrid()
    const placement = coastTemplateNear(grid, piece('W_Beach_00'), 0, 40)
    const cell = templateCells(grid, placement).find((c) => c.island !== Cover.Full)!
    grid.buildings.push({ type: 'playerTent', x: cell.x, y: cell.y })
    const before = snapshot(grid)
    expect(placeCoastTemplate(grid, placement)).toBe('taken')
    expect(snapshot(grid)).toEqual(before)
  })

  it('refuses water and high cliffs on the new shore', () => {
    for (const obstacle of ['water', 'cliff']) {
      const grid = createGrid()
      const placement = coastTemplateNear(grid, piece('W_Beach_00'), 0, 40)
      const cell = templateCells(grid, placement).find((c) => c.island !== Cover.Full)!
      const i = cell.y * grid.width + cell.x
      if (obstacle === 'water') grid.water[i] = Water.Full
      else grid.levels[i] = 2
      const before = snapshot(grid)
      expect(placeCoastTemplate(grid, placement)).toBe(obstacle === 'water' ? 'water' : 'notFlat')
      expect(snapshot(grid)).toEqual(before)
    }
  })

  it('protects a river mouth until its channel protection is erased, preserving the water and banks', () => {
    const grid = createGrid()
    expect(placeCoastTemplate(grid, coastTemplateNear(grid, piece('W_River_00'), 0, 40))).toBeUndefined()
    expect(grid.mouths).toHaveLength(1)
    const mouth = grid.mouths[0]
    expect(grid.water.some((w) => w === Water.Full)).toBe(true)
    const before = snapshot(grid)
    expect(placeCoastTemplate(grid, coastTemplateNear(grid, piece('W_Beach_00'), 0, mouth.acre * ACRE_SIZE))).toBe('mouth')
    expect(snapshot(grid)).toEqual(before)
    removeSelection(grid, [mouth])
    expect(grid.mouths).toHaveLength(0)
    expect(grid.water).toEqual(before.water)
    expect(grid.island).toEqual(before.island)
    expect(grid.beach).toEqual(before.beach)
  })
})
