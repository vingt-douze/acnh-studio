import { describe, expect, it } from 'vitest'
import { BRUSHES, applyTool, brushAnchor, squareBrush, stampBrush } from './brush'
import { fixInvalidFloors, stampFloor } from './floor'
import { type Grid, Floor, Shape, Water, createGrid, getCell, setCell } from './grid'
import { fixInvalidCells, isValidCell, respectsStep } from './rules'
import { fixInvalidWater, isValidWater, stampWater, waterfallSide } from './water'

// Water: `~` on ground, `≈` on level 1, `≋` on level 2. Arrows: ground water corners,
// pointing to the corner of the water triangle. Floors: `p` stone and `t` dirt on ground,
// `P` stone on level 1. Quadrants: ground stone corners, in the corner of the stone triangle.
type Legend = { level: number; shape: Shape; water?: Water; floor?: Floor; floorShape?: Shape }
const LEGEND: Record<string, Legend> = {
  '.': { level: 0, shape: Shape.Full },
  '#': { level: 1, shape: Shape.Full },
  '◤': { level: 1, shape: Shape.NW },
  '◥': { level: 1, shape: Shape.NE },
  '◢': { level: 1, shape: Shape.SE },
  '◣': { level: 1, shape: Shape.SW },
  '2': { level: 2, shape: Shape.Full },
  '◸': { level: 2, shape: Shape.NW },
  '◹': { level: 2, shape: Shape.NE },
  '◿': { level: 2, shape: Shape.SE },
  '◺': { level: 2, shape: Shape.SW },
  '3': { level: 3, shape: Shape.Full },
  '~': { level: 0, shape: Shape.Full, water: Water.Full },
  '≈': { level: 1, shape: Shape.Full, water: Water.Full },
  '≋': { level: 2, shape: Shape.Full, water: Water.Full },
  '↖': { level: 0, shape: Shape.Full, water: Water.NW },
  '↗': { level: 0, shape: Shape.Full, water: Water.NE },
  '↘': { level: 0, shape: Shape.Full, water: Water.SE },
  '↙': { level: 0, shape: Shape.Full, water: Water.SW },
  p: { level: 0, shape: Shape.Full, floor: Floor.Stone },
  t: { level: 0, shape: Shape.Full, floor: Floor.Dirt },
  P: { level: 1, shape: Shape.Full, floor: Floor.Stone },
  '▘': { level: 0, shape: Shape.Full, floor: Floor.Stone, floorShape: Shape.NW },
  '▝': { level: 0, shape: Shape.Full, floor: Floor.Stone, floorShape: Shape.NE },
  '▗': { level: 0, shape: Shape.Full, floor: Floor.Stone, floorShape: Shape.SE },
  '▖': { level: 0, shape: Shape.Full, floor: Floor.Stone, floorShape: Shape.SW },
}

function toRows(grid: Grid): string[] {
  const symbols = Object.entries(LEGEND)
  const rows: string[] = []
  for (let y = 0; y < grid.height; y++) {
    let row = ''
    for (let x = 0; x < grid.width; x++) {
      const cell = getCell(grid, x, y)
      const i = y * grid.width + x
      row += symbols.find(
        ([, c]) =>
          c.level === cell.level &&
          c.shape === cell.shape &&
          (c.water ?? Water.Dry) === grid.water[i] &&
          (c.floor ?? Floor.None) === grid.floors[i] &&
          (c.floorShape ?? Shape.Full) === grid.floorShapes[i],
      )![0]
    }
    rows.push(row)
  }
  return rows
}

function fromRows(rows: string[]): Grid {
  const grid = createGrid(rows[0].length, rows.length)
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const i = y * grid.width + x
      setCell(grid, x, y, LEGEND[ch])
      grid.water[i] = LEGEND[ch].water ?? Water.Dry
      grid.floors[i] = LEGEND[ch].floor ?? Floor.None
      grid.floorShapes[i] = LEGEND[ch].floorShape ?? Shape.Full
    }),
  )
  return grid
}

describe('3x3 brush', () => {
  it('raises a rounded square', () => {
    const grid = createGrid(5, 5)
    stampBrush(grid, 2, 2, 1)
    expect(toRows(grid)).toEqual(['.....', '.◢#◣.', '.###.', '.◥#◤.', '.....'])
  })

  it('merges overlapping strokes into a rounded line', () => {
    const grid = createGrid(6, 5)
    stampBrush(grid, 2, 2, 1)
    stampBrush(grid, 3, 2, 1)
    expect(toRows(grid)).toEqual(['......', '.◢##◣.', '.####.', '.◥##◤.', '......'])
  })

  it('never downgrades a full high cell with a corner', () => {
    const grid = fromRows(['####', '####', '####', '####'])
    stampBrush(grid, 1, 1, 1)
    expect(toRows(grid)).toEqual(['####', '####', '####', '####'])
  })

  it('turns two different diagonals into a full cell', () => {
    const grid = createGrid(7, 5)
    stampBrush(grid, 2, 2, 1)
    stampBrush(grid, 4, 2, 1)
    expect(getCell(grid, 3, 1)).toEqual({ level: 1, shape: Shape.Full })
  })

  it('lowers with diagonals that keep the outer high part', () => {
    const grid = fromRows(['#####', '#####', '#####', '#####', '#####'])
    stampBrush(grid, 2, 2, 0)
    expect(toRows(grid)).toEqual(['#####', '#◤.◥#', '#...#', '#◣.◢#', '#####'])
  })
})

describe('other brush sizes', () => {
  it('paints a square larger than the presets', () => {
    const grid = createGrid(6, 6)
    stampBrush(grid, 3, 3, 1, squareBrush(4, false))
    expect(toRows(grid)).toEqual(['......', '.####.', '.####.', '.####.', '.####.', '......'])
  })

  it('keeps rounded corners on a larger brush', () => {
    const grid = createGrid(7, 7)
    stampBrush(grid, 3, 3, 1, squareBrush(5, true))
    expect(toRows(grid)).toEqual([
      '.......', '.◢###◣.', '.#####.', '.#####.', '.#####.', '.◥###◤.', '.......',
    ])
  })

  it('paints one full cell when a rounded brush is reduced to 1x1', () => {
    const grid = createGrid(3, 3)
    stampBrush(grid, 1, 1, 1, squareBrush(1, true))
    expect(toRows(grid)).toEqual(['...', '.#.', '...'])
  })

  it('anchors odd sizes on the cell, even sizes on the nearest vertex', () => {
    expect(brushAnchor(2.6, 1)).toBe(2)
    expect(brushAnchor(2.6, 3)).toBe(2)
    expect(brushAnchor(2.4, 2)).toBe(2)
    expect(brushAnchor(2.6, 2)).toBe(3)
  })

  it('1x1 raises one cell', () => {
    const grid = createGrid(3, 3)
    stampBrush(grid, 1, 1, 1, BRUSHES['1x1'])
    expect(toRows(grid)).toEqual(['...', '.#.', '...'])
  })

  it('2x2 raises a square NW of the anchor', () => {
    const grid = createGrid(4, 4)
    stampBrush(grid, 2, 2, 1, BRUSHES['2x2'])
    expect(toRows(grid)).toEqual(['....', '.##.', '.##.', '....'])
  })

  it('2x2 rounded does nothing on flat ground', () => {
    const grid = createGrid(4, 4)
    stampBrush(grid, 2, 2, 1, BRUSHES['2x2-rounded'])
    expect(toRows(grid)).toEqual(['....', '....', '....', '....'])
  })

  it('2x2 rounded fills a notch with a rounded corner', () => {
    const grid = fromRows(['.....', '.##..', '.#...', '.....'])
    stampBrush(grid, 2, 2, 1, BRUSHES['2x2-rounded'])
    expect(toRows(grid)).toEqual(['.....', '.##..', '.#◤..', '.....'])
  })

  it('2x2 rounded links two cells that touch by a corner', () => {
    const grid = fromRows(['....', '.#..', '..#.', '....'])
    stampBrush(grid, 2, 2, 1, BRUSHES['2x2-rounded'])
    expect(toRows(grid)).toEqual(['....', '.#◣.', '.◥#.', '....'])
  })

  it('2x2 rounded does not grow a straight edge', () => {
    const grid = fromRows(['####', '####', '....', '....'])
    stampBrush(grid, 2, 2, 1, BRUSHES['2x2-rounded'])
    expect(toRows(grid)).toEqual(['####', '####', '....', '....'])
  })
})

describe('diagonal rules', () => {
  it('rejects a diagonal whose high legs touch ground', () => {
    const grid = fromRows(['...', '.◢.', '...'])
    expect(isValidCell(grid, 1, 1)).toBe(false)
  })

  it('rejects a point made of two diagonals', () => {
    const grid = fromRows(['.....', '.◢◣..', '.##..', '.....'])
    expect(isValidCell(grid, 1, 1)).toBe(false)
    expect(isValidCell(grid, 2, 1)).toBe(false)
  })

  it('breaks both corners of a point, like the game does', () => {
    const grid = fromRows(['....', '.◢◣.', '.##.', '....'])
    fixInvalidCells(grid)
    expect(toRows(grid)).toEqual(['....', '....', '.##.', '....'])
  })

  it('rejects a 2x2 made only of diagonals', () => {
    const grid = fromRows(['....', '.◢◣.', '.◥◤.', '....'])
    fixInvalidCells(grid)
    expect(toRows(grid)).toEqual(['....', '....', '....', '....'])
  })

  it('accepts two opposite rounded corners in a 2x2', () => {
    const grid = fromRows(['....', '.#◣.', '.◥#.', '....'])
    expect(isValidCell(grid, 2, 1)).toBe(true)
    expect(isValidCell(grid, 1, 2)).toBe(true)
  })

  it('accepts a rounded corner inside an L of three cells', () => {
    const grid = fromRows(['....', '.◢#.', '.#..', '....'])
    expect(isValidCell(grid, 1, 1)).toBe(true)
  })

  it('straightens diagonals touched by a full cell on their low side', () => {
    const grid = fromRows(['######', '######', '##◤◢##', '######', '######'])
    fixInvalidCells(grid)
    expect(toRows(grid)).toEqual(['######', '######', '######', '######', '######'])
  })

  it('straightens a V notch, since a low side must face lower ground', () => {
    const grid = fromRows(['......', '##◣◢##', '######'])
    fixInvalidCells(grid)
    expect(toRows(grid)).toEqual(['......', '######', '######'])
  })

  it('straightens a vertical V notch', () => {
    const grid = fromRows(['##.', '##.', '#◤.', '#◣.', '##.', '##.'])
    fixInvalidCells(grid)
    expect(toRows(grid)).toEqual(['##.', '##.', '##.', '##.', '##.', '##.'])
  })

  it('keeps two rounded corners whose low sides face ground', () => {
    const grid = fromRows(['......', '.◢##◣.', '.####.', '......'])
    fixInvalidCells(grid)
    expect(toRows(grid)).toEqual(['......', '.◢##◣.', '.####.', '......'])
  })

  it('treats outside the grid as ground', () => {
    const grid = fromRows(['◤#', '##'])
    expect(isValidCell(grid, 0, 0)).toBe(false)
  })

  it('drops diagonals left floating after lowering', () => {
    const grid = createGrid(5, 5)
    stampBrush(grid, 2, 2, 1)
    stampBrush(grid, 2, 2, 0)
    expect(toRows(grid)).toEqual(['.....', '.....', '.....', '.....', '.....'])
  })

  it('collapses rounded corners when their support is lowered', () => {
    const grid = fromRows(['......', '.#◣...', '.◥#...', '......', '......'])
    stampBrush(grid, 3, 3, 0)
    expect(toRows(grid)).toEqual(['......', '.#....', '......', '......', '......'])
  })
})

describe('level 2 and higher', () => {
  it('raises level 2 with rounded corners on a level 1 plateau', () => {
    const grid = fromRows(['.......', '.#####.', '.#####.', '.#####.', '.#####.', '.#####.', '.......'])
    stampBrush(grid, 3, 3, 2)
    expect(toRows(grid)).toEqual([
      '.......',
      '.#####.',
      '.#◿2◺#.',
      '.#222#.',
      '.#◹2◸#.',
      '.#####.',
      '.......',
    ])
  })

  it('refuses to raise level 2 next to ground', () => {
    const grid = fromRows(['.......', '.#####.', '.#####.', '.#####.', '.#####.', '.#####.', '.......'])
    stampBrush(grid, 2, 3, 2)
    expect(toRows(grid)).toEqual([
      '.......',
      '.#####.',
      '.#2◺##.',
      '.#22##.',
      '.#2◸##.',
      '.#####.',
      '.......',
    ])
  })

  it('refuses to raise level 2 on ground', () => {
    const grid = createGrid(5, 5)
    stampBrush(grid, 2, 2, 2)
    expect(toRows(grid)).toEqual(['.....', '.....', '.....', '.....', '.....'])
  })

  it('refuses to lower level 1 under level 2', () => {
    const grid = fromRows([
      '###########',
      '###########',
      '###222#####',
      '###222#####',
      '###222#####',
      '###########',
      '###########',
    ])
    stampBrush(grid, 7, 3, 0)
    expect(toRows(grid)).toEqual([
      '###########',
      '###########',
      '###222#.◥##',
      '###222#..##',
      '###222#.◢##',
      '###########',
      '###########',
    ])
  })

  it('keeps level 2 under a ground stroke, even at the brush corners', () => {
    const rows = ['.......', '.#####.', '.#222#.', '.#222#.', '.#####.', '.......']
    const grid = fromRows(rows)
    stampBrush(grid, 3, 3, 0)
    expect(toRows(grid)).toEqual(rows)
  })

  it('keeps a level 1 rounded corner when level 2 is painted over it', () => {
    const grid = fromRows(['.......', '.◢###◣.', '.#####.', '.#####.', '.#####.', '.◥###◤.', '.......'])
    stampBrush(grid, 2, 2, 2)
    expect(toRows(grid)).toEqual(['.......', '.◢###◣.', '.#22##.', '.#2◸##.', '.#####.', '.◥###◤.', '.......'])
  })

  it('keeps a level 1 rounded corner beside a level 2 corner that cannot stand', () => {
    const rows = ['.....', '.....', '..◢##', '..###', '..###']
    const grid = fromRows(rows)
    stampBrush(grid, 2, 1, 2)
    expect(toRows(grid)).toEqual(rows)
  })

  it('drops a floating corner before it can straighten a neighbour', () => {
    const grid = fromRows(['222222', '2222◸#', '222◸##', '22◸###', '22#◤..', '##◤...'])
    stampBrush(grid, 3, 4, 2, BRUSHES['2x2-rounded'])
    expect(toRows(grid)).toEqual(['222222', '2222◸#', '222◸##', '222###', '22#◤..', '##◤...'])
  })

  it('accepts level 2 next to a level 1 rounded corner', () => {
    const grid = fromRows(['.....', '.◢##.', '.#2#.', '.###.', '.....'])
    expect(respectsStep(grid, 2, 2)).toBe(true)
  })

  it('treats outside the grid as ground', () => {
    const grid = fromRows(['2#', '##'])
    expect(respectsStep(grid, 0, 0)).toBe(false)
  })
})

describe('brush and eraser tools', () => {
  it('brush never lowers a higher level', () => {
    const rows = ['.......', '.#####.', '.#222#.', '.#222#.', '.#222#.', '.#####.', '.......']
    const grid = fromRows(rows)
    applyTool(grid, 3, 3, 'brush', 1, BRUSHES['3x3'])
    expect(toRows(grid)).toEqual(rows)
  })

  it('eraser lowers the selected level by one, with rounded corners', () => {
    const grid = fromRows(['#####', '#####', '#####', '#####', '#####'])
    applyTool(grid, 2, 2, 'eraser', 1, BRUSHES['3x3'])
    expect(toRows(grid)).toEqual(['#####', '#◤.◥#', '#...#', '#◣.◢#', '#####'])
  })

  it('eraser never raises lower ground', () => {
    const rows = ['.....', '.###.', '.###.', '.###.', '.....']
    const grid = fromRows(rows)
    applyTool(grid, 2, 2, 'eraser', 2, BRUSHES['3x3'])
    expect(toRows(grid)).toEqual(rows)
  })

  it('eraser leaves a higher level in place', () => {
    const rows = ['.......', '.#####.', '.#222#.', '.#222#.', '.#222#.', '.#####.', '.......']
    const grid = fromRows(rows)
    applyTool(grid, 3, 3, 'eraser', 1, BRUSHES['3x3'])
    expect(toRows(grid)).toEqual(rows)
  })

  // Cells more than one level apart after a bad import (campsite icon read as terrain).
  const broken = ['#######', '##2..##', '#2232##', '#222.##', '#######']

  it('eraser lowers a cell that shrinks a gap of more than one level', () => {
    const grid = fromRows(broken)
    applyTool(grid, 3, 2, 'eraser', 3, BRUSHES['1x1'])
    expect(toRows(grid)).toEqual(['#######', '##2..##', '#2222##', '#222.##', '#######'])
    applyTool(grid, 3, 2, 'eraser', 2, squareBrush(5, false))
    expect(toRows(grid)).toEqual(['#######', '###..##', '#######', '####.##', '#######'])
  })

  it('brush raises a hole that shrinks a gap of more than one level', () => {
    const grid = fromRows(broken)
    applyTool(grid, 3, 1, 'brush', 1, BRUSHES['1x1'])
    expect(toRows(grid)).toEqual(['#######', '##2#.##', '#2232##', '#222.##', '#######'])
  })
})

describe('water', () => {
  const one = BRUSHES['1x1']

  it('places a single water cell and a river one cell wide', () => {
    const grid = createGrid(7, 5)
    stampWater(grid, 1, 1, one, true)
    for (let x = 1; x <= 5; x++) stampWater(grid, x, 3, one, true)
    expect(toRows(grid)).toEqual(['.......', '.~.....', '.......', '.~~~~~.', '.......'])
  })

  it('keeps two water cells that touch by a corner apart', () => {
    const grid = createGrid(4, 4)
    stampWater(grid, 1, 1, one, true)
    stampWater(grid, 2, 2, one, true)
    expect(toRows(grid)).toEqual(['....', '.~..', '..~.', '....'])
  })

  it('digs a rounded pond with the 3x3 brush', () => {
    const grid = createGrid(5, 5)
    stampWater(grid, 2, 2, BRUSHES['3x3'], true)
    expect(toRows(grid)).toEqual(['.....', '.↘~↙.', '.~~~.', '.↗~↖.', '.....'])
  })

  it('rounds the outer and inner corners of an L', () => {
    const grid = fromRows(['.....', '.~~..', '.~...', '.....'])
    stampWater(grid, 1, 1, BRUSHES['2x2-rounded'], false)
    stampWater(grid, 2, 2, BRUSHES['2x2-rounded'], true)
    expect(toRows(grid)).toEqual(['.....', '.↘~..', '.~↖..', '.....'])
  })

  it('cannot round the end of a river one cell wide', () => {
    const grid = fromRows(['.....', '.~~↘.', '.....'])
    expect(isValidWater(grid, 3, 1)).toBe(false)
  })

  it('dries a corner when one of its supports is filled', () => {
    const grid = fromRows(['~↙', '.~'])
    stampWater(grid, 0, 0, one, false)
    expect(toRows(grid)).toEqual(['..', '.~'])
  })

  it('dries both corners of a point', () => {
    const grid = fromRows(['....', '.↘↙.', '.~~.', '....'])
    fixInvalidWater(grid)
    expect(toRows(grid)).toEqual(['....', '....', '.~~.', '....'])
  })

  it('a waterfall that falls onto a side of a corner supports it', () => {
    const rows = ['~~..', '~~↙.', '#≈≈#', '####']
    const grid = fromRows(rows)
    fixInvalidWater(grid)
    expect(toRows(grid)).toEqual(rows)
  })

  it('places water at the foot of a full or rounded cliff', () => {
    const grid = fromRows(['.....', '..##.', '..◢#.', '..##.', '.....'])
    stampWater(grid, 1, 1, one, true)
    stampWater(grid, 1, 2, one, true)
    expect(toRows(grid)).toEqual(['.....', '.~##.', '.~◢#.', '..##.', '.....'])
  })

  it('the brush cannot raise a cliff on water', () => {
    const rows = ['.....', '.~~~.', '.....']
    const grid = fromRows(rows)
    applyTool(grid, 2, 1, 'brush', 1, one)
    expect(toRows(grid)).toEqual(rows)
  })

  it('the eraser cannot break a waterfall', () => {
    const rows = ['.....', '.###.', '.#≈#.', '.....']
    const grid = fromRows(rows)
    applyTool(grid, 2, 2, 'eraser', 1, one)
    expect(toRows(grid)).toEqual(rows)
  })

  it('places water on levels 1 and 2', () => {
    const grid1 = fromRows(['.....', '.###.', '.###.', '.###.', '.....'])
    stampWater(grid1, 2, 2, one, true)
    expect(toRows(grid1)).toEqual(['.....', '.###.', '.#≈#.', '.###.', '.....'])
    const grid2 = fromRows(['#####', '#222#', '#222#', '#222#', '#####'])
    stampWater(grid2, 2, 2, one, true)
    expect(toRows(grid2)).toEqual(['#####', '#222#', '#2≋2#', '#222#', '#####'])
  })

  it('refuses water on level 3', () => {
    const rows = ['22222', '23332', '23332', '23332', '22222']
    const grid = fromRows(rows)
    stampWater(grid, 2, 2, one, true)
    expect(toRows(grid)).toEqual(rows)
  })

  it('makes a waterfall at a cliff edge, with no water below', () => {
    const grid = fromRows(['.....', '.###.', '.###.', '.....'])
    stampWater(grid, 2, 2, one, true)
    expect(toRows(grid)).toEqual(['.....', '.###.', '.#≈#.', '.....'])
  })

  it('refuses a waterfall on a full corner', () => {
    const rows = ['.....', '.###.', '.###.', '.....']
    const grid = fromRows(rows)
    stampWater(grid, 1, 2, one, true)
    expect(toRows(grid)).toEqual(rows)
  })

  it('a water corner is never a waterfall', () => {
    const grid = fromRows(['####', '#≈≈#', '#≈≈#', '....'])
    expect(isValidWater(grid, 2, 2)).toBe(true)
    grid.water[2 * 4 + 2] = Water.NW
    expect(isValidWater(grid, 2, 2)).toBe(false)
  })

  it('finds the side of a waterfall', () => {
    const grid = fromRows(['.....', '.###.', '.#≈#.', '.....'])
    expect(waterfallSide(grid, 2, 2)).toEqual([0, 1])
    expect(waterfallSide(fromRows(['...', '.~.', '...']), 1, 1)).toBeNull()
  })

  it('refuses water on a rounded cliff corner', () => {
    const rows = ['.....', '.◢##.', '.###.', '.###.', '.....']
    const grid = fromRows(rows)
    stampWater(grid, 1, 1, one, true)
    expect(toRows(grid)).toEqual(rows)
  })

  it('chains waterfalls from level 2 to the ground', () => {
    const grid = fromRows(['.......', '.#####.', '.#222#.', '.#222#.', '.#####.', '.......'])
    for (let y = 3; y <= 5; y++) stampWater(grid, 3, y, one, true)
    expect(toRows(grid)).toEqual(['.......', '.#####.', '.#222#.', '.#2≋2#.', '.##≈##.', '...~...'])
  })

  it('the eraser cannot open lower ground at a corner of the water', () => {
    const rows = ['.....', '.###.', '.#≈#.', '.###.', '.....']
    const grid = fromRows(rows)
    applyTool(grid, 3, 1, 'eraser', 1, one)
    expect(toRows(grid)).toEqual(rows)
  })

  it('refuses water next to a rounded cliff corner of its level', () => {
    const grid = fromRows(['.....', '.#◣..', '.#≈#.', '.###.', '.....'])
    expect(isValidWater(grid, 2, 2)).toBe(false)
  })

  it('water on the dry side of a corner fills it', () => {
    const grid = fromRows(['....', '.~↙.', '.~~.'])
    stampWater(grid, 2, 0, one, true)
    expect(toRows(grid)).toEqual(['..~.', '.~~.', '.~~.'])
  })

  it('a V notch of water corners fills both', () => {
    const grid = fromRows(['~↙↘~', '~~~~'])
    fixInvalidWater(grid)
    expect(toRows(grid)).toEqual(['~~~~', '~~~~'])
  })
})

describe('floors', () => {
  const one = BRUSHES['1x1']
  const rounded = BRUSHES['2x2-rounded']

  it('lays a rounded square with the 3x3 brush', () => {
    const grid = createGrid(5, 5)
    stampFloor(grid, 2, 2, BRUSHES['3x3'], Floor.Stone)
    expect(toRows(grid)).toEqual(['.....', '.▗p▖.', '.ppp.', '.▝p▘.', '.....'])
  })

  it('the 2x2 rounded brush lays a round on grass, its corners support each other', () => {
    const grid = createGrid(4, 4)
    stampFloor(grid, 2, 2, rounded, Floor.Stone)
    expect(toRows(grid)).toEqual(['....', '.▗▖.', '.▝▘.', '....'])
  })

  it('rounds both cells at the end of a path two cells wide (half circle)', () => {
    const grid = fromRows(['....', '.pp.', '.pp.', '.pp.'])
    stampFloor(grid, 1, 1, rounded, Floor.None)
    stampFloor(grid, 3, 1, rounded, Floor.None)
    expect(toRows(grid)).toEqual(['....', '.▗▖.', '.pp.', '.pp.'])
  })

  it('rounds the inner corner of an L', () => {
    const grid = fromRows(['pp', 'p.'])
    stampFloor(grid, 1, 1, rounded, Floor.Stone)
    expect(toRows(grid)).toEqual(['pp', 'p▘'])
  })

  it('cannot round the end of a path one cell wide', () => {
    const grid = fromRows(['.....', '.ppp.', '.....'])
    stampFloor(grid, 4, 2, rounded, Floor.None)
    expect(toRows(grid)).toEqual(['.....', '.pp..', '.....'])
  })

  it('keeps a corner when its supports are removed', () => {
    const grid = fromRows(['pp', 'p▘'])
    stampFloor(grid, 1, 0, one, Floor.None)
    stampFloor(grid, 0, 1, one, Floor.None)
    expect(toRows(grid)).toEqual(['p.', '.▘'])
  })

  it('a corner stays when a cliff rises on its support', () => {
    const grid = fromRows(['.pp.', '.p▘.', '....', '....'])
    applyTool(grid, 2, 0, 'brush', 1, one)
    expect(toRows(grid)).toEqual(['.p#.', '.p▘.', '....', '....'])
  })

  it('floor on the empty side of a corner fills it', () => {
    const grid = fromRows(['....', '.p▖.', '.pp.'])
    stampFloor(grid, 2, 0, one, Floor.Stone)
    expect(toRows(grid)).toEqual(['..p.', '.pp.', '.pp.'])
  })

  it('no floor on a rounded cliff corner', () => {
    const grid = fromRows(['....', '.◢#.', '.##.', '....'])
    stampFloor(grid, 1, 1, one, Floor.Stone)
    stampFloor(grid, 2, 1, one, Floor.Stone)
    expect(toRows(grid)).toEqual(['....', '.◢P.', '.##.', '....'])
  })

  it('raising or lowering the terrain removes the floor', () => {
    const raised = fromRows(['ppp', 'ppp', 'ppp'])
    applyTool(raised, 1, 1, 'brush', 1, one)
    expect(toRows(raised)).toEqual(['ppp', 'p#p', 'ppp'])
    const lowered = fromRows(['....', '.PP.', '.PP.', '....'])
    applyTool(lowered, 1, 1, 'eraser', 1, one)
    expect(toRows(lowered)).toEqual(['....', '..P.', '.PP.', '....'])
  })

  it('water removes the floor', () => {
    const grid = fromRows(['ppp', 'ppp', 'ppp'])
    stampWater(grid, 1, 1, one, true)
    expect(toRows(grid)).toEqual(['ppp', 'p~p', 'ppp'])
  })

  it('a corner needs supports of its own type', () => {
    const rows = ['tt', 't.']
    const grid = fromRows(rows)
    stampFloor(grid, 1, 1, rounded, Floor.Stone)
    expect(toRows(grid)).toEqual(rows)
  })

  it('another type does not fill a corner', () => {
    const grid = fromRows(['....', '.p▖.', '.pp.'])
    stampFloor(grid, 2, 0, one, Floor.Dirt)
    expect(toRows(grid)).toEqual(['..t.', '.p▖.', '.pp.'])
  })

  it('a V notch of corners fills both', () => {
    const grid = fromRows(['p▖▗p', 'pppp'])
    fixInvalidFloors(grid)
    expect(toRows(grid)).toEqual(['pppp', 'pppp'])
  })

  it('a corner needs supports of its own level', () => {
    const rows = ['PP', 'P.']
    const grid = fromRows(rows)
    stampFloor(grid, 1, 1, rounded, Floor.Stone)
    expect(toRows(grid)).toEqual(rows)
  })

  it('the brush replaces another type, the eraser removes every type', () => {
    const grid = fromRows(['ttt', 'ppp'])
    stampFloor(grid, 1, 0, one, Floor.Stone)
    expect(toRows(grid)).toEqual(['tpt', 'ppp'])
    stampFloor(grid, 1, 1, BRUSHES['2x2'], Floor.None)
    expect(toRows(grid)).toEqual(['..t', '..p'])
  })

  it('the rounded eraser keeps the outer triangle of its corners', () => {
    const grid = fromRows(['ppppp', 'ppppp', 'ppppp', 'ppppp', 'ppppp'])
    stampFloor(grid, 2, 2, BRUSHES['3x3'], Floor.None)
    expect(toRows(grid)).toEqual(['ppppp', 'p▘.▝p', 'p...p', 'p▖.▗p', 'ppppp'])
  })

  it('no floor on water, even on the dry half of a corner', () => {
    const rows = ['~↙', '~~']
    const grid = fromRows(rows)
    stampFloor(grid, 1, 0, one, Floor.Stone)
    expect(toRows(grid)).toEqual(rows)
  })

  it('no floor on level 3', () => {
    const rows = ['22222', '23332', '23332', '23332', '22222']
    const grid = fromRows(rows)
    stampFloor(grid, 2, 2, one, Floor.Stone)
    expect(toRows(grid)).toEqual(rows)
  })
})
