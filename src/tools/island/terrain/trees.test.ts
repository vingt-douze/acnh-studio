import { describe, expect, it } from 'vitest'
import { type Brush, applyTool, squareBrush } from './brush'
import { buildingRefusal } from './buildings'
import { stampIsland, stampShore } from './coast'
import { stampFloor } from './floor'
import { Cover, Floor, type Grid, Shape, Water, createGrid } from './grid'
import { createHistory, record, snapshot, undo } from './history'
import { inclineRefusal } from './infraPlacement'
import type { Incline } from './infrastructure'
import { moveSelection, refusedInSelection, removeSelection, selectInRect } from './selection'
import { canPlaceTree, placeTree, stepChoice, treeAt, treeRefusal } from './trees'
import { stampWater } from './water'

const SIZE = 20
const at = (x: number, y: number) => y * SIZE + x
const one = squareBrush(1, false)

// Level 1 land, with a beach on the 3 bottom rows.
function islandGrid(): Grid {
  const grid = createGrid(SIZE, SIZE)
  grid.levels.fill(1)
  grid.levels.fill(0, at(0, SIZE - 3))
  grid.island.fill(Cover.None, at(0, SIZE - 3))
  grid.beach.fill(Cover.Full, at(0, SIZE - 3))
  return grid
}

describe('the ground under a tree', () => {
  it('plants the hardwood and the cedar on grass, not on the beach', () => {
    const grid = islandGrid()
    expect(canPlaceTree(grid, 'hardwood', 5, 5)).toBe(true)
    expect(canPlaceTree(grid, 'cedar', 5, 5)).toBe(true)
    expect(treeRefusal(grid, 'hardwood', 5, 18)).toBe('notGrass')
  })

  it('plants the palm on the beach or a full sand path only', () => {
    const grid = islandGrid()
    expect(canPlaceTree(grid, 'palm', 5, 18)).toBe(true)
    expect(treeRefusal(grid, 'palm', 5, 5)).toBe('notSand')
    grid.floors[at(5, 5)] = Floor.Sand
    expect(canPlaceTree(grid, 'palm', 5, 5)).toBe(true)
    grid.floorShapes[at(5, 5)] = Shape.NW
    expect(treeRefusal(grid, 'palm', 5, 5)).toBe('path')
  })

  // The sand next to the grass is a slope.
  it('refuses the slope between grass and beach, in both modes', () => {
    const grid = islandGrid()
    expect(treeRefusal(grid, 'palm', 5, SIZE - 3)).toBe('beachSlope')
    expect(treeRefusal(grid, 'palm', 5, SIZE - 3, -1, true)).toBe('beachSlope')
    expect(canPlaceTree(grid, 'palm', 5, SIZE - 2)).toBe(true)
  })

  it('refuses the rocks, the ocean, water, a cliff corner and a path', () => {
    const grid = islandGrid()
    grid.rocks[at(2, 18)] = Cover.Full
    expect(treeRefusal(grid, 'palm', 2, 18)).toBe('notSand')
    grid.beach[at(3, 18)] = Cover.None
    expect(treeRefusal(grid, 'palm', 3, 18)).toBe('notSand')
    grid.water[at(4, 4)] = Water.Full
    expect(treeRefusal(grid, 'hardwood', 4, 4)).toBe('water')
    grid.shapes[at(6, 4)] = Shape.NE
    expect(treeRefusal(grid, 'hardwood', 6, 4)).toBe('slope')
    grid.floors[at(8, 4)] = Floor.Stone
    expect(treeRefusal(grid, 'cedar', 8, 4)).toBe('path')
  })

  it('stands on flat land up to level 2', () => {
    const grid = islandGrid()
    grid.levels.fill(2, 0, at(0, 4))
    expect(canPlaceTree(grid, 'cedar', 5, 2)).toBe(true)
  })
})

describe('no tree on level 3', () => {
  it('refuses level 3, it is out of reach', () => {
    const grid = islandGrid()
    grid.levels.fill(3, 0, at(0, 4))
    expect(treeRefusal(grid, 'cedar', 5, 1)).toBe('tooHigh')
  })
})

describe('room for a tree', () => {
  it('takes one cell', () => {
    const grid = islandGrid()
    expect(placeTree(grid, 'hardwood', 5, 5)).toBeUndefined()
    expect(placeTree(grid, 'cedar', 5, 5)).toBe('taken')
    expect(placeTree(grid, 'cedar', 7, 5)).toBeUndefined()
    expect(treeAt(grid, 7, 5)).toBe(1)
    expect(treeRefusal(grid, 'hardwood', -1, 5)).toBe('outside')
  })

  it('stays off a building and the row in front of it', () => {
    const grid = islandGrid()
    grid.buildings = [{ type: 'playerTent', x: 4, y: 4 }]
    // The 5×4 tent covers x 4 to 8 and rows 4 to 7; row 8 is in front of it.
    expect(treeRefusal(grid, 'hardwood', 5, 7)).toBe('taken')
    expect(treeRefusal(grid, 'hardwood', 5, 8)).toBe('blocksAccess')
    expect(treeRefusal(grid, 'hardwood', 9, 5)).toBe('crowded')
    expect(canPlaceTree(grid, 'hardwood', 10, 5)).toBe(true)
  })

  it('stays off an incline and the 2 cells in front of its foot', () => {
    const grid = islandGrid()
    grid.levels.fill(2, 0, at(0, 6))
    const incline: Incline = { type: 'natural', side: 'n', x: 5, y: 5 }
    grid.inclines = [incline]
    expect(treeRefusal(grid, 'hardwood', 5, 7)).toBe('taken')
    expect(treeRefusal(grid, 'hardwood', 5, 9)).toBe('blocksAccess')
    expect(canPlaceTree(grid, 'hardwood', 5, 10)).toBe(true)
  })

  it('keeps buildings and inclines off a tree', () => {
    const grid = islandGrid()
    placeTree(grid, 'hardwood', 5, 5)
    expect(buildingRefusal(grid, 'playerTent', 4, 4)).toBe('tree')
    // The tree in front of the tent's door.
    expect(buildingRefusal(grid, 'playerTent', 4, 1)).toBe('tree')
    // Nor next to it.
    expect(buildingRefusal(grid, 'playerTent', 6, 4)).toBe('tree')
    expect(buildingRefusal(grid, 'playerTent', 7, 4)).toBeUndefined()
    // The incline takes rows y to y + 3: at y = 1, its foot is next to the tree.
    grid.levels.fill(2, 0, at(0, 3))
    expect(inclineRefusal(grid, { type: 'natural', side: 'n', x: 5, y: 2 })).toBe('taken')
    grid.levels.fill(1, at(0, 2), at(0, 3))
    expect(inclineRefusal(grid, { type: 'natural', side: 'n', x: 5, y: 1 })).toBe('taken')
  })
})

describe('a free cell all around a tree', () => {
  it('keeps a gap of one cell to another tree, diagonals too', () => {
    const grid = islandGrid()
    placeTree(grid, 'hardwood', 5, 5)
    expect(treeRefusal(grid, 'cedar', 6, 5)).toBe('crowded')
    expect(treeRefusal(grid, 'cedar', 6, 6)).toBe('crowded')
    expect(canPlaceTree(grid, 'cedar', 7, 7)).toBe(true)
  })

  it('refuses a cliff around: a cliff of 1×1, the top and the foot of a cliff', () => {
    const grid = islandGrid()
    grid.levels[at(5, 5)] = 2
    expect(treeRefusal(grid, 'hardwood', 5, 5)).toBe('crowded')
    expect(treeRefusal(grid, 'hardwood', 5, 6)).toBe('crowded')
    grid.levels.fill(2, at(0, 4), at(0, 7))
    expect(canPlaceTree(grid, 'hardwood', 5, 5)).toBe(true)
    grid.shapes[at(6, 4)] = Shape.NE
    expect(treeRefusal(grid, 'hardwood', 5, 5)).toBe('crowded')
  })

  it('refuses water, the ocean and the rocks around, and allows a path', () => {
    const grid = islandGrid()
    grid.water[at(6, 5)] = Water.Full
    expect(treeRefusal(grid, 'hardwood', 5, 5)).toBe('crowded')
    grid.floors[at(10, 6)] = Floor.Stone
    expect(canPlaceTree(grid, 'hardwood', 10, 5)).toBe(true)
    grid.beach[at(9, 19)] = Cover.None
    expect(treeRefusal(grid, 'palm', 8, 18)).toBe('crowded')
    grid.rocks[at(3, 19)] = Cover.Full
    expect(treeRefusal(grid, 'palm', 3, 18)).toBe('crowded')
    expect(canPlaceTree(grid, 'palm', 13, 18)).toBe(true)
  })

  it('refuses an incline next to the tree', () => {
    const grid = islandGrid()
    grid.levels.fill(2, 0, at(0, 6))
    grid.inclines = [{ type: 'natural', side: 'n', x: 5, y: 5 }]
    // The 2×4 incline covers x 5 and 6, rows 5 to 8.
    expect(treeRefusal(grid, 'hardwood', 7, 7)).toBe('crowded')
    expect(canPlaceTree(grid, 'hardwood', 8, 7)).toBe(true)
  })

  it('allows a corner half a cell wide, its other half a lower cliff or water', () => {
    const grid = islandGrid()
    grid.shapes[at(6, 4)] = Shape.SW
    expect(canPlaceTree(grid, 'hardwood', 5, 5)).toBe(true)
    grid.levels[at(6, 4)] = 2
    expect(treeRefusal(grid, 'hardwood', 5, 5)).toBe('crowded')
    grid.levels[at(6, 4)] = 1
    grid.shapes[at(6, 4)] = Shape.Full
    grid.water[at(6, 4)] = Water.NE
    expect(canPlaceTree(grid, 'hardwood', 5, 5)).toBe(true)
    grid.water[at(6, 4)] = Water.SW
    expect(treeRefusal(grid, 'hardwood', 5, 5)).toBe('crowded')
    grid.water[at(6, 4)] = Water.Dry
    grid.shapes[at(6, 5)] = Shape.SW
    expect(treeRefusal(grid, 'hardwood', 5, 5)).toBe('crowded')
  })

  it('refuses a tree at the edge of the grid', () => {
    const grid = islandGrid()
    expect(treeRefusal(grid, 'hardwood', 0, 5)).toBe('crowded')
  })

  it('moves a tree by one cell, its old cell is free', () => {
    const grid = islandGrid()
    placeTree(grid, 'hardwood', 5, 5)
    const moved = moveSelection(grid, [grid.trees[0]], 1, 0)
    expect(refusedInSelection(grid, moved)).toEqual([])
  })
})

describe('fruit trees, bamboo and bushes', () => {
  it('plants the fruit tree like the hardwood, on grass only', () => {
    const grid = islandGrid()
    expect(canPlaceTree(grid, 'fruit', 5, 5)).toBe(true)
    expect(treeRefusal(grid, 'fruit', 5, 18)).toBe('notGrass')
    expect(placeTree(grid, 'fruit', 5, 5)).toBeUndefined()
    expect(treeRefusal(grid, 'fruit', 6, 6)).toBe('crowded')
  })

  it('keeps the fruit, the flower colour and the vegetable on their own plant only, apples, pink and carrots by default', () => {
    const grid = islandGrid()
    const choice = { fruit: 'pear', color: 'black', crop: 'wheat' } as const
    placeTree(grid, 'fruit', 5, 5, { ...choice, fruit: 'cherry' })
    placeTree(grid, 'fruit', 10, 5)
    placeTree(grid, 'hardwood', 15, 5, choice)
    placeTree(grid, 'flowers', 5, 10, choice)
    placeTree(grid, 'flowers', 6, 10)
    placeTree(grid, 'crops', 7, 10, choice)
    placeTree(grid, 'crops', 8, 10)
    expect(grid.trees).toEqual([
      { type: 'fruit', x: 5, y: 5, fruit: 'cherry' },
      { type: 'fruit', x: 10, y: 5, fruit: 'apple' },
      { type: 'hardwood', x: 15, y: 5 },
      { type: 'flowers', x: 5, y: 10, color: 'black' },
      { type: 'flowers', x: 6, y: 10, color: 'pink' },
      { type: 'crops', x: 7, y: 10, crop: 'wheat' },
      { type: 'crops', x: 8, y: 10, crop: 'carrot' },
    ])
  })

  it('switches the fruit, the flower colour or the vegetable both ways, going round', () => {
    const choice = { fruit: 'apple', color: 'red', crop: 'carrot' } as const
    expect(stepChoice('fruit', choice, 1)).toEqual({ ...choice, fruit: 'pear' })
    expect(stepChoice('fruit', choice, -1)).toEqual({ ...choice, fruit: 'peach' })
    expect(stepChoice('fruit', { ...choice, fruit: 'peach' }, 1)).toEqual(choice)
    expect(stepChoice('flowers', choice, 1)).toEqual({ ...choice, color: 'yellow' })
    expect(stepChoice('flowers', choice, -1)).toEqual({ ...choice, color: 'black' })
    expect(stepChoice('crops', choice, 1)).toEqual({ ...choice, crop: 'potato' })
    expect(stepChoice('crops', choice, -1)).toEqual({ ...choice, crop: 'wheat' })
    expect(stepChoice('hardwood', choice, 1)).toBeUndefined()
  })

  it('plants the bamboo on grass or a full sand path, not on the beach', () => {
    const grid = islandGrid()
    expect(canPlaceTree(grid, 'bamboo', 5, 5)).toBe(true)
    expect(treeRefusal(grid, 'bamboo', 5, 18)).toBe('notGrass')
    grid.floors[at(10, 5)] = Floor.Sand
    expect(canPlaceTree(grid, 'bamboo', 10, 5)).toBe(true)
    grid.floors[at(10, 10)] = Floor.Stone
    expect(treeRefusal(grid, 'bamboo', 10, 10)).toBe('path')
    placeTree(grid, 'bamboo', 5, 5)
    expect(treeRefusal(grid, 'bamboo', 6, 5)).toBe('crowded')
  })

  it('plants a bush on grass, with no free cell around it', () => {
    const grid = islandGrid()
    expect(treeRefusal(grid, 'bush', 5, 18)).toBe('notGrass')
    expect(canPlaceTree(grid, 'bush', 0, 5)).toBe(true)
    grid.levels[at(6, 5)] = 2
    grid.water[at(4, 5)] = Water.Full
    expect(placeTree(grid, 'bush', 5, 5)).toBeUndefined()
    expect(placeTree(grid, 'bush', 5, 6)).toBeUndefined()
    expect(placeTree(grid, 'bush', 5, 16)).toBeUndefined()
    expect(treeRefusal(grid, 'bush', 5, 5)).toBe('taken')
  })

  it('lets a bush and a tree stand side by side', () => {
    const grid = islandGrid()
    placeTree(grid, 'bush', 5, 5)
    expect(placeTree(grid, 'hardwood', 6, 6)).toBeUndefined()
    expect(placeTree(grid, 'bush', 7, 7)).toBeUndefined()
  })

  it('lets a building next to a bush, not in front of it', () => {
    const grid = islandGrid()
    placeTree(grid, 'bush', 9, 5)
    // The 5×4 tent at 4,4 covers x 4 to 8 and rows 4 to 7.
    expect(buildingRefusal(grid, 'playerTent', 4, 4)).toBeUndefined()
    grid.buildings = [{ type: 'playerTent', x: 4, y: 4 }]
    expect(treeRefusal(grid, 'bush', 5, 8)).toBe('blocksAccess')
    expect(canPlaceTree(grid, 'bush', 9, 8)).toBe(true)
  })

  it('the tools change the cells around a bush, not its own cell', () => {
    const grid = islandGrid()
    placeTree(grid, 'bush', 5, 5)
    applyTool(grid, 5, 5, 'brush', 2, one)
    applyTool(grid, 6, 5, 'brush', 2, one)
    expect(grid.levels[at(5, 5)]).toBe(1)
    expect(grid.levels[at(6, 5)]).toBe(2)
  })
})

describe('weeds, crops and flowers', () => {
  it('plants them on grass, not on a path or level 3', () => {
    const grid = islandGrid()
    grid.floors[at(8, 4)] = Floor.Dirt
    grid.floors[at(12, 4)] = Floor.Sand
    grid.levels[at(10, 4)] = 3
    for (const type of ['weeds', 'crops', 'flowers'] as const) {
      expect(canPlaceTree(grid, type, 5, 5)).toBe(true)
      expect(treeRefusal(grid, type, 8, 4)).toBe('path')
      expect(treeRefusal(grid, type, 12, 4)).toBe('path')
      expect(treeRefusal(grid, type, 10, 4)).toBe('tooHigh')
    }
  })

  it('plants weeds and flowers on the beach, not crops', () => {
    const grid = islandGrid()
    grid.floors[at(8, 18)] = Floor.Custom
    grid.beach[at(10, 19)] = Cover.None
    expect(treeRefusal(grid, 'crops', 5, 18)).toBe('notGrass')
    for (const type of ['weeds', 'flowers'] as const) {
      expect(canPlaceTree(grid, type, 5, 18)).toBe(true)
      expect(treeRefusal(grid, type, 5, 17)).toBe('beachSlope')
      expect(treeRefusal(grid, type, 8, 18)).toBe('path')
      expect(treeRefusal(grid, type, 10, 19)).toBe('offIsland')
    }
  })

  it('lays a custom design on the beach, not a game path, nor on the slope', () => {
    const grid = islandGrid()
    stampFloor(grid, 5, 18, one, Floor.Custom)
    stampFloor(grid, 7, 18, one, Floor.Stone)
    stampFloor(grid, 9, 17, one, Floor.Custom)
    expect([grid.floors[at(5, 18)], grid.floors[at(7, 18)], grid.floors[at(9, 17)]]).toEqual([Floor.Custom, Floor.None, Floor.None])
    stampShore(grid, 5, 18, one, 'beach', true)
    expect(grid.floors[at(5, 18)]).toBe(Floor.Custom)
    stampFloor(grid, 5, 18, one, Floor.None)
    expect(grid.floors[at(5, 18)]).toBe(Floor.None)
  })

  it('fills a bed cell by cell, against a cliff, water, a tree or a bush', () => {
    const grid = islandGrid()
    grid.levels[at(9, 5)] = 2
    grid.water[at(5, 4)] = Water.Full
    placeTree(grid, 'hardwood', 5, 9)
    placeTree(grid, 'bush', 4, 5)
    for (let x = 5; x <= 8; x++) {
      expect(placeTree(grid, 'crops', x, 5)).toBeUndefined()
      expect(placeTree(grid, 'flowers', x, 8)).toBeUndefined()
      expect(placeTree(grid, 'weeds', x, 10)).toBeUndefined()
    }
    expect(treeRefusal(grid, 'flowers', 6, 5)).toBe('taken')
  })

  it('stays off the row in front of a building', () => {
    const grid = islandGrid()
    grid.buildings = [{ type: 'playerTent', x: 4, y: 4 }]
    expect(treeRefusal(grid, 'flowers', 5, 8)).toBe('blocksAccess')
    expect(treeRefusal(grid, 'crops', 6, 8)).toBe('blocksAccess')
  })
})

describe('the tools leave a tree cell as it is', () => {
  it('keeps the terrain, the water and the path under a tree', () => {
    const grid = islandGrid()
    placeTree(grid, 'hardwood', 5, 5)
    applyTool(grid, 5, 5, 'brush', 2, one)
    applyTool(grid, 5, 5, 'eraser', 1, one)
    stampWater(grid, 5, 5, one, true)
    stampFloor(grid, 5, 5, one, Floor.Stone)
    expect(grid.levels[at(5, 5)]).toBe(1)
    expect(grid.water[at(5, 5)]).toBe(Water.Dry)
    expect(grid.floors[at(5, 5)]).toBe(Floor.None)
    // Nor around it. The rest of the stroke still paints.
    applyTool(grid, 6, 5, 'brush', 2, one)
    stampWater(grid, 4, 4, one, true)
    expect(grid.levels[at(6, 5)]).toBe(1)
    expect(grid.water[at(4, 4)]).toBe(Water.Dry)
    applyTool(grid, 8, 5, 'brush', 2, one)
    expect(grid.levels[at(8, 5)]).toBe(2)
    stampFloor(grid, 6, 5, one, Floor.Stone)
    expect(grid.floors[at(6, 5)]).toBe(Floor.Stone)
  })

  it('lets a corner of the 3×3 become half water or half a lower cliff', () => {
    const grid = islandGrid()
    grid.levels.fill(0, 0, at(0, 4))
    grid.levels.fill(0, at(7, 4), at(SIZE, 4))
    placeTree(grid, 'hardwood', 5, 5)
    const cornerNE: Brush = { size: 2, rounded: true, cells: [{ dx: 0, dy: 0, corner: Shape.NE }] }
    applyTool(grid, 6, 4, 'eraser', 1, one)
    expect(grid.levels[at(6, 4)]).toBe(1)
    applyTool(grid, 6, 4, 'eraser', 1, cornerNE)
    expect([grid.levels[at(6, 4)], grid.shapes[at(6, 4)]]).toEqual([1, Shape.SW])
    expect(canPlaceTree(grid, 'hardwood', 5, 5, 0)).toBe(true)

    const river = islandGrid()
    for (const [x, y] of [[6, 3], [7, 3], [7, 4]]) river.water[at(x, y)] = Water.Full
    placeTree(river, 'hardwood', 5, 5)
    stampWater(river, 6, 4, one, true)
    expect(river.water[at(6, 4)]).toBe(Water.Dry)
    stampWater(river, 6, 4, cornerNE, true)
    expect(river.water[at(6, 4)]).toBe(Water.NE)
    expect(canPlaceTree(river, 'hardwood', 5, 5, 0)).toBe(true)
  })

  it('keeps the beach and the sand path under a palm', () => {
    const grid = islandGrid()
    placeTree(grid, 'palm', 5, 18)
    stampIsland(grid, 5, 18, one, true)
    stampShore(grid, 5, 18, one, 'beach', false)
    stampShore(grid, 5, 18, one, 'rocks', true)
    expect([grid.island[at(5, 18)], grid.beach[at(5, 18)], grid.rocks[at(5, 18)]]).toEqual([
      Cover.None,
      Cover.Full,
      Cover.None,
    ])
    grid.floors[at(5, 5)] = Floor.Sand
    placeTree(grid, 'palm', 5, 5)
    stampFloor(grid, 5, 5, one, Floor.None)
    expect(grid.floors[at(5, 5)]).toBe(Floor.Sand)
  })
})

describe('placed trees', () => {
  it('undoes a planting', () => {
    const grid = islandGrid()
    const history = createHistory()
    const before = snapshot(grid)
    placeTree(grid, 'cedar', 5, 5)
    expect(record(history, grid, before)).toBe(true)
    undo(history, grid)
    expect(grid.trees).toEqual([])
  })

  it('is selected, moved with the group, refused and removed', () => {
    const grid = islandGrid()
    placeTree(grid, 'hardwood', 5, 5)
    placeTree(grid, 'palm', 5, 18)
    const selection = selectInRect(grid, [4, 4], [6, 6])
    expect(selection).toEqual([grid.trees[0]])
    const moved = moveSelection(grid, selection, 2, 0)
    expect(grid.trees[0]).toEqual({ type: 'hardwood', x: 7, y: 5 })
    expect(refusedInSelection(grid, moved)).toEqual([])
    const onBeach = moveSelection(grid, moved, 0, 13)
    expect(refusedInSelection(grid, onBeach)).toEqual(onBeach)
    removeSelection(grid, onBeach)
    expect(grid.trees).toEqual([{ type: 'palm', x: 5, y: 18 }])
  })
})

describe('Pro mode', () => {
  it('plants any tree on grass, the beach, a path or level 3, side by side', () => {
    const grid = islandGrid()
    grid.levels.fill(3, 0, at(0, 3))
    grid.floors[at(8, 8)] = Floor.Stone
    expect(placeTree(grid, 'hardwood', 5, 18, {}, true)).toBeUndefined()
    expect(placeTree(grid, 'palm', 5, 5, {}, true)).toBeUndefined()
    expect(placeTree(grid, 'cedar', 6, 5, {}, true)).toBeUndefined()
    expect(placeTree(grid, 'cedar', 5, 1, {}, true)).toBeUndefined()
    expect(placeTree(grid, 'cedar', 8, 8, {}, true)).toBeUndefined()
    expect(treeRefusal(grid, 'cedar', 7, 5)).toBe('crowded')
  })

  it('lets a tree in front of a building, and still keeps it off water, a slope, the rocks and the ocean', () => {
    const grid = islandGrid()
    grid.buildings = [{ type: 'playerTent', x: 4, y: 4 }]
    expect(treeRefusal(grid, 'hardwood', 5, 8, -1, true)).toBeUndefined()
    expect(treeRefusal(grid, 'hardwood', 5, 7, -1, true)).toBe('taken')
    grid.water[at(12, 4)] = Water.Full
    expect(treeRefusal(grid, 'hardwood', 12, 4, -1, true)).toBe('water')
    grid.shapes[at(14, 4)] = Shape.NE
    expect(treeRefusal(grid, 'hardwood', 14, 4, -1, true)).toBe('slope')
    grid.rocks[at(2, 18)] = Cover.Full
    expect(treeRefusal(grid, 'palm', 2, 18, -1, true)).toBe('offIsland')
    grid.beach[at(3, 18)] = Cover.None
    expect(treeRefusal(grid, 'palm', 3, 18, -1, true)).toBe('offIsland')
  })
})

describe('the rock', () => {
  it('stops at 6 per island, outside Pro mode', () => {
    const grid = islandGrid()
    for (let x = 0; x < 6; x++) expect(placeTree(grid, 'rock', x * 2, 2)).toBeUndefined()
    expect(treeRefusal(grid, 'rock', 2, 6)).toBe('limit')
    expect(treeRefusal(grid, 'rock', 1, 6, 0)).toBeUndefined()
    expect(treeRefusal(grid, 'bush', 2, 6)).toBeUndefined()
    expect(treeRefusal(grid, 'rock', 2, 6, -1, true)).toBeUndefined()
  })
})
