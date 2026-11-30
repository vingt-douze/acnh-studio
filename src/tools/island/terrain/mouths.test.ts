import { describe, expect, it } from 'vitest'
import { islandFile, parseIsland } from '@/tools/island/storage/islandApi'
import { snapshot } from './history'
import { applyTool, squareBrush } from './brush'
import { fixShoreEdges, stampIsland, stampShore } from './coast'
import { Cover, Floor, type Grid, Water, createGrid } from './grid'
import { type Mouth, layMouth, mouthAt, mouthCells, mouthVariantSide } from './mouths'
import { removeSelection } from './selection'
import { MOUTH_VARIANTS } from './mouthTemplates'
import { stampWater } from './water'

// `~` water, `o` ocean, `.` dry island, `s` beach.
function cellAt(grid: Grid, x: number, y: number): string {
  const i = y * grid.width + x
  if (grid.water[i] === Water.Full) return '~'
  if (grid.island[i] === Cover.Full) return '.'
  return grid.beach[i] === Cover.Full ? 's' : 'o'
}

function row(grid: Grid, y: number, from: number, to: number): string {
  let out = ''
  for (let x = from; x <= to; x++) out += cellAt(grid, x, y)
  return out
}

function column(grid: Grid, x: number, from: number, to: number): string {
  let out = ''
  for (let y = from; y <= to; y++) out += cellAt(grid, x, y)
  return out
}

const THREE = squareBrush(3, false)

// As the import does it.
function addMouth(grid: Grid, mouth: Mouth): void {
  grid.mouths.push(mouth)
  layMouth(grid, mouth)
}

describe('river mouths', () => {
  it('lays 8 cells of fixed water then 5 of ocean on the west edge, 4 cells wide', () => {
    const grid = createGrid()
    addMouth(grid, { side: 'W', acre: 2 })
    expect(row(grid, 37, 0, 14)).toBe('...............')
    for (const y of [38, 39, 40, 41]) expect(row(grid, y, 0, 14)).toBe('ooooo~~~~~~~~..')
    expect(row(grid, 42, 0, 14)).toBe('...............')
  })

  it('mirrors the west mouth on the east edge', () => {
    const grid = createGrid()
    addMouth(grid, { side: 'E', acre: 1 })
    expect(row(grid, 22, 97, 111)).toBe('..~~~~~~~~ooooo')
  })

  it('reaches 3 cells further into the deeper south beach', () => {
    const grid = createGrid()
    addMouth(grid, { side: 'S', acre: 3 })
    expect(column(grid, 54, 81, 95)).toBe('..~~~~~~~~~~ooo')
    expect(column(grid, 53, 81, 95)).toBe('...............')
  })

  it('rounds the shore next to the mouth at once: the next stroke changes nothing there', () => {
    const grid = createGrid()
    const one = squareBrush(1, false)
    for (let y = 30; y <= 50; y++) for (let x = 0; x <= 7; x++) stampIsland(grid, x, y, one, false)
    for (let y = 30; y <= 50; y++) for (let x = 5; x <= 7; x++) stampShore(grid, x, y, one, 'beach', true)
    addMouth(grid, { side: 'W', acre: 2 })
    const island = [...grid.island]
    const beach = [...grid.beach]
    fixShoreEdges(grid)
    expect([...grid.island]).toEqual(island)
    expect([...grid.beach]).toEqual(beach)
  }, 20000)

  it('places all seven coast shapes with the usual four-cell connection', () => {
    const shapes = new Set<string>()
    for (const variant of MOUTH_VARIANTS) {
      const grid = createGrid()
      const mouth: Mouth = { side: mouthVariantSide(variant), acre: 2, variant }
      expect(mouth.side).toBe(variant[0])
      addMouth(grid, mouth)
      for (const [x, y] of mouthCells(grid, mouth).water) expect(grid.water[y * grid.width + x]).toBe(Water.Full)
      shapes.add(JSON.stringify([grid.beach, grid.rocks]))
    }
    expect(shapes.size).toBe(MOUTH_VARIANTS.length)
  })

  it('erases only the mouth overlay', () => {
    const grid = createGrid()
    const pathOnBank = 33 * grid.width + 13
    const pathNextToAcre = 31 * grid.width + 12
    grid.floors[pathOnBank] = Floor.Wood
    grid.floors[pathNextToAcre] = Floor.Stone
    addMouth(grid, { side: 'W', acre: 2, variant: 'W01' })
    const before = snapshot(grid)
    removeSelection(grid, grid.mouths)
    expect(snapshot(grid)).toEqual({ ...before, mouths: [] })
  })

  it('is found on its channel and sea end, not on its banks', () => {
    const grid = createGrid()
    addMouth(grid, { side: 'W', acre: 2, variant: 'W00' })
    const [mouth] = grid.mouths
    expect(mouthAt(grid, 0, 38)).toBe(mouth)
    expect(mouthAt(grid, 12, 41)).toBe(mouth)
    expect(mouthAt(grid, 13, 38)).toBeUndefined()
    expect(mouthAt(grid, 4, 37)).toBeUndefined()
  })

  it('stays as it is under the water, island, shore and terrain tools', () => {
    const grid = createGrid()
    addMouth(grid, { side: 'W', acre: 2 })
    const before = row(grid, 39, 0, 14)
    stampWater(grid, 8, 39, THREE, false)
    stampIsland(grid, 2, 39, THREE, true)
    stampShore(grid, 2, 39, THREE, 'beach', true)
    applyTool(grid, 8, 39, 'brush', 1, THREE)
    expect(row(grid, 39, 0, 14)).toBe(before)
  })

  // The banks are copied once, like the edge pieces of the import. Only the channel stays fixed.
  it('copies its banks once: they then take the island tool like the rest of the coast', () => {
    const grid = createGrid()
    addMouth(grid, { side: 'W', acre: 2, variant: 'W00' })
    expect(row(grid, 34, 0, 15)).toBe('oooooosssssss...')
    stampIsland(grid, 8, 34, THREE, true)
    expect(row(grid, 34, 0, 15)).toBe('oooooos...sss...')
  })

  it('joins a river at level 0 that reaches the channel', () => {
    const grid = createGrid()
    addMouth(grid, { side: 'W', acre: 2 })
    stampWater(grid, 14, 39, THREE, true)
    expect(row(grid, 39, 0, 16)).toBe('ooooo~~~~~~~~~~~.')
  })

  it('unlocks the channel for ordinary editing without bringing it back on load', () => {
    const grid = createGrid()
    const mouth: Mouth = { side: 'W', acre: 2, variant: 'W00' }
    addMouth(grid, mouth)
    const one = squareBrush(1, false)
    const i = 39 * grid.width + 8
    stampWater(grid, 8, 39, one, false)
    expect(grid.water[i]).toBe(Water.Full)
    removeSelection(grid, [mouth])
    stampWater(grid, 8, 39, one, false)
    expect(grid.water[i]).toBe(Water.Dry)
    const loaded = parseIsland(islandFile(grid))
    expect(loaded.mouths).toEqual([])
    expect(loaded.water[i]).toBe(Water.Dry)
    expect(loaded.water[40 * grid.width + 8]).toBe(Water.Full)
  })
})
