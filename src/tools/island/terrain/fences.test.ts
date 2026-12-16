import { describe, expect, it } from 'vitest'
import { type FenceAxis, type FenceMaterial, fenceArms, fenceRefusal, placeFence } from './fences'
import { Water, createGrid } from './grid'

// One row per map row: 'h' or 'v' is a corral fence, 'H' a stone one, '.' nothing. `levels`: one digit per cell, else 0.
function layout(rows: string[], levels: string[] = []) {
  const grid = createGrid(8, 8)
  levels.forEach((row, y) => [...row].forEach((c, x) => { grid.levels[y * grid.width + x] = Number(c) }))
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '.') return
    const material: FenceMaterial = c === c.toUpperCase() ? 'stone' : 'corral'
    grid.fences.push({ x, y, axis: c.toLowerCase() as FenceAxis, material })
  }))
  // Sides in n e s w order; an upper case side reaches a joined fence.
  return rows.map((row, y) => [...row].map((_, x) => {
    const fence = grid.fences.find((f) => f.x === x && f.y === y)
    if (!fence) return '.'
    const arms = fenceArms(grid, fence)
    return (['n', 'e', 's', 'w'] as const).filter((s) => arms.has(s)).map((s) => (arms.get(s) ? s.toUpperCase() : s)).join('')
  }))
}

describe('fenceArms', () => {
  it('draws a lone fence along its axis', () => {
    expect(layout(['h', '.', 'v'])).toEqual([['ew'], ['.'], ['ns']])
  })

  it('joins a line', () => {
    expect(layout(['hhh'])).toEqual([['Ew', 'EW', 'eW']])
  })

  it('makes a corner in one cell, straight again without one end', () => {
    expect(layout(['vh', 'v.'])).toEqual([['ES', 'eW'], ['Ns', '.']])
    expect(layout(['v.', 'v.'])).toEqual([['nS', '.'], ['Ns', '.']])
  })

  it('makes ┌┐ └┘ whatever the axes', () => {
    expect(layout(['hv', 'vh'])).toEqual([['ES', 'SW'], ['NE', 'NW']])
    expect(layout(['vh', 'hv'])).toEqual([['ES', 'SW'], ['NE', 'NW']])
  })

  it('makes ┌┬┐ └┴┘', () => {
    expect(layout(['hhh', 'hhh'])).toEqual([['ES', 'ESW', 'SW'], ['NE', 'NEW', 'NW']])
  })

  it('makes ┬│┴ and ┬ over ┴', () => {
    expect(layout(['h', 'v', 'h'])).toEqual([['eSw'], ['NS'], ['New']])
    expect(layout(['h', 'h'])).toEqual([['eSw'], ['New']])
  })

  it('makes a cross between 4 T', () => {
    expect(layout(['.h.', 'vhv', '.h.'])).toEqual([
      ['.', 'eSw', '.'],
      ['nEs', 'NESW', 'nsW'],
      ['.', 'New', '.'],
    ])
  })

  it('joins only the same material, never diagonally', () => {
    expect(layout(['hH'])).toEqual([['ew', 'ew']])
    expect(layout(['h.', '.h'])).toEqual([['ew', '.'], ['.', 'ew']])
  })

  it('joins only on the same level', () => {
    expect(layout(['vh', 'v.'], ['12', '11'])).toEqual([['nS', 'ew'], ['Ns', '.']])
    expect(layout(['hh'], ['21'])).toEqual([['ew', 'ew']])
  })

  it('gives a hedge only the arms to its neighbours, whatever its axis', () => {
    const grid = createGrid(4, 4)
    grid.fences = [{ x: 1, y: 1, axis: 'h', material: 'hedge' }, { x: 1, y: 2, axis: 'h', material: 'hedge' }, { x: 3, y: 3, axis: 'v', material: 'hedge' }]
    expect([...fenceArms(grid, grid.fences[0])]).toEqual([['s', true]])
    expect([...fenceArms(grid, grid.fences[2])]).toEqual([])
  })
})

describe('placeFence', () => {
  it('takes a free cell of land only', () => {
    const grid = createGrid(4, 4)
    expect(placeFence(grid, 1, 1, { material: 'corral', axis: 'h' })).toBeUndefined()
    expect(placeFence(grid, 1, 1, { material: 'stone', axis: 'v' })).toBe('taken')
    grid.trees.push({ type: 'cedar', x: 2, y: 1 })
    expect(fenceRefusal(grid, 2, 1)).toBe('taken')
    grid.water[3] = Water.Full
    expect(fenceRefusal(grid, 3, 0)).toBe('water')
    expect(fenceRefusal(grid, 4, 0)).toBe('outside')
    expect(grid.fences).toEqual([{ x: 1, y: 1, axis: 'h', material: 'corral' }])
  })
})
