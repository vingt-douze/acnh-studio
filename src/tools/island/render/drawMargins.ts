import { foamCover, slopeCover, wetAt, wetCover } from '@/tools/island/terrain/coast'
import { Cover, Floor, type Grid, Water } from '@/tools/island/terrain/grid'
import { drawFloorPattern } from './floorPatterns'
import { FLOOR_COLORS, LEVEL_COLORS, MAP_FLOOR_COLOR, MAP_WATER_COLOR, OCEAN_COLOR, SHORE_COLORS, WATER_COLORS } from './levelColors'
import { type CellPart, insetContour, SHAPE_QUARTERS } from './insetContours'

export const MARGIN_INSET = 0.1
// `clip`: a water level or the tall rock, drawn inside a shared outline. `over`: goes a pixel past its edges inside this outline.
type Layer = { color: string; mapColor: string; floor: Floor; path: Path2D; clip?: Path2D; over?: Path2D }
type Parts = { color: string; mapColor: string; floor: Floor; cells: CellPart[] }
const FIELDS = ['levels', 'shapes', 'water', 'floors', 'floorShapes', 'island', 'beach', 'rocks', 'tallRocks', 'rockSlopes'] as const
const cache = new WeakMap<Grid, { width: number; height: number; arrays: Uint8Array[]; layers: Layer[] }>()
const previews = new WeakMap<CanvasRenderingContext2D, HTMLCanvasElement>()
// The quarters of each Cover, and of each Water, which has the same values.
const COVER_QUARTERS = [0, ...SHAPE_QUARTERS.slice(1), 15]
// A layer drawn under another goes this much further under it, so no antialiased seam shows.
const OVERLAP = MARGIN_INSET / 4

function surface(color: string, mapColor = color): Parts {
  return { color, mapColor, floor: Floor.None, cells: [] }
}

function layer(part: Parts, path: Path2D): Layer {
  const { color, mapColor, floor } = part
  return { color, mapColor, floor, path }
}

function beachLayers(grid: Grid): Layer[] {
  // Foam runs under wet sand.
  const foam = surface(SHORE_COLORS.foam, SHORE_COLORS.beach)
  const wetSand = surface(SHORE_COLORS.wetSand, SHORE_COLORS.beach)
  const slope = surface(SHORE_COLORS.slope, SHORE_COLORS.beach)
  const beach = surface(SHORE_COLORS.beach)
  for (let i = 0; i < grid.beach.length; i++) {
    const x = i % grid.width
    const y = Math.floor(i / grid.width)
    const beachPart = COVER_QUARTERS[grid.beach[i]]
    if (beachPart) {
      beach.cells.push({ x, y, quarters: beachPart })
      const slopePart = slopeCover(grid, i)
      const wetPart = slopePart !== grid.beach[i] ? wetCover(grid, i) : Cover.None
      if (wetPart !== Cover.None) wetSand.cells.push({ x, y, quarters: COVER_QUARTERS[wetPart] })
      if (slopePart !== Cover.None) slope.cells.push({ x, y, quarters: COVER_QUARTERS[slopePart] })
    }
    const foamPart = COVER_QUARTERS[foamCover(grid, i)]
    const underBeach = (wetAt(grid, i) ? beachPart : 0) | foamPart
    if (underBeach) foam.cells.push({ x, y, quarters: underBeach })
  }
  const foamOutline = insetContour(grid.width, grid.height, foam.cells, 0)
  const beachOutline = insetContour(grid.width, grid.height, beach.cells, 0)
  const sandOutline = new Path2D()
  sandOutline.addPath(foamOutline)
  sandOutline.addPath(beachOutline)
  const layers: Layer[] = [
    { part: foam, path: foamOutline },
    { part: beach, path: beachOutline },
    // The wet sand, the slope and the beach end on the same line along the foam and between them.
    { part: wetSand, path: insetContour(grid.width, grid.height, wetSand.cells, 0), over: sandOutline },
    { part: slope, path: insetContour(grid.width, grid.height, slope.cells, 0), over: sandOutline },
  ].filter(({ part }) => part.cells.length)
    .map(({ part, path, over }) => ({ ...layer(part, path), over }))
  return layers
}

function rockLayers(grid: Grid): Layer[] {
  const rocks = surface(SHORE_COLORS.rocks)
  const rockSlopes = surface(SHORE_COLORS.rockSlope, SHORE_COLORS.rocks)
  const tallRocks = surface(SHORE_COLORS.tallRocks, SHORE_COLORS.rocks)
  for (let i = 0; i < grid.rocks.length; i++) {
    const x = i % grid.width
    const y = Math.floor(i / grid.width)
    const rock = COVER_QUARTERS[grid.rocks[i]]
    if (rock) rocks.cells.push({ x, y, quarters: rock })
    const raised = COVER_QUARTERS[grid.tallRocks[i]] | COVER_QUARTERS[grid.rockSlopes[i]]
    if (raised) rockSlopes.cells.push({ x, y, quarters: raised })
    if (grid.tallRocks[i] !== Cover.None) tallRocks.cells.push({ x, y, quarters: COVER_QUARTERS[grid.tallRocks[i]] })
  }
  // The rocks go a little under the expanded island, so no antialiased seam shows.
  const rockInset = (_: number, outside: number) => outside >= 0 && (COVER_QUARTERS[grid.island[outside >> 2]] & (1 << (outside & 3)))
    ? MARGIN_INSET - OVERLAP : MARGIN_INSET
  // Tall rock and slope share one inset outline, so no low rock shows where they meet.
  const raisedOutline = insetContour(grid.width, grid.height, rockSlopes.cells, rockInset)
  const layers: Layer[] = []
  if (rocks.cells.length) layers.push(layer(rocks, insetContour(grid.width, grid.height, rocks.cells, rockInset)))
  if (rockSlopes.cells.length) layers.push(layer(rockSlopes, raisedOutline))
  if (tallRocks.cells.length) layers.push({ ...layer(tallRocks, insetContour(grid.width, grid.height, tallRocks.cells, 0)), clip: raisedOutline })
  return layers
}

function layersFor(grid: Grid): Layer[] {
  const cached = cache.get(grid)
  if (cached && cached.width === grid.width && cached.height === grid.height && FIELDS.every(
    (field, j) => grid[field].every((value, i) => value === cached.arrays[j][i]),
  )) return cached.layers

  const layers = [...beachLayers(grid), ...rockLayers(grid)]
  const island = surface(LEVEL_COLORS[0])
  const terrain = [1, 2, 3].map((level) => surface(LEVEL_COLORS[level]))
  const water = new Map<number, Parts>()
  const floors = new Map<number, Parts>()
  for (let i = 0; i < grid.levels.length; i++) {
    const x = i % grid.width
    const y = Math.floor(i / grid.width)
    const level = grid.levels[i]
    const islandPart = COVER_QUARTERS[grid.island[i]]
    if (islandPart) island.cells.push({ x, y, quarters: islandPart })
    for (let z = 1; z <= level; z++) {
      terrain[z - 1].cells.push({ x, y, quarters: z < level ? 15 : SHAPE_QUARTERS[grid.shapes[i]] })
    }
    if (grid.water[i] !== Water.Dry) {
      if (!water.has(level)) water.set(level, surface(WATER_COLORS[level], MAP_WATER_COLOR))
      water.get(level)!.cells.push({ x, y, quarters: COVER_QUARTERS[grid.water[i]] })
    } else if (grid.floors[i] !== Floor.None) {
      const floor = grid.floors[i] as Exclude<Floor, typeof Floor.None>
      const key = floor * 4 + level
      if (!floors.has(key)) floors.set(key, { color: FLOOR_COLORS[floor][level], mapColor: MAP_FLOOR_COLOR, floor, cells: [] })
      floors.get(key)!.cells.push({ x, y, quarters: SHAPE_QUARTERS[grid.floorShapes[i]] })
    }
  }
  // The island runs out by the margin on every side, over the ocean too.
  if (island.cells.length) layers.push(layer(island, insetContour(grid.width, grid.height, island.cells, -MARGIN_INSET)))
  for (const part of terrain.filter(({ cells }) => cells.length)) {
    layers.push(layer(part, insetContour(grid.width, grid.height, part.cells, MARGIN_INSET)))
  }
  // A waterfall joins water across levels. Inset the shared banks, then overlay level colours
  // inside that contour; the first fill also prevents antialiasing seams between the colours.
  const waterParts = [...water.values()]
  const waterOutline = insetContour(grid.width, grid.height, waterParts.flatMap(({ cells }) => cells), MARGIN_INSET)
  waterParts.forEach((part, i) => layers.push({
    ...layer(part, i === 0 ? waterOutline : insetContour(grid.width, grid.height, part.cells, 0)),
    clip: i === 0 ? undefined : waterOutline,
  }))
  for (const part of floors.values()) layers.push(layer(part, insetContour(grid.width, grid.height, part.cells, MARGIN_INSET)))
  cache.set(grid, { width: grid.width, height: grid.height, arrays: FIELDS.map((field) => grid[field].slice()), layers })
  return layers
}

// `ocean`: false leaves the sea see-through.
export function drawMargins(ctx: CanvasRenderingContext2D, grid: Grid, s: number, patterns: boolean, map: boolean, ocean = true): void {
  ctx.save()
  ctx.scale(s, s)
  if (ocean) {
    ctx.fillStyle = OCEAN_COLOR
    ctx.fillRect(0, 0, grid.width, grid.height)
  }
  // On a shared edge, the antialiased pixels of the layer below show as a thin line.
  const spread = (path: Path2D) => {
    ctx.strokeStyle = ctx.fillStyle
    ctx.lineWidth = 2 / ctx.getTransform().a
    ctx.lineJoin = 'round'
    ctx.stroke(path)
  }
  for (const { color, mapColor, floor, path, clip, over } of layersFor(grid)) {
    if (map && clip) continue
    if (clip) {
      ctx.save()
      ctx.clip(clip)
    }
    ctx.fillStyle = map ? mapColor : color
    ctx.fill(path)
    if (over) {
      ctx.save()
      ctx.clip(over)
      spread(path)
      ctx.restore()
    }
    if (patterns && floor !== Floor.None) drawFloorPattern(ctx, floor, path, 1)
    if (clip) ctx.restore()
  }
  ctx.restore()
}

// A changed neighbour can join or expose a border of an otherwise unchanged cell.
function marginsPreviewArea(grid: Grid, preview: Grid, s: number): Path2D {
  const path = new Path2D()
  for (let i = 0; i < grid.levels.length; i++) {
    if (FIELDS.every((field) => grid[field][i] === preview[field][i])) continue
    const x = i % grid.width
    const y = Math.floor(i / grid.width)
    const left = Math.max(0, x - 1)
    const top = Math.max(0, y - 1)
    path.rect(left * s, top * s, (Math.min(grid.width, x + 2) - left) * s, (Math.min(grid.height, y + 2) - top) * s)
  }
  return path
}

export function drawMarginsPreview(ctx: CanvasRenderingContext2D, grid: Grid, preview: Grid, s: number, patterns: boolean, opacity: number, map: boolean): void {
  let canvas = previews.get(ctx)
  if (!canvas) {
    canvas = document.createElement('canvas')
    previews.set(ctx, canvas)
  }
  // Keep the buffer viewport-sized even at maximum zoom. Blend the layers together only once,
  // otherwise repainting the background darkens unchanged neighbours in the preview area.
  if (canvas.width !== ctx.canvas.width) canvas.width = ctx.canvas.width
  if (canvas.height !== ctx.canvas.height) canvas.height = ctx.canvas.height
  const overlay = canvas.getContext('2d')!
  overlay.setTransform(1, 0, 0, 1, 0, 0)
  overlay.clearRect(0, 0, canvas.width, canvas.height)
  overlay.setTransform(ctx.getTransform())
  drawMargins(overlay, preview, s, patterns, map)
  ctx.save()
  ctx.clip(marginsPreviewArea(grid, preview, s))
  ctx.globalAlpha = opacity
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.drawImage(canvas, 0, 0)
  ctx.restore()
}
