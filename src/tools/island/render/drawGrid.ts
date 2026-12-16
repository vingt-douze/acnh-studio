import type { Brush } from '@/tools/island/terrain/brush'
import { BUILDING_TYPES, type Building, type BuildingType, buildingSurfaceParts, footprintParts, mapIconY } from '@/tools/island/terrain/buildings'
import { ACRE_SIZE, Cover, Floor, type Grid, Shape, Water, inBounds } from '@/tools/island/terrain/grid'
import { BRIDGE_TYPES, type Bridge, INCLINE_TYPES, type Incline, type InfraShape, type PlacedInfra, type Point, bridgeShape, inclineFoot, inclineShape, placedShape } from '@/tools/island/terrain/infrastructure'
import { drawBridgeArt, drawMapBridge } from './bridgeArt'
import { drawInclineArt, drawMapIncline } from './inclineArt'
import { drawTree } from './treeArt'
import { drawFenceRow, drawFences } from './drawFences'
import type { Fence } from '@/tools/island/terrain/fences'
import { textBox } from './drawTexts'
import type { IslandText } from '@/tools/island/terrain/texts'
import { type Tree, type TreeType, type TreeVariety, isTreeType } from '@/tools/island/terrain/trees'
import { CORNER_OFFSET } from '@/tools/island/terrain/rules'
import { foamCover, SandKind, sandKinds, slopeCover, wetCover } from '@/tools/island/terrain/coast'
import { waterfallSide } from '@/tools/island/terrain/water'
import { BUILDING_ART_BOX, BUILDING_FLOOR, buildingImage, buildingMapImage, visibleFloors } from './buildingArt'
import { drawFloorPattern } from './floorPatterns'
import { drawMargins, drawMarginsPreview, MARGIN_INSET } from './drawMargins'
import { insetContour } from './insetContours'
import { drawMouths } from './mouthArt'
import { type Mouth, mouthCells } from '@/tools/island/terrain/mouths'
import { BUILDING_FILL, BUILDING_HOVER_STROKE, BUILDING_REFUSED_FILL, BUILDING_SELECTED_STROKE, FLOOR_COLORS, LEVEL_COLORS, MAP_BRIDGE_COLOR, MAP_FLOOR_COLOR, MAP_WATER_COLOR, OCEAN_COLOR, SHORE_COLORS, WATER_COLORS } from './levelColors'

const PREVIEW_OPACITY = 0.55
const REFUSED_OPACITY = 0.85
const PLAZA_OPACITY = 0.45
const FLOOR_BORDER = 0.18
const FALL_DASH = [0.22, 0.16]
// Round caps add half a line width, so the streaks start at the cell middle.
const FALL_LENGTH = 0.45
const FALL_STREAKS_MIN_CELL = 6
const PATTERN_MIN_CELL = 6
const ACRE_OVERHANG = 4
export const MAP_MARGIN = 6

export type GridLines = { cells: boolean; acres: boolean }
export type RenderMode = 'plan' | 'map'

function trianglePoints(shape: Shape, x: number, y: number, w: number, h: number): number[] {
  switch (shape) {
    case Shape.NW:
      return [x, y, x + w, y, x, y + h]
    case Shape.NE:
      return [x, y, x + w, y, x + w, y + h]
    case Shape.SE:
      return [x + w, y, x + w, y + h, x, y + h]
    default:
      return [x, y, x, y + h, x + w, y + h]
  }
}

function partPath(ctx: CanvasRenderingContext2D | Path2D, shape: Shape, x: number, y: number, w: number, h: number): void {
  if (shape === Shape.Full) {
    ctx.rect(x, y, w, h)
    return
  }
  const [ax, ay, bx, by, cx, cy] = trianglePoints(shape, x, y, w, h)
  ctx.moveTo(ax, ay)
  ctx.lineTo(bx, by)
  ctx.lineTo(cx, cy)
  ctx.closePath()
}

function fillPart(ctx: CanvasRenderingContext2D, shape: Shape, x: number, y: number, w: number, h: number): void {
  ctx.beginPath()
  partPath(ctx, shape, x, y, w, h)
  ctx.fill()
}

function drawCell(
  ctx: CanvasRenderingContext2D,
  grid: Grid,
  x: number,
  y: number,
  edge: (n: number) => number,
  mode: RenderMode,
  patterns: Map<Floor, Path2D> | undefined,
  sand: Uint8Array,
  ocean: boolean,
): void {
  const map = mode === 'map'
  const i = y * grid.width + x
  const level = grid.levels[i]
  const shape = grid.shapes[i] as Shape
  const px = edge(x)
  const py = edge(y)
  const w = edge(x + 1) - px
  const h = edge(y + 1) - py
  const baseLevel = shape === Shape.Full ? level : level - 1
  const island = grid.island[i] as Cover
  if (island === Cover.Full || ocean) {
    ctx.fillStyle = island === Cover.Full ? LEVEL_COLORS[baseLevel] : OCEAN_COLOR
    ctx.fillRect(px, py, w, h)
  }
  if (island !== Cover.Full) {
    const kind = map ? SandKind.Dry : sand[i]
    const slopePart = kind === SandKind.Slope ? slopeCover(grid, i) : Cover.None
    const corner = slopePart !== Cover.None && slopePart !== grid.beach[i]
    const wetPart = kind === SandKind.Wet || corner ? wetCover(grid, i) : Cover.None
    const sandColor = kind === SandKind.Slope && !corner ? SHORE_COLORS.slope : SHORE_COLORS.beach
    const covers = [[foamCover(grid, i), map ? SHORE_COLORS.beach : SHORE_COLORS.foam], [grid.beach[i], sandColor], [wetPart, SHORE_COLORS.wetSand], [corner ? slopePart : Cover.None, SHORE_COLORS.slope], [grid.rocks[i], SHORE_COLORS.rocks],
      // The map draws tall rock and the rock slope like low rock.
      [map ? Cover.None : grid.rockSlopes[i], SHORE_COLORS.rockSlope], [map ? Cover.None : grid.tallRocks[i], SHORE_COLORS.tallRocks], [island, LEVEL_COLORS[0]]] as const
    for (const [cover, color] of covers) {
      if (cover === Cover.None) continue
      ctx.fillStyle = color
      fillPart(ctx, cover === Cover.Full ? Shape.Full : cover as Shape, px, py, w, h)
    }
  }
  if (shape === Shape.Full) {
    const water = grid.water[i] as Water
    const floor = grid.floors[i] as Floor
    if (water !== Water.Dry) {
      ctx.fillStyle = map ? MAP_WATER_COLOR : WATER_COLORS[level]
      fillPart(ctx, water === Water.Full ? Shape.Full : water, px, py, w, h)
    } else if (floor !== Floor.None) {
      const part = grid.floorShapes[i] as Shape
      ctx.fillStyle = map ? MAP_FLOOR_COLOR : FLOOR_COLORS[floor][level]
      fillPart(ctx, part, px, py, w, h)
      if (patterns) {
        let path = patterns.get(floor)
        if (!path) {
          path = new Path2D()
          patterns.set(floor, path)
        }
        partPath(path, part, px, py, w, h)
      }
    }
    return
  }
  ctx.fillStyle = LEVEL_COLORS[level]
  fillPart(ctx, shape, px, py, w, h)
}

function drawWaterfall(
  ctx: CanvasRenderingContext2D,
  grid: Grid,
  x: number,
  y: number,
  [dx, dy]: [number, number],
  s: number,
  inset: number,
  foam: Path2D,
): void {
  const tx = dx === 0 ? 1 : 0
  const ty = dy === 0 ? 1 : 0
  const joins = (along: number) => {
    const nx = x + tx * along
    const ny = y + ty * along
    if (!inBounds(grid, nx, ny) || grid.levels[ny * grid.width + nx] !== grid.levels[y * grid.width + x]) return false
    const side = waterfallSide(grid, nx, ny)
    return side?.[0] === dx && side[1] === dy
  }
  // Only the outer ends retreat: adjacent waterfall cells share one foam line.
  const start = inset && !joins(-1) ? inset : 0
  const end = inset && !joins(1) ? inset : 0
  // Water below that covers the fall edge, full or a corner, shares the water contour:
  // the fall edge has no bank to retreat from.
  const waterBelow = inBounds(grid, x + dx, y + dy) ? grid.water[(y + dy) * grid.width + x + dx] as Water : Water.Dry
  const below = waterBelow === Water.Full || (waterBelow !== Water.Dry && (dx ? CORNER_OFFSET[waterBelow][0] === -dx : CORNER_OFFSET[waterBelow][1] === -dy))
  const across = below ? 0 : inset
  const ex0 = (x + (dx === 1 ? 1 : 0) - dx * across + tx * start) * s
  const ey0 = (y + (dy === 1 ? 1 : 0) - dy * across + ty * start) * s
  const ex1 = ex0 + tx * s * (1 - start - end)
  const ey1 = ey0 + ty * s * (1 - start - end)
  ctx.save()
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'
  ctx.lineCap = 'round'
  if (s >= FALL_STREAKS_MIN_CELL) {
    ctx.lineWidth = Math.max(1, 0.09 * s)
    ctx.setLineDash(FALL_DASH.map((d) => d * s))
    ctx.lineDashOffset = 0
    ctx.beginPath()
    for (const t of [0.2, 0.5, 0.8]) {
      const sx = ex0 + (ex1 - ex0) * t
      const sy = ey0 + (ey1 - ey0) * t
      ctx.moveTo(sx - dx * FALL_LENGTH * s, sy - dy * FALL_LENGTH * s)
      ctx.lineTo(sx, sy)
    }
    ctx.stroke()
    ctx.setLineDash([])
  }
  foam.moveTo(ex0, ey0)
  foam.lineTo(ex1, ey1)
  ctx.restore()
}

// One view per grid: the margins cache its contours by grid object.
const views = new WeakMap<Grid, Grid>()

function withVisibleFloors(grid: Grid): Grid {
  if (!grid.buildings.length) return grid
  let view = views.get(grid)
  if (!view || view.floors.length !== grid.floors.length) {
    view = { ...grid, floors: new Uint8Array(grid.floors.length) }
    views.set(grid, view)
  }
  Object.assign(view, grid, { floors: visibleFloors(grid, view.floors) })
  return view
}

export function drawGrid(
  ctx: CanvasRenderingContext2D,
  grid: Grid,
  cellSize: number,
  lines: GridLines,
  mode: RenderMode,
  preview: Grid | undefined,
  margins = false,
  ocean = true,
): void {
  grid = withVisibleFloors(grid)
  preview = preview && withVisibleFloors(preview)
  const s = cellSize
  // Cell edges on whole device pixels (the caller puts the origin on one). An edge between 2 pixels
  // is anti-aliased on both sides, and the background shows through the seams as a grid.
  const scale = ctx.getTransform().a
  const edge = (n: number) => Math.round(n * s * scale) / scale
  const patterns = mode === 'plan' && s >= PATTERN_MIN_CELL ? new Map<Floor, Path2D>() : undefined
  if (margins) {
    drawMargins(ctx, grid, s, mode === 'plan' && s >= PATTERN_MIN_CELL, mode === 'map', ocean)
    if (preview) {
      drawMarginsPreview(ctx, grid, preview, s, mode === 'plan' && s >= PATTERN_MIN_CELL, PREVIEW_OPACITY, mode === 'map')
    }
  } else {
    const sand = sandKinds(grid)
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) drawCell(ctx, grid, x, y, edge, mode, patterns, sand, ocean)
    }
    for (const [floor, path] of patterns ?? []) drawFloorPattern(ctx, floor, path, s)
  }
  if (preview && !margins) {
    patterns?.clear()
    ctx.globalAlpha = PREVIEW_OPACITY
    const sand = sandKinds(preview)
    for (let i = 0; i < grid.levels.length; i++) {
      if (
        grid.levels[i] === preview.levels[i] &&
        grid.shapes[i] === preview.shapes[i] &&
        grid.water[i] === preview.water[i] &&
        grid.floors[i] === preview.floors[i] &&
        grid.floorShapes[i] === preview.floorShapes[i] &&
        grid.island[i] === preview.island[i] &&
        grid.beach[i] === preview.beach[i] &&
        grid.rocks[i] === preview.rocks[i] &&
        grid.tallRocks[i] === preview.tallRocks[i] &&
        grid.rockSlopes[i] === preview.rockSlopes[i]
      ) {
        continue
      }
      drawCell(ctx, preview, i % grid.width, Math.floor(i / grid.width), edge, mode, patterns, sand, true)
    }
    for (const [floor, path] of patterns ?? []) drawFloorPattern(ctx, floor, path, s)
    ctx.globalAlpha = 1
  }
  drawMouths(ctx, grid, s, mode, margins)
  const shown = preview ?? grid
  const foam = new Map<number, Path2D>()
  for (let i = 0; i < shown.water.length; i++) {
    // No waterfalls on the game map, on purpose.
    if (mode === 'map' || shown.water[i] !== Water.Full) continue
    const x = i % grid.width
    const y = (i - x) / grid.width
    const side = waterfallSide(shown, x, y)
    if (!side) continue
    ctx.globalAlpha = shown.water[i] === grid.water[i] ? 1 : PREVIEW_OPACITY
    let path = foam.get(ctx.globalAlpha)
    if (!path) {
      path = new Path2D()
      foam.set(ctx.globalAlpha, path)
    }
    drawWaterfall(ctx, shown, x, y, side, s, margins ? MARGIN_INSET : 0, path)
  }
  if (foam.size) {
    // One stroke per opacity prevents round caps from adding brighter spots at the joins.
    ctx.save()
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'
    ctx.lineCap = 'round'
    ctx.lineWidth = Math.max(1, 0.14 * s)
    for (const [alpha, path] of foam) {
      ctx.globalAlpha = alpha
      ctx.stroke(path)
    }
    ctx.restore()
  }
  ctx.globalAlpha = 1
  drawInfrastructure(ctx, grid, s, mode)
  // The game map shows no fence and no tree.
  const fences = mode === 'map' ? [] : grid.fences
  drawFences(ctx, grid, s, fences)
  // From north to south: a drawing that overflows upwards goes in front of the building, tree or fence above it.
  // A row of fences comes before the trees of its row.
  const rows = new Map<number, Fence[]>()
  for (const f of fences) {
    if (rows.has(f.y)) rows.get(f.y)?.push(f)
    else rows.set(f.y, [f])
  }
  const placed: (Building | Tree | Fence[])[] = [...rows.values(), ...grid.buildings, ...(mode === 'map' ? [] : grid.trees)]
  const bottom = (item: Building | Tree | Fence[]) =>
    Array.isArray(item) ? item[0].y + 1 : item.y + (isTreeType(item.type) ? 1 : BUILDING_TYPES[item.type].height)
  // A stable sort keeps the fence rows first on a tie.
  for (const item of placed.sort((a, b) => bottom(a) - bottom(b))) {
    if (Array.isArray(item)) drawFenceRow(ctx, grid, s, item)
    else if (isTreeType(item.type)) drawTree(ctx, item.type, item.x, item.y, s, 1, item as Tree)
    else drawBuilding(ctx, item.type, item.x, item.y, s, 1, margins, mode)
  }

  drawGridLines(ctx, grid, s, lines)
}

export function drawGridLines(ctx: CanvasRenderingContext2D, grid: Grid, s: number, lines: GridLines): void {
  const scale = ctx.getTransform().a
  const edge = (n: number) => Math.round(n * s * scale) / scale
  if (lines.cells) {
    ctx.lineWidth = 1
    ctx.strokeStyle = 'rgba(0,0,0,0.08)'
    ctx.beginPath()
    for (let x = 1; x < grid.width; x++) {
      if (x % ACRE_SIZE === 0) continue
      ctx.moveTo(x * s + 0.5, 0)
      ctx.lineTo(x * s + 0.5, grid.height * s)
    }
    for (let y = 1; y < grid.height; y++) {
      if (y % ACRE_SIZE === 0) continue
      ctx.moveTo(0, y * s + 0.5)
      ctx.lineTo(grid.width * s, y * s + 0.5)
    }
    ctx.stroke()
  }
  if (lines.acres) {
    drawAcreLines(ctx, grid, s, edge)
    drawAcreLabels(ctx, grid, s)
  }
}

// Like the game map: dashed lines between acres only, past the edge of the map. Sizes in cells, measured on capture 27.
function drawAcreLines(ctx: CanvasRenderingContext2D, grid: Grid, s: number, edge: (n: number) => number): void {
  const o = ACRE_OVERHANG * s
  ctx.save()
  ctx.lineWidth = Math.min(3, Math.max(1, 0.28 * s))
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'
  ctx.setLineDash([1.3 * s, 0.75 * s])
  ctx.beginPath()
  for (let x = ACRE_SIZE; x < grid.width; x += ACRE_SIZE) {
    ctx.moveTo(edge(x), -o)
    ctx.lineTo(edge(x), grid.height * s + o)
  }
  for (let y = ACRE_SIZE; y < grid.height; y += ACRE_SIZE) {
    ctx.moveTo(-o, edge(y))
    ctx.lineTo(grid.width * s + o, edge(y))
  }
  ctx.stroke()
  ctx.restore()
}

function drawAcreLabels(ctx: CanvasRenderingContext2D, grid: Grid, s: number): void {
  const o = ACRE_OVERHANG * s
  const a = ACRE_SIZE * s
  ctx.save()
  ctx.fillStyle = '#46a091'
  ctx.font = `600 ${Math.min(24, Math.max(11, 3 * s))}px "Nunito Variable", sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let row = 0; row < grid.height / ACRE_SIZE; row++) {
    ctx.fillText(String.fromCharCode(65 + row), -o, (row + 0.5) * a)
  }
  for (let col = 0; col < grid.width / ACRE_SIZE; col++) {
    ctx.fillText(String(col + 1), (col + 0.5) * a, grid.height * s + o)
  }
  ctx.restore()
}

function drawBuilding(
  ctx: CanvasRenderingContext2D,
  type: BuildingType,
  x: number,
  y: number,
  s: number,
  alpha: number,
  margins: boolean,
  mode: RenderMode,
  fill = BUILDING_FILL,
): void {
  const { width, height, inner, parts: ownParts, frontClearance = 0, coastal } = BUILDING_TYPES[type]
  const surfaceHeight = height - frontClearance
  const icon = mode === 'map' && fill === BUILDING_FILL ? buildingMapImage(type) : undefined
  const image = icon?.image ?? (fill === BUILDING_FILL ? buildingImage(type) : undefined)
  ctx.save()
  if (image) {
    const floor = BUILDING_FLOOR[type]
    if (floor) {
      const cells = buildingSurfaceParts(type).flatMap((p) =>
        Array.from({ length: p.width * p.height }, (_, k) => ({ x: p.x + (k % p.width), y: p.y + Math.floor(k / p.width), quarters: 15 })),
      )
      const outline = insetContour(width, height, cells, margins ? MARGIN_INSET : 0)
      ctx.save()
      ctx.translate(x * s, y * s)
      ctx.scale(s, s)
      ctx.globalAlpha = alpha
      ctx.fillStyle = floor.fill
      ctx.fill(outline)
      // One border inside the whole outline: the clip keeps the inner half of the line.
      ctx.clip(outline)
      ctx.lineWidth = 2 * Math.max(1 / s, FLOOR_BORDER)
      ctx.strokeStyle = floor.border
      ctx.stroke(outline)
      ctx.restore()
    }
    const box = (!icon && BUILDING_ART_BOX[type]) || inner || { x: 0, y: 0, width, height: surfaceHeight }
    ctx.globalAlpha = alpha
    ctx.fillStyle = fill
    // The game map shows the airport's rock and beach, not its deck.
    if (ownParts && !floor && !(icon && coastal)) for (const p of buildingSurfaceParts(type)) ctx.fillRect((x + p.x) * s, (y + p.y) * s, p.width * s, p.height * s)
    const drawnWidth = (icon?.width ?? box.width) * s
    const drawnHeight = drawnWidth * image.naturalHeight / image.naturalWidth
    const left = (x + box.x) * s + (icon ? (box.width * s - drawnWidth) / 2 : 0)
    const top = (y + box.y) * s + (icon ? ((inner ? box.height / 2 : mapIconY(type)) + icon.offsetY) * s - drawnHeight / 2 : box.height * s - drawnHeight)
    ctx.drawImage(image, left, top, drawnWidth, drawnHeight)
    ctx.restore()
    return
  }
  ctx.globalAlpha = inner && !ownParts ? alpha * PLAZA_OPACITY : alpha
  ctx.fillStyle = fill
  const parts = fill === BUILDING_REFUSED_FILL ? footprintParts(type) : buildingSurfaceParts(type)
  for (const p of parts) ctx.fillRect((x + p.x) * s, (y + p.y) * s, p.width * s, p.height * s)
  if (inner) {
    ctx.globalAlpha = alpha
    ctx.fillRect((x + inner.x) * s, (y + inner.y) * s, inner.width * s, inner.height * s)
  }
  ctx.restore()
}

// A refused spot shows in red, more opaque: at the usual opacity the red turns brown over the grass.
export function drawBuildingPreview(
  ctx: CanvasRenderingContext2D,
  type: BuildingType,
  x: number,
  y: number,
  s: number,
  allowed: boolean,
  margins: boolean,
  mode: RenderMode = 'plan',
): void {
  if (allowed) drawBuilding(ctx, type, x, y, s, PREVIEW_OPACITY, margins, mode)
  else drawBuilding(ctx, type, x, y, s, REFUSED_OPACITY, margins, mode, BUILDING_REFUSED_FILL)
  ctx.beginPath()
  for (const p of footprintParts(type)) ctx.rect((x + p.x) * s, (y + p.y) * s, p.width * s, p.height * s)
  strokePreviewOutline(ctx)
}

function polygonPath(ctx: CanvasRenderingContext2D, points: Point[], s: number): void {
  ctx.beginPath()
  for (const [x, y] of points) ctx.lineTo(x * s, y * s)
  ctx.closePath()
}

function drawInfraShape(ctx: CanvasRenderingContext2D, shape: InfraShape, color: string, s: number, alpha: number): void {
  ctx.save()
  ctx.globalAlpha = alpha
  polygonPath(ctx, shape.corners, s)
  ctx.fillStyle = color
  ctx.fill()
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)'
  for (const rail of shape.rails ?? []) {
    polygonPath(ctx, rail, s)
    ctx.fill()
  }
  ctx.lineWidth = Math.max(1, 0.06 * s)
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)'
  ctx.beginPath()
  for (const [[ax, ay], [bx, by]] of shape.dividers) {
    ctx.moveTo(ax * s, ay * s)
    ctx.lineTo(bx * s, by * s)
  }
  ctx.stroke()
  polygonPath(ctx, shape.corners, s)
  ctx.stroke()
  if (shape.arrow) {
    const [[fx, fy], [tx, ty]] = shape.arrow
    const head = 0.45 * s
    const angle = Math.atan2(ty - fy, tx - fx)
    ctx.beginPath()
    ctx.moveTo(fx * s, fy * s)
    ctx.lineTo(tx * s, ty * s)
    for (const turn of [-1, 1]) {
      ctx.moveTo(tx * s, ty * s)
      ctx.lineTo(tx * s - head * Math.cos(angle + turn * 0.6), ty * s - head * Math.sin(angle + turn * 0.6))
    }
    ctx.lineWidth = Math.max(1.5, 0.12 * s)
    ctx.lineCap = 'round'
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'
    ctx.stroke()
  }
  ctx.restore()
}

function drawBridge(ctx: CanvasRenderingContext2D, bridge: Bridge, s: number, alpha: number, mode: RenderMode): void {
  if (mode === 'map') drawMapBridge(ctx, bridge, s, alpha, MAP_BRIDGE_COLOR)
  else if (!drawBridgeArt(ctx, bridge, s, alpha)) drawInfraShape(ctx, bridgeShape(bridge), BRIDGE_TYPES[bridge.type].color, s, alpha)
}

function drawIncline(ctx: CanvasRenderingContext2D, grid: Grid, incline: Incline, s: number, alpha: number, mode: RenderMode): void {
  const [fx, fy] = inclineFoot(incline)
  if (mode === 'map') drawMapIncline(ctx, incline, s, alpha)
  else if (!drawInclineArt(ctx, incline, grid.levels[fy * grid.width + fx], s, alpha)) drawInfraShape(ctx, inclineShape(incline), INCLINE_TYPES[incline.type].color, s, alpha)
}

function drawInfrastructure(ctx: CanvasRenderingContext2D, grid: Grid, s: number, mode: RenderMode): void {
  for (const b of grid.bridges) drawBridge(ctx, b, s, 1, mode)
  for (const i of grid.inclines) drawIncline(ctx, grid, i, s, 1, mode)
}

export function drawInfraPreview(ctx: CanvasRenderingContext2D, grid: Grid, placed: PlacedInfra, s: number, allowed: boolean, mode: RenderMode): void {
  const shape = placedShape(placed)
  if (allowed) {
    if (placed.kind === 'bridge') drawBridge(ctx, placed.value, s, PREVIEW_OPACITY, mode)
    else drawIncline(ctx, grid, placed.value, s, PREVIEW_OPACITY, mode)
  } else drawInfraShape(ctx, { ...shape, rails: undefined }, BUILDING_REFUSED_FILL, s, REFUSED_OPACITY)
  polygonPath(ctx, shape.corners, s)
  strokePreviewOutline(ctx)
}

export function drawInfraHighlight(ctx: CanvasRenderingContext2D, shape: InfraShape, s: number, selected: boolean): void {
  ctx.save()
  ctx.lineWidth = Math.max(2, 0.2 * s)
  ctx.lineJoin = 'round'
  ctx.strokeStyle = selected ? BUILDING_SELECTED_STROKE : BUILDING_HOVER_STROKE
  polygonPath(ctx, shape.corners, s)
  ctx.stroke()
  ctx.restore()
}

function strokePreviewOutline(ctx: CanvasRenderingContext2D): void {
  ctx.lineWidth = 1
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)'
  ctx.stroke()
}

// Drawn just outside the footprint, so it hides neither the building nor its red.
export function drawBuildingHighlight(ctx: CanvasRenderingContext2D, type: BuildingType, x: number, y: number, s: number, selected: boolean): void {
  const { width, height } = BUILDING_TYPES[type]
  strokeHighlight(ctx, x, y, width, height, s, selected)
}

function strokeHighlight(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, s: number, selected: boolean): void {
  const line = Math.max(2, 0.2 * s)
  const out = line / 2 + Math.max(1, 0.08 * s)
  ctx.save()
  ctx.lineWidth = line
  ctx.strokeStyle = selected ? BUILDING_SELECTED_STROKE : BUILDING_HOVER_STROKE
  ctx.beginPath()
  ctx.roundRect(x * s - out, y * s - out, width * s + 2 * out, height * s + 2 * out, Math.max(2, 0.4 * s))
  ctx.stroke()
  ctx.restore()
}

export function drawTreePreview(
  ctx: CanvasRenderingContext2D,
  type: TreeType,
  x: number,
  y: number,
  s: number,
  allowed: boolean,
  variety?: TreeVariety,
): void {
  if (allowed) drawTree(ctx, type, x, y, s, PREVIEW_OPACITY, variety)
  else {
    ctx.save()
    ctx.globalAlpha = REFUSED_OPACITY
    ctx.fillStyle = BUILDING_REFUSED_FILL
    ctx.fillRect(x * s, y * s, s, s)
    ctx.restore()
  }
  ctx.beginPath()
  ctx.rect(x * s, y * s, s, s)
  strokePreviewOutline(ctx)
}

export function drawFencePreview(ctx: CanvasRenderingContext2D, grid: Grid, fence: Fence, s: number, allowed: boolean): void {
  ctx.save()
  if (allowed) {
    ctx.globalAlpha = PREVIEW_OPACITY
    const shown = { ...grid, fences: [...grid.fences, fence] }
    drawFences(ctx, shown, s, [fence])
    drawFenceRow(ctx, shown, s, [fence])
  } else {
    ctx.globalAlpha = REFUSED_OPACITY
    ctx.fillStyle = BUILDING_REFUSED_FILL
    ctx.fillRect(fence.x * s, fence.y * s, s, s)
  }
  ctx.restore()
  ctx.beginPath()
  ctx.rect(fence.x * s, fence.y * s, s, s)
  strokePreviewOutline(ctx)
}

// Outlines the trunk cell only: the rules use that cell, not the crown. Also for a fence.
export function drawTreeHighlight(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, selected: boolean): void {
  strokeHighlight(ctx, x, y, 1, 1, s, selected)
}

export function drawTextHighlight(ctx: CanvasRenderingContext2D, t: IslandText, s: number, selected: boolean): void {
  const { x, y, width, height } = textBox(t)
  strokeHighlight(ctx, x, y, width, height, s, selected)
}

export function drawMouthHighlight(ctx: CanvasRenderingContext2D, grid: Grid, mouth: Mouth, s: number, selected: boolean): void {
  const { sea, water } = mouthCells(grid, mouth)
  const xs = [...sea, ...water].map(([x]) => x)
  const ys = [...sea, ...water].map(([, y]) => y)
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)]
  strokeHighlight(ctx, x0, y0, Math.max(...xs) + 1 - x0, Math.max(...ys) + 1 - y0, s, selected)
}

export function drawSelectionRect(ctx: CanvasRenderingContext2D, [ax, ay]: [number, number], [bx, by]: [number, number], s: number): void {
  ctx.save()
  ctx.fillStyle = BUILDING_SELECTED_STROKE
  ctx.strokeStyle = BUILDING_SELECTED_STROKE
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.rect(Math.min(ax, bx) * s, Math.min(ay, by) * s, Math.abs(bx - ax) * s, Math.abs(by - ay) * s)
  ctx.globalAlpha = 0.15
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.stroke()
  ctx.restore()
}

export function brushOutline({ size: n, rounded }: Brush): [number, number][] {
  const c = rounded && n > 1 ? 1 : 0
  return [[c, 0], [n - c, 0], [n, c], [n, n - c], [n - c, n], [c, n], [0, n - c], [0, c]]
}

export function drawBrushOutline(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  brush: Brush,
  cellSize: number,
): void {
  const s = cellSize
  const x0 = (ax + brush.cells[0].dx) * s
  const y0 = (ay + brush.cells[0].dy) * s
  ctx.beginPath()
  for (const [x, y] of brushOutline(brush)) ctx.lineTo(x0 + x * s, y0 + y * s)
  ctx.closePath()
  strokePreviewOutline(ctx)
}
