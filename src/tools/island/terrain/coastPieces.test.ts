import { describe, expect, it } from 'vitest'
import { islandFile, parseIsland } from '@/tools/island/storage/islandApi'
import { applyTool, squareBrush } from './brush'
import { fixShoreEdges, stampIsland, stampShore } from './coast'
import { type CoastPiece, layPiece, pieceRefusal } from './coastPieces'
import { Cover, type Grid, createGrid } from './grid'
import { type Mouth, layMouth } from './mouths'
import { stampWater } from './water'

// `.` island, `R` rocks, `r` a triangle of rock, `s` beach, `~` ocean, `/` a cell shared by the island and the shore.
function row(grid: Grid, y: number, from: number, to: number): string {
  let out = ''
  for (let x = from; x <= to; x++) {
    const i = y * grid.width + x
    if (grid.island[i] === Cover.Full) out += '.'
    else if (grid.island[i] !== Cover.None) out += '/'
    else if (grid.rocks[i] === Cover.Full) out += 'R'
    else if (grid.rocks[i] !== Cover.None) out += 'r'
    else out += grid.beach[i] === Cover.Full ? 's' : '~'
  }
  return out
}

const THREE = squareBrush(3, false)
const WEST: CoastPiece = { kind: 'peninsula', side: 'W', acre: 2, variant: 0 }

// As the import does it.
function addPiece(grid: Grid, piece: CoastPiece): void {
  grid.coastPieces.push(piece)
  layPiece(grid, piece)
}

function addMouth(grid: Grid, mouth: Mouth): void {
  grid.mouths.push(mouth)
  layMouth(grid, mouth)
}

describe('coast pieces', () => {
  it('lays the peninsula on the west beach: a tongue of grass between 2 beaches, one cell short of the edge', () => {
    const grid = createGrid()
    expect(pieceRefusal(grid, WEST)).toBeUndefined()
    addPiece(grid, WEST)
    expect(row(grid, 33, 0, 15)).toBe('~~~~~~sssssss...')
    expect(row(grid, 38, 0, 15)).toBe('~...............')
    expect(row(grid, 42, 0, 15)).toBe('~~~~sssssss/....')
  })

  it('rounds the shore next to the piece at once: the next stroke changes nothing there', () => {
    const grid = createGrid()
    const one = squareBrush(1, false)
    for (let y = 26; y <= 52; y++) for (let x = 0; x <= 7; x++) stampIsland(grid, x, y, one, false)
    for (let y = 26; y <= 52; y++) for (let x = 5; x <= 7; x++) stampShore(grid, x, y, one, 'beach', true)
    addPiece(grid, WEST)
    const island = [...grid.island]
    const beach = [...grid.beach]
    fixShoreEdges(grid)
    expect([...grid.island]).toEqual(island)
    expect([...grid.beach]).toEqual(beach)
  }, 20000)

  it('has its own shapes on the east beach', () => {
    const grid = createGrid()
    addPiece(grid, { ...WEST, side: 'E', variant: 0 })
    expect(row(grid, 32, 96, 111)).toBe('...sssssss~~~~~~')
    expect(row(grid, 36, 96, 111)).toBe('.............~~~')
  })

  it('lays the secret beach under the rocks of the north shore', () => {
    const grid = createGrid()
    addPiece(grid, { kind: 'secretBeach', side: 'N', acre: 3, variant: 0 })
    expect(row(grid, 5, 48, 63)).toBe('~~~~~~~~~~~~~~~~')
    // x 61 is a hand edit in the workshop (data/coast-pieces.json).
    expect(row(grid, 9, 48, 63)).toBe('~RRRssssssRRRR~~')
    // A hand edit takes out the triangle of grass of N_SecretBeach_00 under the rock at x 61.
    expect(row(grid, 12, 48, 63)).toBe('RRRRRRRRRRRRRRRR')
    expect(row(grid, 13, 48, 63)).toBe('................')
  })

  // The rock of the game piece N_SecretBeach_00: tall on the sides, low in the middle, where the boat comes. The tall rock
  // ends in triangles (x 52 and 61).
  it('makes the rocks of the secret beach tall like the game piece', () => {
    const grid = createGrid()
    const piece: CoastPiece = { kind: 'secretBeach', side: 'N', acre: 3, variant: 0 }
    addPiece(grid, piece)
    const tall = (y: number) => [...grid.tallRocks.slice(y * grid.width + 48, y * grid.width + 64)].join('')
    expect(tall(12)).toBe('5555100000000255')
  })

  it('lowers the ground of its beach from level 1, and refuses higher cliffs and water', () => {
    const grid = createGrid()
    grid.levels.fill(1)
    expect(pieceRefusal(grid, WEST)).toBeUndefined()
    addPiece(grid, WEST)
    expect(grid.levels[33 * grid.width + 6]).toBe(0)
    expect(grid.levels[38 * grid.width + 8]).toBe(1)
    expect(grid.levels[39 * grid.width + 20]).toBe(1)
    applyTool(grid, 8, 49, 'brush', 2, THREE)
    expect(pieceRefusal(grid, { ...WEST, acre: 3 })).toBe('notFlat')
    const wet = createGrid()
    stampWater(wet, 8, 49, THREE, true)
    expect(pieceRefusal(wet, { ...WEST, acre: 3 })).toBe('water')
  })

  it('is refused on a mouth', () => {
    const grid = createGrid()
    addMouth(grid, { side: 'W', acre: 3 })
    expect(pieceRefusal(grid, { ...WEST, acre: 3 })).toBe('mouth')
  })

  // A piece is copied once, like the edge pieces of the import.
  it('is copied once: its cells then take the island and shore tools like the rest of the coast', () => {
    const grid = createGrid()
    addPiece(grid, WEST)
    stampIsland(grid, 8, 33, THREE, true)
    expect(row(grid, 33, 0, 15)).toBe('~~~~~~s...sss...')
    stampShore(grid, 2, 38, THREE, 'beach', false)
    expect(row(grid, 38, 0, 15)).toBe('~...............')
  })

  it('keeps ordinary rock erasing on a secret beach after saving and loading', () => {
    const grid = createGrid()
    addPiece(grid, { kind: 'secretBeach', side: 'N', acre: 3, variant: 0 })
    const i = 12 * grid.width + 52
    expect(grid.rocks[i]).toBe(Cover.Full)
    expect(grid.tallRocks[i]).not.toBe(Cover.None)
    stampShore(grid, 52, 12, squareBrush(1, false), 'rocks', false)
    expect(grid.rocks[i]).toBe(Cover.None)
    expect(grid.tallRocks[i]).toBe(Cover.None)
    const loaded = parseIsland(islandFile(grid))
    expect(loaded.rocks[i]).toBe(Cover.None)
    expect(loaded.tallRocks[i]).toBe(Cover.None)
  })
})
