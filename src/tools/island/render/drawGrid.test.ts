import { afterEach, expect, test, vi } from 'vitest'
import ableSistersMapUrl from '@/tools/island/assets/buildings/able-sisters-map.svg'
import campsiteMapUrl from '@/tools/island/assets/buildings/campsite-map.svg'
import museumMapUrl from '@/tools/island/assets/buildings/museum-map.svg'
import nookShopMapUrl from '@/tools/island/assets/buildings/nook-shop-map.svg'
import hotelMapUrl from '@/tools/island/assets/buildings/hotel-map.svg'
import playerHouseMapUrl from '@/tools/island/assets/buildings/player-house-map.svg'
import playerTentMapUrl from '@/tools/island/assets/buildings/player-tent-map.svg'
import residentServicesMapUrl from '@/tools/island/assets/buildings/resident-services-map.svg'
import villagerHouseMapUrl from '@/tools/island/assets/buildings/villager-house-map.svg'
import { Cover, createGrid, Floor, Shape, Water } from '@/tools/island/terrain/grid'
import { squareBrush } from '@/tools/island/terrain/brush'
import { BUILDING_ART, visibleFloors } from './buildingArt'
import { brushOutline, drawBuildingPreview, drawGrid } from './drawGrid'
import { drawFloorPattern } from './floorPatterns'
import { insetContour, SHAPE_QUARTERS } from './insetContours'
import { BUILDING_FILL, FLOOR_COLORS, LEVEL_COLORS, MAP_FLOOR_COLOR, MAP_WATER_COLOR, OCEAN_COLOR, WATER_COLORS } from './levelColors'

vi.mock('./floorPatterns', () => ({ drawFloorPattern: vi.fn() }))

class CellPath {
  rect = vi.fn()
  moveTo = vi.fn()
  lineTo = vi.fn()
  closePath = vi.fn()
  addPath = vi.fn()
}

function context() {
  vi.stubGlobal('Path2D', CellPath)
  return new Proxy({ getTransform: () => ({ a: 1 }), globalAlpha: 1, canvas: { width: 1024, height: 768 } }, {
    get: (target, key) => Reflect.get(target, key) ?? vi.fn(),
  }) as unknown as CanvasRenderingContext2D
}

afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

test('a rounded 1x1 brush has the same outline as its full painted cell', () => {
  expect(brushOutline(squareBrush(1, true))).toEqual(brushOutline(squareBrush(1, false)))
})

function floorOutlines(ctx: CanvasRenderingContext2D, color: string): CellPath[] {
  const outlines: CellPath[] = []
  ctx.fill = ((path: CellPath) => {
    if (ctx.fillStyle === color) outlines.push(path)
  }) as never
  return outlines
}

test.each([
  { type: 'residentServices', url: residentServicesMapUrl, floor: '#e5a984', iconPosition: [43.75, 29.75] },
] as const)('the game map keeps the floor under the $type icon', ({ type, url, floor, iconPosition }) => {
  vi.stubGlobal('Image', class {
    complete = true
    src = ''
    naturalWidth = 300
    get naturalHeight() { return this.src === url ? 300 : 230 }
  })
  const grid = createGrid(16, 16)
  grid.buildings = [{ type, x: 2, y: 3 }]
  const ctx = context()
  const drawImage = vi.fn()
  ctx.drawImage = drawImage
  ctx.translate = vi.fn()
  const outlines = floorOutlines(ctx, floor)

  drawGrid(ctx, grid, 10, { cells: false, acres: false }, 'map', undefined)

  expect(ctx.translate).toHaveBeenCalledWith(20, 30)
  expect(outlines).toHaveLength(1)
  expect(outlines[0].lineTo.mock.calls).toEqual(expect.arrayContaining([[12, 0], [12, 10], [0, 10]]))
  expect(drawImage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ src: url }), ...iconPosition, 72.5, 72.5)
})

test('the game map hides the airport deck', () => {
  vi.stubGlobal('Image', class {
    complete = true
    naturalWidth = 300
    naturalHeight = 300
  })
  const grid = createGrid(16, 16)
  grid.buildings = [{ type: 'airport', x: 2, y: 3 }]
  const ctx = context()
  const deck = vi.fn()
  ctx.fillRect = (...rect) => {
    if (ctx.fillStyle === BUILDING_FILL) deck(...rect)
  }

  drawGrid(ctx, grid, 10, { cells: false, acres: false }, 'map', undefined)

  expect(deck).not.toHaveBeenCalled()
})

test.each([
  { type: 'ableSisters', url: ableSistersMapUrl, svgHeight: 400, center: [45, 50], width: 72.5, height: 72.5 },
  { type: 'campsite', url: campsiteMapUrl, svgHeight: 400, center: [40, 50], width: 75, height: 75 },
  { type: 'museum', url: museumMapUrl, svgHeight: 400, center: [55, 50], width: 72.5, height: 72.5 },
  { type: 'nookShop', url: nookShopMapUrl, svgHeight: 400, center: [55, 50], width: 72.5, height: 72.5 },
  { type: 'villagerHouse', url: villagerHouseMapUrl, svgHeight: 352, center: [40, 45], width: 45, height: 39.6 },
  { type: 'playerTent', url: playerTentMapUrl, svgHeight: 310, center: [45, 45], width: 45, height: 34.875 },
  { type: 'playerHouseTiny', url: playerHouseMapUrl, svgHeight: 264, center: [45, 45], width: 57.5, height: 37.95 },
  { type: 'playerHouseSmall', url: playerHouseMapUrl, svgHeight: 264, center: [45, 45], width: 57.5, height: 37.95 },
  { type: 'playerHouse', url: playerHouseMapUrl, svgHeight: 264, center: [45, 45], width: 57.5, height: 37.95 },
] as const)('the game map draws the $type icon on the grid and in the placement preview', ({ type, url, svgHeight, center, width, height }) => {
  vi.stubGlobal('Image', class {
    complete = true
    src = ''
    get naturalWidth() { return this.src === url ? 400 : 300 }
    get naturalHeight() { return this.src === url ? svgHeight : 230 }
  })
  const grid = createGrid(8, 8)
  grid.buildings = [{ type, x: 2, y: 3 }]
  const ctx = context()
  const drawImage = vi.fn()
  ctx.drawImage = drawImage
  const lines = { cells: false, acres: false }

  drawGrid(ctx, grid, 10, lines, 'plan', undefined)
  drawGrid(ctx, grid, 10, lines, 'map', undefined)
  drawBuildingPreview(ctx, type, 2, 3, 10, true, false, 'map')

  expect(drawImage).toHaveBeenCalledTimes(3)
  expect(drawImage.mock.calls[0][0].src).toBe(BUILDING_ART[type])
  for (const [image, x, y, drawnWidth, drawnHeight] of drawImage.mock.calls.slice(1)) {
    expect(image.src).toBe(url)
    expect(drawnWidth).toBe(width)
    expect(x + drawnWidth / 2).toBeCloseTo(center[0])
    expect(y + drawnHeight / 2).toBeCloseTo(center[1])
    expect(drawnHeight).toBeCloseTo(height)
  }
})

test.each([
  { type: 'ableSisters', width: 50 },
  { type: 'villagerHouse', width: 40 },
  { type: 'playerHouseTiny', width: 50 },
  { type: 'playerHouseSmall', width: 50 },
  { type: 'playerHouse', width: 50 },
  { type: 'museum', width: 70 },
  { type: 'nookShop', width: 70 },
  { type: 'campsite', width: 40 },
  { type: 'playerTent', width: 50 },
] as const)('$type draws the SVG without a floor', ({ type, width }) => {
  vi.stubGlobal('Image', class {
    complete = true
    naturalWidth = 300
    naturalHeight = 230
  })
  const ctx = context()
  const drawImage = vi.fn()
  const fillRect = vi.fn()
  const strokeRect = vi.fn()
  const rect = vi.fn()
  ctx.drawImage = drawImage
  ctx.fillRect = fillRect
  ctx.strokeRect = strokeRect
  ctx.rect = rect

  drawBuildingPreview(ctx, type, 10, 20, 10, true, false)
  drawBuildingPreview(ctx, type, 10, 20, 10, true, true)

  expect(drawImage).toHaveBeenCalledTimes(2)
  for (const [image, x, y, w, h] of drawImage.mock.calls) {
    expect(image.src).toBe(BUILDING_ART[type])
    expect([x, w]).toEqual([100, width])
    expect(h).toBeCloseTo(width * 230 / 300)
    expect(y + h).toBeCloseTo(type === 'nookShop' || type === 'museum' ? 240 : 230)
  }
  expect(rect.mock.calls).toEqual([[100, 200, width, 40], [100, 200, width, 40]])
  expect(fillRect).not.toHaveBeenCalled()
  expect(strokeRect).not.toHaveBeenCalled()
})

test.each([
  { type: 'residentServices', width: 12, height: 10, color: '#e5a984', corners: [[12, 0], [12, 10], [0, 10]] },
] as const)('$type retains its floor and hides the paths beneath it', ({ type, width, height, color, corners }) => {
  vi.stubGlobal('Image', class {
    complete = true
    naturalWidth = 300
    naturalHeight = 230
  })
  const ctx = context()
  ctx.fillRect = vi.fn()
  const outlines = floorOutlines(ctx, color)
  drawBuildingPreview(ctx, type, 0, 0, 10, true, false)
  expect(ctx.fillRect).not.toHaveBeenCalled()
  expect(outlines).toHaveLength(1)
  expect(outlines[0].moveTo).toHaveBeenCalledOnce()
  expect(outlines[0].lineTo.mock.calls).toEqual(expect.arrayContaining([...corners]))

  const grid = createGrid(width + 1, height + 1)
  grid.buildings = [{ type, x: 0, y: 0 }]
  grid.floors.fill(Floor.Stone)
  const shown = visibleFloors(grid, new Uint8Array(grid.floors.length))
  expect(shown[0]).toBe(Floor.None)
  expect(shown[width]).toBe(Floor.Stone)
  expect(shown[height * grid.width]).toBe(Floor.Stone)
  expect(grid.floors.every((f) => f === Floor.Stone)).toBe(true)
})

test.each([
  { type: 'ableSisters', width: 5 },
  { type: 'villagerHouse', width: 4 },
  { type: 'playerHouseTiny', width: 5 },
  { type: 'playerHouseSmall', width: 5 },
  { type: 'playerHouse', width: 5 },
  { type: 'campsite', width: 4 },
  { type: 'playerTent', width: 5 },
] as const)('$type hides the paths beneath it except on its front row', ({ type, width }) => {
  const grid = createGrid(width, 4)
  grid.buildings = [{ type, x: 0, y: 0 }]
  grid.floors.fill(Floor.Stone)
  const front = width * 3
  const shown = visibleFloors(grid, new Uint8Array(grid.floors.length))
  expect(shown.slice(0, front)).toEqual(new Uint8Array(front))
  expect(shown.slice(front)).toEqual(grid.floors.slice(front))
  expect(grid.floors.every((f) => f === Floor.Stone)).toBe(true)
})

test.each(['nookShop', 'museum'] as const)('%s hides the paths over its whole footprint', (type) => {
  const grid = createGrid(9, 6)
  grid.buildings = [{ type, x: 1, y: 1 }]
  grid.floors.fill(Floor.Stone)
  const shown = visibleFloors(grid, new Uint8Array(grid.floors.length))
  expect(shown[1 * 9 + 1]).toBe(Floor.None)
  expect(shown[4 * 9 + 7]).toBe(Floor.None)
  expect(shown[1 * 9 + 0]).toBe(Floor.Stone)
  expect(shown[1 * 9 + 8]).toBe(Floor.Stone)
  expect(shown[5 * 9 + 1]).toBe(Floor.Stone)
})

test('hides the paths under the pier inside the grid only', () => {
  const grid = createGrid(20, 10)
  grid.buildings = [{ type: 'hotelPierEast', x: 10, y: 0 }]
  grid.floors.fill(Floor.Stone)
  const shown = visibleFloors(grid, new Uint8Array(grid.floors.length))
  expect(shown[8 * 20 + 19]).toBe(Floor.None)
  expect(shown[19]).toBe(Floor.None)
  expect(shown[18]).toBe(Floor.Stone)
  expect(shown[7 * 20]).toBe(Floor.Stone)
})

test.each([
  { type: 'hotelPierEast', platformX: 90, iconLeft: 83.75 },
  { type: 'hotelPierWest', platformX: 40, iconLeft: 33.75 },
] as const)('the $type map icon sits above its platform and walkway', ({ type, platformX, iconLeft }) => {
  vi.stubGlobal('Image', class {
    complete = true
    naturalWidth = 40
    naturalHeight = 40
  })
  const ctx = context()
  const drawImage = vi.fn()
  const fillRect = vi.fn()
  ctx.drawImage = drawImage
  ctx.fillRect = fillRect

  drawBuildingPreview(ctx, type, 0, 6, 10, true, false, 'map')

  expect(fillRect.mock.calls).toEqual([[0, 140, 190, 20], [platformX, 60, 60, 80]])
  expect(drawImage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ src: hotelMapUrl }), iconLeft, 48.75, 72.5, 72.5)
})

test('fills a motif once per floor type, preserving full and triangular cells', () => {
  const grid = createGrid(4, 1)
  grid.floors.set([Floor.Stone, Floor.Stone, Floor.Stone, Floor.Dirt])
  grid.floorShapes[2] = Shape.NE
  drawGrid(context(), grid, 8, { cells: false, acres: false }, 'plan', undefined)

  expect(drawFloorPattern).toHaveBeenCalledTimes(2)
  const path = vi.mocked(drawFloorPattern).mock.calls[0][2] as unknown as CellPath
  expect(path.rect.mock.calls).toEqual([[0, 0, 8, 8], [8, 0, 8, 8]])
  expect(path.moveTo).toHaveBeenCalledWith(16, 0)
  expect(path.lineTo.mock.calls).toEqual([[24, 0], [24, 8]])
})

test.each([['plan', 5], ['map', 8]] as const)('omits motifs in %s mode at %s pixels', (mode, size) => {
  const grid = createGrid(1, 1)
  grid.floors[0] = Floor.Stone
  drawGrid(context(), grid, size, { cells: false, acres: false }, mode, undefined)
  expect(drawFloorPattern).not.toHaveBeenCalled()
})

test('keeps preview motifs separate and translucent, and draws only changed cells', () => {
  const grid = createGrid(3, 1)
  grid.floors.fill(Floor.Stone)
  const preview = { ...grid, floors: Uint8Array.from([Floor.Stone, Floor.Dirt, Floor.None]) }
  const ctx = context()
  const alphas: number[] = []
  vi.mocked(drawFloorPattern).mockImplementation(() => { alphas.push(ctx.globalAlpha) })
  drawGrid(ctx, grid, 8, { cells: false, acres: false }, 'plan', preview)

  expect(drawFloorPattern).toHaveBeenCalledTimes(2)
  const calls = vi.mocked(drawFloorPattern).mock.calls
  expect(calls.map(call => call[1])).toEqual([Floor.Stone, Floor.Dirt])
  expect(calls[0][2]).not.toBe(calls[1][2])
  expect((calls[1][2] as unknown as CellPath).rect.mock.calls).toEqual([[8, 0, 8, 8]])
  expect(alphas).toEqual([1, 0.55])
})

test('margins separate floor cells that touch only at a corner', () => {
  const grid = createGrid(2, 2)
  grid.floors.set([Floor.Stone, Floor.None, Floor.None, Floor.Stone])
  drawGrid(context(), grid, 10, { cells: false, acres: false }, 'plan', undefined, true)

  expect(drawFloorPattern).toHaveBeenCalledTimes(1)
  const path = vi.mocked(drawFloorPattern).mock.calls[0][2] as unknown as CellPath
  expect(path.moveTo.mock.calls).toEqual([[0.1, 0.1], [1.1, 1.1]])
  expect(path.lineTo.mock.calls).toContainEqual([0.9, 0.9])
  expect(path.closePath).toHaveBeenCalledTimes(2)
})

test('margins skip the shared side of connected floor cells', () => {
  const grid = createGrid(2, 1)
  grid.floors.fill(Floor.Stone)
  drawGrid(context(), grid, 10, { cells: false, acres: false }, 'plan', undefined, true)

  expect(drawFloorPattern).toHaveBeenCalledTimes(1)
  const path = vi.mocked(drawFloorPattern).mock.calls[0][2] as unknown as CellPath
  expect(path.moveTo.mock.calls).toEqual([[0.1, 0.1]])
  expect(path.lineTo.mock.calls).toContainEqual([1.9, 0.1])
  expect(path.lineTo.mock.calls).toContainEqual([1.9, 0.9])
  expect(path.closePath).toHaveBeenCalledTimes(1)
})

test('margins keep holes open and expands their border into the surrounding surface', () => {
  context()
  const cells = Array.from({ length: 9 }, (_, i) => ({ x: i % 3, y: Math.floor(i / 3), quarters: 15 }))
    .filter(({ x, y }) => x !== 1 || y !== 1)
  const path = insetContour(3, 3, cells, 0.1) as unknown as CellPath
  expect(path.closePath).toHaveBeenCalledTimes(2)
  expect(path.lineTo.mock.calls).toContainEqual([0.9, 0.9])
  expect(path.lineTo.mock.calls).toContainEqual([2.1, 2.1])
})

test.each([Shape.NW, Shape.NE, Shape.SE, Shape.SW])('margins inset diagonal shape %s by the same perpendicular distance', (shape) => {
  context()
  const path = insetContour(1, 1, [{ x: 0, y: 0, quarters: SHAPE_QUARTERS[shape] }], 0.1) as unknown as CellPath
  const points = [...path.moveTo.mock.calls, ...path.lineTo.mock.calls] as number[][]
  expect(points).toHaveLength(3)
  const distances = points.map(([x, y]) => {
    if (shape === Shape.NW) return (1 - x - y) / Math.SQRT2
    if (shape === Shape.NE) return (x - y) / Math.SQRT2
    if (shape === Shape.SE) return (x + y - 1) / Math.SQRT2
    return (y - x) / Math.SQRT2
  }).sort((a, b) => a - b)
  expect(distances[0]).toBeCloseTo(0.1)
  expect(distances[1]).toBeCloseTo(0.1)
  expect(points.every(([x, y]) => x >= 0.1 - 1e-10 && x <= 0.9 + 1e-10 && y >= 0.1 - 1e-10 && y <= 0.9 + 1e-10)).toBe(true)
})

test('margins reuse contours across redraws and zoom, but rebuilds them after painting', () => {
  const grid = createGrid(2, 1)
  grid.floors.fill(Floor.Stone)
  const ctx = context()
  for (const size of [8, 8, 12]) drawGrid(ctx, grid, size, { cells: false, acres: false }, 'plan', undefined, true)
  const calls = vi.mocked(drawFloorPattern).mock.calls
  expect(calls[0][2]).toBe(calls[1][2])
  expect(calls[0][2]).toBe(calls[2][2])
  grid.floors[1] = Floor.None
  drawGrid(ctx, grid, 12, { cells: false, acres: false }, 'plan', undefined, true)
  expect(calls[3][2]).not.toBe(calls[0][2])
})

test.each(['plan', 'map'] as const)('inset preview redraws neighbouring borders in %s mode', (mode) => {
  const grid = createGrid(4, 3)
  grid.floors[5] = Floor.Stone
  const preview = { ...grid, floors: grid.floors.slice() }
  preview.floors[6] = Floor.Stone
  const ctx = context()
  const overlay = context()
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => overlay }) })
  const clip = vi.fn()
  const drawImage = vi.fn()
  const alphas: number[] = []
  const overlayColors: string[] = []
  const fill = vi.fn((_path?: Path2D | CanvasFillRule) => { overlayColors.push(overlay.fillStyle as string) })
  overlay.fill = fill
  ctx.drawImage = drawImage
  vi.mocked(drawFloorPattern).mockImplementation((target) => { alphas.push(target.globalAlpha) })
  ctx.clip = clip
  drawGrid(ctx, grid, 10, { cells: false, acres: false }, mode, preview, true)
  const area = clip.mock.calls[0][0] as CellPath
  expect(area.rect.mock.calls).toEqual([[10, 0, 30, 30]])
  // The island layer comes first, then the floor.
  const path = fill.mock.calls[1][0] as unknown as CellPath
  expect(path.lineTo.mock.calls).toContainEqual([2.9, 1.1])
  expect(overlayColors).toEqual([LEVEL_COLORS[0], mode === 'map' ? MAP_FLOOR_COLOR : FLOOR_COLORS[Floor.Stone][0]])
  expect(alphas).toEqual(mode === 'map' ? [] : [1, 1])
  expect(drawImage).toHaveBeenCalledTimes(1)
})

test('margins use inset contours for terrain and water, with nested terrain levels', () => {
  const grid = createGrid(1, 1)
  grid.levels[0] = 2
  grid.shapes[0] = Shape.NW
  const ctx = context()
  const fill = vi.fn()
  ctx.fill = fill
  drawGrid(ctx, grid, 10, { cells: false, acres: false }, 'plan', undefined, true)
  expect(fill).toHaveBeenCalledTimes(3)
  expect((fill.mock.calls[1][0] as CellPath).lineTo.mock.calls).toContainEqual([0.9, 0.9])
  expect((fill.mock.calls[2][0] as CellPath).lineTo.mock.calls).toHaveLength(2)

  grid.levels[0] = 0
  grid.shapes[0] = Shape.Full
  grid.water[0] = Water.Full
  fill.mockClear()
  drawGrid(ctx, grid, 10, { cells: false, acres: false }, 'plan', undefined, true)
  expect(fill).toHaveBeenCalledTimes(2)
  expect((fill.mock.calls[1][0] as CellPath).moveTo.mock.calls).toEqual([[0.1, 0.1]])
})

test('margins separate different floor types', () => {
  const grid = createGrid(2, 1)
  grid.floors.set([Floor.Stone, Floor.Dirt])
  drawGrid(context(), grid, 10, { cells: false, acres: false }, 'plan', undefined, true)
  const paths = vi.mocked(drawFloorPattern).mock.calls.map((call) => call[2] as unknown as CellPath)
  expect(paths).toHaveLength(2)
  expect(paths[0].lineTo.mock.calls).toContainEqual([0.9, 0.1])
  expect(paths[1].moveTo.mock.calls).toEqual([[1.1, 0.1]])
})

test('margins place waterfall foam on the inset cliff edge', () => {
  const grid = createGrid(3, 3)
  grid.levels.fill(1)
  grid.levels[5] = 0
  grid.water[4] = Water.Full
  const ctx = context()
  const stroke = vi.fn()
  ctx.stroke = stroke
  drawGrid(ctx, grid, 10, { cells: false, acres: false }, 'plan', undefined, true)
  const foam = stroke.mock.calls.at(-1)![0] as CellPath
  expect(foam.moveTo).toHaveBeenCalledWith(19, 11)
  expect(foam.lineTo).toHaveBeenCalledWith(19, 19)
})

test('margins keep waterfall foam on the cliff edge when water lies below', () => {
  const grid = createGrid(3, 3)
  grid.levels.fill(1)
  grid.levels[5] = 0
  grid.water[4] = grid.water[5] = Water.Full
  const ctx = context()
  const stroke = vi.fn()
  ctx.stroke = stroke
  drawGrid(ctx, grid, 10, { cells: false, acres: false }, 'plan', undefined, true)
  const foam = stroke.mock.calls.at(-1)![0] as CellPath
  expect(foam.moveTo).toHaveBeenCalledWith(20, 11)
  expect(foam.lineTo).toHaveBeenCalledWith(20, 19)
})


test('margins leave the beach whole and run the island out over it', () => {
  const grid = createGrid(2, 1)
  grid.island[1] = Cover.None
  grid.beach[1] = Cover.Full
  const ctx = context()
  const fill = vi.fn()
  ctx.fill = fill
  drawGrid(ctx, grid, 10, { cells: false, acres: false }, 'plan', undefined, true)
  const paths = fill.mock.calls.map((call) => call[0] as CellPath)
  const [, beach] = paths
  const island = paths.at(-1)!
  const points = (path: CellPath) => [...path.moveTo.mock.calls, ...path.lineTo.mock.calls]
  expect(points(beach)).toContainEqual([1, 0])
  expect(points(beach)).toContainEqual([2, 1])
  expect(points(island)).toEqual([[-0.1, -0.1], [1.1, -0.1], [1.1, 1.1], [-0.1, 1.1]])
})

test.each(['plan', 'map'] as const)('margins can be enabled and disabled independently in %s mode', (mode) => {
  const grid = createGrid(1, 1)
  grid.water[0] = Water.Full
  const ctx = context()
  const fill = vi.fn()
  ctx.fill = fill
  drawGrid(ctx, grid, 10, { cells: false, acres: false }, mode, undefined, true)
  const inset = fill.mock.calls[1][0] as CellPath
  expect(inset.moveTo.mock.calls).toEqual([[0.1, 0.1]])
  fill.mockClear()
  drawGrid(ctx, grid, 10, { cells: false, acres: false }, mode, undefined, false)
  expect(fill.mock.calls[0]).toEqual([])
})

test.each([false, true])('a see-through sea leaves the ocean unpainted, margins %s', (margins) => {
  const grid = createGrid(3, 1)
  grid.island[0] = Cover.None
  grid.island[1] = Cover.None
  grid.beach[1] = Cover.Full
  const ctx = context()
  const fills: { style: unknown; erase: boolean }[] = []
  const record = () => fills.push({ style: ctx.fillStyle, erase: ctx.globalCompositeOperation === 'destination-out' })
  ctx.fill = record
  ctx.fillRect = record
  drawGrid(ctx, grid, 10, { cells: false, acres: false }, 'map', undefined, margins, false)
  expect(fills.filter(({ style, erase }) => style === OCEAN_COLOR && !erase)).toEqual([])
  expect(fills).not.toContainEqual({ style: OCEAN_COLOR, erase: true })
})

test('switching colour modes keeps the same inset contours and uses the matching palette', () => {
  const grid = createGrid(3, 1)
  grid.floors[0] = Floor.Stone
  grid.water[1] = Water.Full
  grid.levels[2] = 1
  const ctx = context()
  const colors: string[] = []
  const paths: Path2D[] = []
  ctx.fill = ((path: Path2D) => { colors.push(ctx.fillStyle as string); paths.push(path) }) as typeof ctx.fill
  drawGrid(ctx, grid, 10, { cells: false, acres: false }, 'plan', undefined, true)
  expect(colors).toEqual([LEVEL_COLORS[0], LEVEL_COLORS[1], WATER_COLORS[0], FLOOR_COLORS[Floor.Stone][0]])
  expect(drawFloorPattern).toHaveBeenCalledTimes(1)
  vi.mocked(drawFloorPattern).mockClear()
  colors.length = 0
  drawGrid(ctx, grid, 10, { cells: false, acres: false }, 'map', undefined, true)
  expect(colors).toEqual([LEVEL_COLORS[0], LEVEL_COLORS[1], MAP_WATER_COLOR, MAP_FLOOR_COLOR])
  expect(paths.slice(0, 4)).toEqual(paths.slice(4))
  expect(drawFloorPattern).not.toHaveBeenCalled()
})

test.each([[0, -1], [1, 0], [0, 1], [-1, 0]])('wide waterfall foam joins without gaps toward (%s, %s)', (dx, dy) => {
  const grid = createGrid(6, 6)
  grid.levels.fill(2)
  const tx = dx === 0 ? 1 : 0
  const ty = dy === 0 ? 1 : 0
  for (let j = 0; j < 3; j++) {
    const x = 1 + tx * j
    const y = 1 + ty * j
    grid.water[y * grid.width + x] = Water.Full
    grid.levels[(y + dy) * grid.width + x + dx] = 1
  }
  const ctx = context()
  const stroke = vi.fn()
  ctx.stroke = stroke
  drawGrid(ctx, grid, 5, { cells: false, acres: false }, 'plan', undefined, true)
  expect(stroke).toHaveBeenCalledTimes(1)
  const { moveTo, lineTo } = stroke.mock.calls[0][0] as CellPath
  expect(moveTo).toHaveBeenCalledTimes(3)
  expect(lineTo.mock.calls[0]).toEqual(moveTo.mock.calls[1])
  expect(lineTo.mock.calls[1]).toEqual(moveTo.mock.calls[2])
  const x = (1 + (dx === 1 ? 1 : 0) - dx * 0.1) * 5
  const y = (1 + (dy === 1 ? 1 : 0) - dy * 0.1) * 5
  expect(moveTo.mock.calls[0]).toEqual([x + tx * 0.5, y + ty * 0.5])
  expect(lineTo.mock.calls[2][0]).toBeCloseTo(x + tx * 14.5)
  expect(lineTo.mock.calls[2][1]).toBeCloseTo(y + ty * 14.5)
})

test('waterfalls at different levels keep their own end margins', () => {
  const grid = createGrid(4, 4)
  grid.levels.fill(2)
  grid.water[5] = Water.Full
  grid.water[9] = Water.Full
  grid.levels[9] = 1
  grid.levels[6] = grid.levels[10] = 0
  const ctx = context()
  const stroke = vi.fn()
  ctx.stroke = stroke
  drawGrid(ctx, grid, 5, { cells: false, acres: false }, 'plan', undefined, true)
  expect(stroke).toHaveBeenCalledTimes(1)
  const { moveTo, lineTo } = stroke.mock.calls[0][0] as CellPath
  expect(lineTo.mock.calls[0]).toEqual([9.5, 9.5])
  expect(moveTo.mock.calls[1]).toEqual([9.5, 10.5])
})

test.each([[0, -1], [1, 0], [0, 1], [-1, 0]])('a waterfall connects to lower water without a bank toward (%s, %s)', (dx, dy) => {
  const grid = createGrid(5, 5)
  grid.levels.fill(1)
  grid.water[12] = Water.Full
  const lowX = 2 + dx
  const lowY = 2 + dy
  const low = lowY * grid.width + lowX
  grid.levels[low] = 0
  grid.water[low] = Water.Full
  const ctx = context()
  const waterPaths: CellPath[] = []
  ctx.fill = ((path: Path2D) => {
    if (WATER_COLORS.includes(ctx.fillStyle as string)) waterPaths.push(path as unknown as CellPath)
  }) as typeof ctx.fill
  const clip = vi.fn()
  ctx.clip = clip
  drawGrid(ctx, grid, 10, { cells: false, acres: false }, 'plan', undefined, true)

  expect(waterPaths).toHaveLength(2)
  const points = [...waterPaths[0].moveTo.mock.calls, ...waterPaths[0].lineTo.mock.calls] as number[][]
  expect(Math.min(...points.map(([x]) => x))).toBeCloseTo(Math.min(2, lowX) + 0.1)
  expect(Math.max(...points.map(([x]) => x))).toBeCloseTo(Math.max(2, lowX) + 0.9)
  expect(Math.min(...points.map(([, y]) => y))).toBeCloseTo(Math.min(2, lowY) + 0.1)
  expect(Math.max(...points.map(([, y]) => y))).toBeCloseTo(Math.max(2, lowY) + 0.9)
  expect(clip).toHaveBeenCalledWith(waterPaths[0])
})

test('the game map fills connected water across levels only once', () => {
  const grid = createGrid(2, 1)
  grid.levels[0] = 1
  grid.water.fill(Water.Full)
  const ctx = context()
  const waterPaths: Path2D[] = []
  ctx.fill = ((path: Path2D) => {
    if (ctx.fillStyle === MAP_WATER_COLOR) waterPaths.push(path)
  }) as typeof ctx.fill
  drawGrid(ctx, grid, 10, { cells: false, acres: false }, 'map', undefined, true)
  expect(waterPaths).toHaveLength(1)
})
