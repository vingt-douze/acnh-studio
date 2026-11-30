import { afterEach, expect, test, vi } from 'vitest'
import { Cover, createGrid } from '@/tools/island/terrain/grid'
import { COAST_PIECE_DEFS } from '@/tools/island/terrain/coastCatalog'
import { drawMargins } from './drawMargins'
import { LEVEL_COLORS, OCEAN_COLOR, SHORE_COLORS } from './levelColors'

type Rule = 'nonzero' | 'evenodd'
class Polygons {
  loops: number[][][] = []
  moveTo(x: number, y: number) { this.loops.push([[x, y]]) }
  lineTo(x: number, y: number) { this.loops.at(-1)!.push([x, y]) }
  closePath() {}
  rect(x: number, y: number, w: number, h: number) { this.loops.push([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]) }
  addPath(path: Polygons, { e }: { e: number } = { e: 0 }) { this.loops.push(...path.loops.map((loop) => loop.map(([x, y]) => [x + e, y]))) }
}

function inside(path: Polygons, rule: Rule, x: number, y: number): boolean {
  let winding = 0
  for (const loop of path.loops) {
    for (let j = 0; j < loop.length; j++) {
      const [ax, ay] = loop[j]
      const [bx, by] = loop[(j + 1) % loop.length]
      const side = (bx - ax) * (y - ay) - (x - ax) * (by - ay)
      if (ay <= y && by > y && side > 0) winding++
      else if (ay > y && by <= y && side < 0) winding--
    }
  }
  return rule === 'evenodd' ? winding % 2 !== 0 : winding !== 0
}

function canvas() {
  vi.stubGlobal('Path2D', Polygons)
  const fills: { color: string; path: Polygons; rule: Rule; clips: [Polygons, Rule][] }[] = []
  let clips: [Polygons, Rule][] = []
  const saved: [Polygons, Rule][][] = []
  let fillStyle = ''
  let background = ''
  const ctx = {
    save: () => saved.push([...clips]),
    restore: () => { clips = saved.pop()! },
    scale: () => {},
    getTransform: () => ({ a: 10 }),
    stroke: () => {},
    fillRect: () => { background = fillStyle },
    clip: (path: Polygons, rule: Rule = 'nonzero') => clips.push([path, rule]),
    fill: (path: Polygons, rule: Rule = 'nonzero') => fills.push({ color: fillStyle, path, rule, clips: [...clips] }),
    set fillStyle(value: string) { fillStyle = value },
  } as unknown as CanvasRenderingContext2D
  const colorAt = (x: number, y: number) => fills.reduce((color, fill) => (
    inside(fill.path, fill.rule, x, y) && fill.clips.every(([path, rule]) => inside(path, rule, x, y)) ? fill.color : color
  ), background)
  return { ctx, colorAt, fills }
}

afterEach(() => vi.unstubAllGlobals())

// Parcel C1 of a real island, x 2 to 13, y 38 to 46: the mouth channel above, rock and beach below.
const C1 = {
  island: ['000555555555', '000555555555', '000555555555', '000555555555', '000000000055', '000000000025', '000000000005', '000000000005', '000000000005'],
  beach: ['000000000000', '000000000000', '000000000000', '000000000000', '000003055500', '000035555540', '000055555550', '000055555550', '000055555550'],
  rocks: ['000000000000', '000000000000', '000000000000', '000000000000', '000035550000', '000021510000', '000000000000', '000000000000', '000000000000'],
}

function c1() {
  const grid = createGrid(12, 9)
  for (const field of ['island', 'beach', 'rocks', 'tallRocks'] as const) {
    C1[field === 'tallRocks' ? 'rocks' : field].forEach((row, y) => [...row].forEach((value, x) => { grid[field][y * 12 + x] = Number(value) }))
  }
  C1.island.forEach((row, y) => [...row].forEach((value, x) => { if (y < 4) grid.water[y * 12 + x] = Number(value) }))
  return grid
}

const SAND = [SHORE_COLORS.beach, SHORE_COLORS.wetSand, SHORE_COLORS.slope]
const ROCK = [SHORE_COLORS.rocks, SHORE_COLORS.tallRocks]

test('a rock does not grow a triangle of beach into the foam alongside its diagonal', () => {
  const grid = createGrid(3, 3)
  grid.island.fill(Cover.None)
  for (let y = 0; y < 3; y++) {
    grid.beach[y * 3 + 1] = grid.beach[y * 3 + 2] = Cover.Full
  }
  const before = canvas()
  drawMargins(before.ctx, grid, 1, false, false)
  expect(before.colorAt(0.95, 1.08)).toBe(SHORE_COLORS.foam)
  grid.rocks[3] = Cover.SE
  grid.rocks[4] = grid.rocks[5] = Cover.Full
  const after = canvas()
  drawMargins(after.ctx, grid, 1, false, false)
  expect(after.colorAt(0.95, 1.08)).toBe(SHORE_COLORS.foam)
})

test.each(COAST_PIECE_DEFS)('the entire beach layer of $name is independent of the rocks', (piece) => {
  const grid = createGrid(16, 16)
  for (let i = 0; i < 256; i++) {
    const x = i % 16
    const y = Math.floor(i / 16)
    ;[grid.island[i], grid.beach[i], grid.rocks[i]] = [...piece.covers[y].slice(x * 3, x * 3 + 3)].map(Number)
    grid.tallRocks[i] = Number(piece.tall[y][x])
    grid.rockSlopes[i] = Number(piece.slopes[y][x])
  }
  const colors = [OCEAN_COLOR, SHORE_COLORS.foam, ...SAND]
  for (const map of [false, true]) {
    const withRocks = canvas()
    drawMargins(withRocks.ctx, grid, 1, false, map)
    const bare = { ...grid, rocks: new Uint8Array(256), tallRocks: new Uint8Array(256), rockSlopes: new Uint8Array(256) }
    const withoutRocks = canvas()
    drawMargins(withoutRocks.ctx, bare, 1, false, map)
    expect(withRocks.fills.filter(({ color }) => colors.includes(color))).toEqual(withoutRocks.fills.filter(({ color }) => colors.includes(color)))
  }
})

test.each([
  [Cover.None, SHORE_COLORS.wetSand],
  [Cover.Full, SHORE_COLORS.slope],
])('a rock margin reveals the beach colours without spreading them (island %i)', (island, color) => {
  const grid = createGrid(4, 4)
  grid.island.fill(Cover.None)
  for (let y = 0; y < 4; y++) {
    grid.island[y * 4] = island
    for (let x = 1; x < 4; x++) grid.beach[y * 4 + x] = Cover.Full
  }
  const before = canvas()
  drawMargins(before.ctx, grid, 1, false, false)
  expect(before.colorAt(2.05, 2.05)).toBe(SHORE_COLORS.beach)
  grid.rocks.fill(Cover.Full, 9, 12)
  const { ctx, colorAt } = canvas()
  drawMargins(ctx, grid, 1, false, false)
  expect(colorAt(1.95, 2.05)).toBe(color)
  expect(colorAt(2.05, 2.05)).toBe(SHORE_COLORS.beach)
})

test('a rock laid on the ocean does not change the wet sand next to it', () => {
  const grid = createGrid(6, 6)
  grid.island.fill(Cover.None)
  for (let y = 0; y < 6; y++) {
    for (let x = 1; x < 4; x++) grid.beach[y * 6 + x] = Cover.Full
  }
  const before = canvas()
  drawMargins(before.ctx, grid, 1, false, false)
  expect(before.colorAt(3.5, 2.5)).toBe(SHORE_COLORS.wetSand)
  for (let y = 0; y < 6; y++) grid.rocks[y * 6 + 4] = Cover.Full
  const { ctx, colorAt } = canvas()
  drawMargins(ctx, grid, 1, false, false)
  expect(colorAt(3.5, 2.5)).toBe(SHORE_COLORS.wetSand)
})

test.each([false, true])('no ocean and no grass show between the rocks and the beach of C1 (map %s)', (map) => {
  const { ctx, colorAt } = canvas()
  drawMargins(ctx, c1(), 1, false, map)
  // The game cells are 2 columns and 38 rows further.
  const at = (x: number, y: number) => colorAt(x - 2, y - 38)
  // Where the beach and the rock both drew back from their sharp corners: the ocean showed.
  expect(SAND).toContain(at(7.95, 43.05))
  // Where the grass under the shore came out from under the rock.
  expect(ROCK).toContain(at(8.05, 42.85))
  // The grass still fills the margins on the island side.
  expect(at(10.5, 42.05)).toBe(LEVEL_COLORS[0])
  expect(at(8.5, 42.05)).toBe(LEVEL_COLORS[0])
})

test('a rock margin reveals the existing foam without extending the neighbouring beach', () => {
  const grid = createGrid(3, 2)
  grid.island.fill(0, 0, 3)
  grid.rocks[0] = 5
  grid.beach[1] = 5
  const { ctx, colorAt } = canvas()
  drawMargins(ctx, grid, 1, false, false)
  expect(SAND).toContain(colorAt(1.02, 0.5))
  expect(colorAt(0.95, 0.5)).toBe(SHORE_COLORS.foam)
  expect(colorAt(0.85, 0.5)).toBe(SHORE_COLORS.rocks)
  expect(colorAt(0.05, 0.5)).toBe(SHORE_COLORS.foam)
})

test.each([false, true])('the foam runs on under the margin of the rock next to it (map %s)', (map) => {
  // Parcel B7 of a real island, x 107 to 108, y 16 to 17: a band of ocean cut the sand along the rock.
  const grid = createGrid(2, 2)
  grid.island.fill(0)
  grid.beach[0] = Cover.Full
  grid.rocks[1] = Cover.SW
  grid.beach[2] = Cover.Full
  grid.rocks[2] = Cover.Full
  grid.rocks[3] = Cover.Full
  const { ctx, colorAt } = canvas()
  drawMargins(ctx, grid, 1, false, map)
  const foam = map ? SHORE_COLORS.beach : SHORE_COLORS.foam
  // In the margin along the diagonal of the rock triangle, then in the rock.
  expect(colorAt(1.465, 0.535)).toBe(foam)
  expect(colorAt(1.4, 0.6)).toBe(SHORE_COLORS.rocks)
})

test.each([false, true])('the grass runs out by the margin on every side, whatever lies outside (map %s)', (map) => {
  // Parcel D1 of a real island, x 4 to 6, y 49 to 50: the foam in a triangle, then the beach in a triangle, then the whole
  // beach. The grass ran out over the beach only, with a step at x 5.
  const grid = createGrid(3, 2)
  grid.island.fill(0, 0, 3)
  grid.beach[1] = Cover.SE
  grid.beach[2] = Cover.Full
  const { ctx, colorAt } = canvas()
  drawMargins(ctx, grid, 1, false, map)
  for (const x of [0.05, 0.95, 1.05, 2.5]) expect(colorAt(x, 0.95)).toBe(LEVEL_COLORS[0])
  expect(colorAt(0.5, 0.85)).not.toBe(LEVEL_COLORS[0])
})

test('the grass runs out over the ocean between 2 rock triangles', () => {
  // Parcel A6 of a real island, x 87 to 88, y 12 to 13: the grass had a notch where the 2 rocks meet.
  const grid = createGrid(2, 2)
  grid.island.fill(0, 0, 2)
  grid.rocks[0] = Cover.SW
  grid.rocks[1] = Cover.SE
  const { ctx, colorAt } = canvas()
  drawMargins(ctx, grid, 1, false, false)
  expect(colorAt(1, 0.95)).toBe(LEVEL_COLORS[0])
  expect(colorAt(1, 0.85)).toBe(OCEAN_COLOR)
})

test.each([false, true])('the margin of a rock on the open ocean shows the ocean, without a tab of foam (map %s)', (map) => {
  // Parcel C1 of a real island, x 7 to 9, y 36 to 40: rocks SW, Full and NW on the ocean, the foam, then the beach. The
  // foam made a tab in the margin of the full rock, between 2 notches of ocean.
  const grid = createGrid(3, 5)
  grid.island.fill(0)
  for (let y = 0; y < 5; y++) grid.beach[y * 3 + 2] = Cover.Full
  for (const [y, cover] of [[1, Cover.SW], [2, Cover.Full], [3, Cover.NW]]) {
    grid.rocks[y * 3] = cover
    grid.tallRocks[y * 3] = cover
  }
  const { ctx, colorAt } = canvas()
  drawMargins(ctx, grid, 1, false, map)
  const foam = map ? SHORE_COLORS.beach : SHORE_COLORS.foam
  for (const y of [1.5, 2.5, 3.5]) {
    expect(colorAt(0.95, y)).toBe(OCEAN_COLOR)
    expect(colorAt(1.2, y)).toBe(foam)
    expect(colorAt(1.5, y)).toBe(foam)
  }
})

// Parcel B7 of a real island, x 102 to 107, y 19 to 26.
const B7 = {
  beach: ['555000', '551000', '550000', '555000', '550000', '554000', '555000', '555400'],
  rocks: ['355400', '555500', '555100', '255100', '000354', '000555', '035555', '055555'],
  tallRocks: ['000000', '000000', '000000', '000000', '000354', '000555', '000255', '000002'],
  rockSlopes: ['355400', '510000', '554000', '255000', '000000', '000000', '035400', '051100'],
}

test.each([false, true])('the rock margins of B7 reveal the same beach and foam as without the rocks (map %s)', (map) => {
  const grid = createGrid(6, 8)
  grid.island.fill(0)
  for (const field of ['beach', 'rocks', 'tallRocks', 'rockSlopes'] as const) {
    B7[field].forEach((row, y) => [...row].forEach((value, x) => { grid[field][y * 6 + x] = Number(value) }))
  }
  const { ctx, colorAt } = canvas()
  drawMargins(ctx, grid, 1, false, map)
  grid.rocks.fill(Cover.None)
  grid.tallRocks.fill(Cover.None)
  grid.rockSlopes.fill(Cover.None)
  const bare = canvas()
  drawMargins(bare.ctx, grid, 1, false, map)
  const foam = map ? SHORE_COLORS.beach : SHORE_COLORS.foam
  expect(colorAt(2.98, 3.02)).toBe(bare.colorAt(2.98, 3.02))
  expect(colorAt(2.98, 3.02)).toBe(map ? SHORE_COLORS.beach : SHORE_COLORS.wetSand)
  expect(colorAt(3.03, 5.5)).toBe(bare.colorAt(3.03, 5.5))
  expect(colorAt(3.03, 5.5)).toBe(foam)
})
