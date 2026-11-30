import { describe, expect, it } from 'vitest'
import { applyTool, type Brush, squareBrush } from './brush'
import { canPlaceBuilding } from './buildings'
import { fixInvalidShore, foamCover, sandKinds, slopeCover, stampIsland, stampRockSlope, stampShore, stampTallRock, wetCover } from './coast'
import { stampFloor } from './floor'
import { Cover, type Grid, Floor, Water, createGrid } from './grid'
import { stampWater } from './water'

// Whole cells only. `.` island, `o` ocean, `s` beach, `r` rocks on the ocean, `R` rocks on the beach.
const LEGEND: Record<string, { island: Cover; beach: Cover; rocks: Cover }> = {
  '.': { island: Cover.Full, beach: Cover.None, rocks: Cover.None },
  o: { island: Cover.None, beach: Cover.None, rocks: Cover.None },
  s: { island: Cover.None, beach: Cover.Full, rocks: Cover.None },
  r: { island: Cover.None, beach: Cover.None, rocks: Cover.Full },
  R: { island: Cover.None, beach: Cover.Full, rocks: Cover.Full },
}

function fromRows(rows: string[]): Grid {
  const grid = createGrid(rows[0].length, rows.length)
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const i = y * grid.width + x
      grid.island[i] = LEGEND[ch].island
      grid.beach[i] = LEGEND[ch].beach
      grid.rocks[i] = LEGEND[ch].rocks
    }),
  )
  return grid
}

function toRows(grid: Grid): string[] {
  const symbols = Object.entries(LEGEND)
  return Array.from({ length: grid.height }, (_, y) =>
    Array.from({ length: grid.width }, (_, x) => {
      const i = y * grid.width + x
      const found = symbols.find(
        ([, c]) => c.island === grid.island[i] && c.beach === grid.beach[i] && c.rocks === grid.rocks[i],
      )
      return found ? found[0] : '?'
    }).join(''),
  )
}

const ONE = squareBrush(1, false)
const THREE = squareBrush(3, false)

describe('rock slope brush', () => {
  it('lays a slope on the ocean, sand and low rock, without touching grass', () => {
    const grid = fromRows(['osr.'])
    for (let x = 0; x < 4; x++) stampRockSlope(grid, x, 0, ONE, true)
    expect([...grid.rockSlopes]).toEqual([Cover.Full, Cover.Full, Cover.Full, Cover.None])
    expect([...grid.rocks]).toEqual([Cover.Full, Cover.Full, Cover.Full, Cover.None])
  })

  it('erases only the slope and preserves the rock and sand underneath', () => {
    const grid = fromRows(['R'])
    stampRockSlope(grid, 0, 0, ONE, true)
    stampRockSlope(grid, 0, 0, ONE, false)
    expect(grid.rockSlopes[0]).toBe(Cover.None)
    expect(toRows(grid)).toEqual(['R'])
  })

  it('replaces tall rock with a slope and keeps protected building cells unchanged', () => {
    const grid = fromRows(['rrr', 'rrr', 'rrr'])
    grid.tallRocks.fill(Cover.Full)
    stampRockSlope(grid, 1, 1, ONE, true)
    expect(grid.tallRocks[4]).toBe(Cover.None)
    grid.buildings.push({ type: 'playerTent', x: 0, y: 0 })
    const before = grid.rockSlopes.slice()
    stampRockSlope(grid, 0, 0, THREE, true)
    expect(grid.rockSlopes).toEqual(before)
  })
})

describe('island and shore', () => {
  it('erases the island to the ocean, not to the beach', () => {
    const grid = fromRows(['ss...'])
    applyTool(grid, 3, 0, 'eraser', 0, ONE)
    expect(toRows(grid)).toEqual(['ss.o.'])
  })

  it('covers the beach and the rocks with the island', () => {
    const grid = fromRows(['srRo'])
    for (let x = 0; x < 4; x++) applyTool(grid, x, 0, 'brush', 0, ONE)
    expect(toRows(grid)).toEqual(['....'])
  })

  it('lays the beach and the rocks only on the ocean', () => {
    const grid = fromRows(['.oo'])
    for (let x = 0; x < 3; x++) stampShore(grid, x, 0, ONE, 'beach', true)
    stampShore(grid, 0, 0, ONE, 'rocks', true)
    stampShore(grid, 2, 0, ONE, 'rocks', true)
    expect(toRows(grid)).toEqual(['.sR'])
  })

  it('gives back the beach under an erased rock', () => {
    const grid = fromRows(['Rr'])
    stampShore(grid, 0, 0, ONE, 'rocks', false)
    stampShore(grid, 1, 0, ONE, 'rocks', false)
    expect(toRows(grid)).toEqual(['so'])
  })

  it('keeps the outer triangle when a rounded brush erases the island', () => {
    const grid = fromRows(['...', '...', '...'])
    stampIsland(grid, 1, 1, squareBrush(3, true), false)
    expect(grid.island[0]).toBe(Cover.NW)
    expect(grid.island[4]).toBe(Cover.None)
  })

  it('leaves the shore the free triangle of a cut island cell', () => {
    const grid = fromRows(['s'])
    grid.island[0] = Cover.NE
    fixInvalidShore(grid)
    expect(grid.beach[0]).toBe(Cover.SW)
  })

  it('raises cliffs only on the island', () => {
    const grid = fromRows(['ooooo', 'o...o', 'o...o', 'o...o', 'ooooo'])
    applyTool(grid, 1, 1, 'brush', 1, THREE)
    expect(grid.levels[0]).toBe(0)
    expect(grid.levels[6]).toBe(1)
  })

  it('refuses water and floors off the island', () => {
    const grid = fromRows(['o.'])
    stampWater(grid, 0, 0, ONE, true)
    stampFloor(grid, 0, 0, ONE, Floor.Stone)
    stampFloor(grid, 1, 0, ONE, Floor.Stone)
    expect(grid.water[0]).toBe(Water.Dry)
    expect(grid.floors[0]).toBe(Floor.None)
    expect(grid.floors[1]).toBe(Floor.Stone)
  })

  it('removes the floors on an erased island', () => {
    const grid = fromRows(['.'])
    stampFloor(grid, 0, 0, ONE, Floor.Stone)
    applyTool(grid, 0, 0, 'eraser', 0, ONE)
    expect(toRows(grid)).toEqual(['o'])
    expect(grid.floors[0]).toBe(Floor.None)
  })

  it('keeps the island under cliffs and water', () => {
    const grid = fromRows(['..'])
    grid.levels[0] = 1
    grid.water[1] = Water.Full
    applyTool(grid, 0, 0, 'eraser', 0, ONE)
    applyTool(grid, 1, 0, 'eraser', 0, ONE)
    expect(toRows(grid)).toEqual(['..'])
  })

  it('refuses buildings off the island', () => {
    const grid = createGrid(20, 20)
    expect(canPlaceBuilding(grid, 'museum', 5, 5)).toBe(true)
    grid.island[7 * 20 + 8] = Cover.None
    expect(canPlaceBuilding(grid, 'museum', 5, 5)).toBe(false)
  })
})

describe('edges of the island and the beach', () => {
  const at = (grid: Grid, x: number, y: number) => y * grid.width + x

  it('drops the teeth of a beach edge', () => {
    const grid = fromRows(['osss', 'osss', 'osss', 'osss', 'osss'])
    grid.beach[at(grid, 0, 1)] = Cover.NE
    grid.beach[at(grid, 0, 3)] = Cover.SE
    fixInvalidShore(grid)
    expect(toRows(grid)).toEqual(['osss', 'osss', 'osss', 'osss', 'osss'])
  })

  it('does not count the rocks as beach', () => {
    const grid = fromRows(['orr', 'rrr'])
    grid.beach[at(grid, 0, 0)] = Cover.SE
    fixInvalidShore(grid)
    expect(grid.beach[at(grid, 0, 0)]).toBe(Cover.None)
  })

  it('rounds a corner of the island on the ocean', () => {
    const grid = fromRows(['oooo', 'o...', 'o...'])
    fixInvalidShore(grid)
    expect(grid.island[at(grid, 1, 1)]).toBe(Cover.SE)
    expect(grid.beach[at(grid, 1, 1)]).toBe(Cover.None)
  })

  it('gives the cut corner of the island to the beach next to it', () => {
    const grid = fromRows(['..ss', '..ss', 'ssss'])
    fixInvalidShore(grid)
    expect(grid.island[at(grid, 1, 1)]).toBe(Cover.NW)
    expect(grid.beach[at(grid, 1, 1)]).toBe(Cover.SE)
  })

  it('keeps the corner of the island next to a rock', () => {
    const grid = fromRows(['oooo', 'r...', 'R...'])
    fixInvalidShore(grid)
    expect(grid.island[at(grid, 1, 1)]).toBe(Cover.Full)
    expect(grid.beach[at(grid, 1, 1)]).toBe(Cover.None)
  })

  it('does not grow the island into the corner of a rock', () => {
    const grid = fromRows(['or.', 'oo.', 'ooo'])
    fixInvalidShore(grid)
    expect(grid.island[at(grid, 1, 1)]).toBe(Cover.None)
  })

  it('fills the inner corner of the beach', () => {
    const grid = fromRows(['sss', 'soo', 'soo'])
    fixInvalidShore(grid)
    expect(grid.beach[at(grid, 1, 1)]).toBe(Cover.NW)
  })

  it('rounds the inner corners next to a cell that sticks out on the edge of the grid', () => {
    const grid = fromRows(['sssss', 'sssss', 'oosoo'])
    fixInvalidShore(grid)
    expect([1, 2, 3].map((x) => grid.beach[at(grid, x, 2)])).toEqual([Cover.NE, Cover.Full, Cover.NW])
  })

  it('keeps the corners of the grid straight', () => {
    const grid = fromRows(['ss', 'ss'])
    fixInvalidShore(grid)
    expect(toRows(grid)).toEqual(['ss', 'ss'])
  })
})

describe('tall rock', () => {
  const tall = (grid: Grid) => [...grid.tallRocks].join('')

  it('lays tall rock on the sea, the sand or the low rock', () => {
    const grid = fromRows(['ors'])
    for (let x = 0; x < 3; x++) stampTallRock(grid, x, 0, ONE, true)
    // R: rock on the sand, which stays under it.
    expect(toRows(grid)).toEqual(['rrR'])
    expect(tall(grid)).toBe('555')
  })

  it('erases back to low rock, and the low rock eraser removes it', () => {
    const grid = fromRows(['rrr'])
    for (let x = 0; x < 3; x++) stampTallRock(grid, x, 0, ONE, true)
    stampTallRock(grid, 0, 0, ONE, false)
    stampShore(grid, 2, 0, ONE, 'rocks', false)
    expect(toRows(grid)).toEqual(['rro'])
    expect(tall(grid)).toBe('050')
  })

  it('lays a triangle of tall rock in the low rock', () => {
    const grid = fromRows(['r'])
    stampTallRock(grid, 0, 0, { cells: [{ dx: 0, dy: 0, corner: Cover.NE }] } as Brush, true)
    expect([grid.rocks[0], grid.tallRocks[0]]).toEqual([Cover.Full, Cover.NE])
  })

  it('stays inside the rock of the cell', () => {
    const grid = fromRows(['ooo'])
    ;[grid.rocks[1], grid.rocks[2]] = [Cover.SW, Cover.SW]
    ;[grid.tallRocks[0], grid.tallRocks[1], grid.tallRocks[2]] = [Cover.Full, Cover.Full, Cover.NE]
    fixInvalidShore(grid)
    expect(tall(grid)).toBe('040')
  })
})

describe('sand kinds', () => {
  it('guesses the wet sand and the slopes', () => {
    const grid = fromRows(['ooooo', 'sssss', 'sssss', 'sssss', '..s..'])
    const kinds = sandKinds(grid)
    expect(Array.from({ length: 5 }, (_, y) => [...kinds.slice(y * 5, y * 5 + 5)].join(''))).toEqual(['00000', '11111', '10001', '22222', '00200'])
  })

  // Cover of the slope: 5 full, 1 NW. The rules still see the whole corner cell as slope.
  it('keeps the slope in the corner of a cell that touches the island by a corner only', () => {
    const grid = fromRows(['.sss', 'ssss', 'ssss'])
    expect(Array.from({ length: 3 }, (_, y) => Array.from({ length: 4 }, (_, x) => slopeCover(grid, y * 4 + x)).join(''))).toEqual(['0500', '5100', '0000'])
    expect(sandKinds(grid)[5]).toBe(2)
  })

  // The grass triangle above touches the cell below at one corner point only.
  it('keeps the slope in the corner next to a grass triangle', () => {
    const grid = fromRows(['..', 'ss'])
    grid.island[1] = Cover.NW
    grid.beach[1] = Cover.SE
    expect(slopeCover(grid, 3)).toBe(Cover.NW)
  })

  // The ocean in the NW triangle of cell 5 touches cells 6 and 9 at one corner point only.
  it('keeps the wet sand in the corner next to a triangle of ocean', () => {
    const grid = fromRows(['....', '.ss.', '.ss.', '....'])
    grid.beach[5] = Cover.SE
    expect([5, 6, 9, 10].map((i) => wetCover(grid, i))).toEqual([Cover.SE, Cover.NW, Cover.NW, Cover.None])
  })

  // The rules see a rock on the sea as land. The drawing keeps the wet sand under the rock.
  it('sees the sand next to a rock on the sea as wet', () => {
    const grid = fromRows(['sssr', 'sssr', 'sssr'])
    expect(wetCover(grid, 6)).toBe(Cover.Full)
    expect(sandKinds(grid)[6]).toBe(1)
  })

  it('puts the foam on the ocean along the sand, a triangle at a single corner point', () => {
    const grid = fromRows(['ssoo', 'ssoo', 'oooo'])
    expect([2, 3, 6, 8, 9, 10].map((i) => foamCover(grid, i))).toEqual([Cover.Full, Cover.None, Cover.Full, Cover.Full, Cover.Full, Cover.NW])
  })

  it('puts the foam on the ocean half of a cell of sand and under rocks, and none along the island alone', () => {
    const grid = fromRows(['.so', '.ro', '.oo'])
    grid.beach[1] = Cover.NW
    expect([1, 2, 4, 5, 7, 8].map((i) => foamCover(grid, i))).toEqual([Cover.SE, Cover.NW, Cover.NW, Cover.None, Cover.None, Cover.None])
  })

  // Parcel B7 of a real island, x 107 to 108, y 17: the foam had a hole next to the rock, and changed without it.
  it('keeps the same foam under a rock and without it', () => {
    const grid = fromRows(['so', 'oo'])
    grid.beach[0] = Cover.SW
    grid.rocks[0] = Cover.NW
    expect([0, 1, 2, 3].map((i) => foamCover(grid, i))).toEqual([Cover.NE, Cover.SW, Cover.Full, Cover.NW])
    grid.rocks[1] = Cover.NE
    expect(foamCover(grid, 1)).toBe(Cover.SW)
  })

  it('keeps a triangle of foam when a rock covers its corner', () => {
    const grid = fromRows(['so', 'oo'])
    grid.beach[0] = Cover.SW
    for (const rock of [Cover.None, Cover.NW, Cover.NE, Cover.SE, Cover.SW, Cover.Full]) {
      grid.rocks[1] = rock
      expect(foamCover(grid, 1)).toBe(Cover.SW)
    }
  })

  // The 7 river pieces of the game: no sand next to the river alone is a slope (58 cells).
  it('puts no slope along the water on the island, and keeps it along the grass half of a cell of water', () => {
    const grid = fromRows(['...', 'sss'])
    ;[grid.water[0], grid.water[1], grid.water[2]] = [Water.Full, Water.Full, Water.NW]
    expect([3, 4, 5].map((i) => slopeCover(grid, i))).toEqual([Cover.None, Cover.NE, Cover.Full])
  })

  it('calculates the slope from the grass', () => {
    const grid = fromRows(['.sss', 'ssss', 'ssss'])
    expect([1, 5, 11].map((i) => slopeCover(grid, i))).toEqual([Cover.Full, Cover.NW, Cover.None])
    grid.island[0] = Cover.NW
    grid.beach[0] = Cover.SE
    expect(slopeCover(grid, 0)).toBe(Cover.SE)
  })
})
