import { beforeEach, expect, test } from 'vitest'
import i18n, { loadLanguage } from '@/i18n/i18n'
import { Cover, Floor, Shape, Water, createGrid } from '@/tools/island/terrain/grid'
import { zoneDescription } from './zoneDescription'

beforeEach(async () => {
  await loadLanguage('fr')
  await i18n.changeLanguage('fr')
})

test.each([0, 1, 2, 3])('describes grass at level %i', (level) => {
  const grid = createGrid(3, 3)
  grid.levels[4] = level
  expect(zoneDescription(grid, 1.2, 1.2)).toBe(`Herbe · niveau ${level}`)
})

test.each([
  [Shape.NW, 0.2, 0.2, 0.8, 0.8],
  [Shape.NE, 0.8, 0.2, 0.2, 0.8],
  [Shape.SE, 0.8, 0.8, 0.2, 0.2],
  [Shape.SW, 0.2, 0.8, 0.8, 0.2],
])('follows both halves of diagonal %i', (shape, hx, hy, lx, ly) => {
  const grid = createGrid(1, 1)
  grid.levels[0] = 2
  grid.shapes[0] = shape
  expect(zoneDescription(grid, hx, hy)).toBe('Herbe · niveau 2')
  expect(zoneDescription(grid, lx, ly)).toBe('Herbe · niveau 1')
  grid.shapes[0] = Shape.Full
  grid.water[0] = shape
  expect(zoneDescription(grid, hx, hy)).toBe('Eau · niveau 2')
  expect(zoneDescription(grid, lx, ly)).toBe('Herbe · niveau 2')
  grid.water[0] = Water.Dry
  grid.floors[0] = Floor.Stone
  grid.floorShapes[0] = shape
  expect(zoneDescription(grid, hx, hy)).toBe('Route pavée · niveau 2')
  expect(zoneDescription(grid, lx, ly)).toBe('Herbe · niveau 2')
  grid.island[0] = shape
  expect(zoneDescription(grid, lx, ly)).toBe('Mer')
})

test('distinguishes rock parts and the sea beside them', () => {
  const grid = createGrid(1, 1)
  grid.island[0] = Cover.None
  grid.rocks[0] = Cover.NW
  expect(zoneDescription(grid, 0.2, 0.2)).toBe('Roche basse')
  expect(zoneDescription(grid, 0.8, 0.8)).toBe('Mer')
  grid.rockSlopes[0] = Cover.NW
  expect(zoneDescription(grid, 0.2, 0.2)).toBe('Pente de roche')
  grid.tallRocks[0] = Cover.NW
  expect(zoneDescription(grid, 0.2, 0.2)).toBe('Roche haute')
})

test('distinguishes sand, wet sand, slope and foam', () => {
  const grid = createGrid(5, 5)
  grid.island.fill(Cover.None)
  grid.beach.fill(Cover.Full)
  expect(zoneDescription(grid, 2.2, 2.2)).toBe('Sable sec')
  grid.beach[13] = Cover.None
  expect(zoneDescription(grid, 2.2, 2.2)).toBe('Sable mouillé')
  expect(zoneDescription(grid, 3.2, 2.2)).toBe('Mer · écume')
  grid.island[6] = Cover.Full
  expect(zoneDescription(grid, 2.2, 2.2)).toBe('Pente entre l’herbe et la plage')
  expect(zoneDescription(grid, 2.8, 2.8)).toBe('Sable mouillé')
})

test('ignores points outside the island grid', () => {
  const grid = createGrid(3, 3)
  for (const [x, y] of [[-0.1, 1], [1, -0.1], [3, 1], [1, 3]]) {
    expect(zoneDescription(grid, x, y)).toBeNull()
  }
})
