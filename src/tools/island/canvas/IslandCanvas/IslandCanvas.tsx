import { drawOverlay } from '@/tools/island/render/drawOverlay'
import { type Ref, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { loadBridgeArt } from '@/tools/island/render/bridgeArt'
import { loadBuildingArt } from '@/tools/island/render/buildingArt'
import { loadInclineArt } from '@/tools/island/render/inclineArt'
import { drawCoastTemplatePreview } from '@/tools/island/render/pieceArt'
import { drawSeaWaves } from '@/tools/island/render/seaWaves'
import { loadTreeArt } from '@/tools/island/render/treeArt'
import {
  type GridLines,
  MAP_MARGIN,
  type RenderMode,
  drawBrushOutline,
  drawBuildingHighlight,
  drawBuildingPreview,
  drawFencePreview,
  drawGrid,
  drawGridLines,
  drawInfraHighlight,
  drawInfraPreview,
  drawMouthHighlight,
  drawSelectionRect,
  drawTextHighlight,
  drawTreeHighlight,
  drawTreePreview,
} from '@/tools/island/render/drawGrid'
import { drawTexts, textAt } from '@/tools/island/render/drawTexts'
import { type ActiveTool, type Brush, type Category, applyTool, brushAnchor } from '@/tools/island/terrain/brush'
import {
  type BuildingType,
  buildingAt,
  buildingOrigin,
  buildingRefusal,
  canPlaceBuilding,
  isLocked,
  moveBuilding,
  placeBuilding,
} from '@/tools/island/terrain/buildings'
import { stampRockSlope, stampShore, stampTallRock } from '@/tools/island/terrain/coast'
import { COAST_SLOTS, type CoastPieceDef, type CoastSlot } from '@/tools/island/terrain/coastCatalog'
import { GUIDE_SLOTS, slotAt } from '@/tools/island/terrain/coastGuide'
import { coastTemplateNear, coastTemplateRefusal, placeCoastTemplate } from '@/tools/island/terrain/coastTemplates'
import { stampFloor } from '@/tools/island/terrain/floor'
import { ACRE_SIZE, Floor, type Grid } from '@/tools/island/terrain/grid'
import {
  type InfraHit,
  type InfraPlacement,
  canAddBridge,
  canAddIncline,
  findBridge,
  findIncline,
  infraAt,
  moveInfra,
  movedInfraRefusal,
  newInfraRefusal,
  placeBridge,
  placeIncline,
  placedAt,
  setInfra,
} from '@/tools/island/terrain/infraPlacement'
import {
  type InfraOptions,
  type InfraShape,
  type PlacedInfra,
  type Point,
  placedShape,
} from '@/tools/island/terrain/infrastructure'
import { cellsOnLine } from '@/tools/island/terrain/line'
import { type Mouth, mouthAt } from '@/tools/island/terrain/mouths'
import {
  type Selection,
  clampMove,
  isFence,
  isTree,
  liveSelection,
  moveSelection,
  refusedInSelection,
  removeSelection,
  selectInRect,
} from '@/tools/island/terrain/selection'
import { type IslandText, TEXT_MAX_LENGTH, TEXT_SIZES, type TextStyle, cleanText, textPosition } from '@/tools/island/terrain/texts'
import { type TreeType, type TreeVariety, canPlaceTree, placeTree, treeAt, treeRefusal } from '@/tools/island/terrain/trees'
import { stampWater } from '@/tools/island/terrain/water'
import { buildingRefusalMessage, fenceRefusalMessage, infraRefusalMessage, pieceRefusalMessage, treeRefusalMessage } from '@/tools/island/editor/refusalMessages'
import { type FenceChoice, fenceAt, fenceRefusal, placeFence } from '@/tools/island/terrain/fences'
import type { GuideTarget } from '@/tools/island/palettes/coast/CoastGuidePicker/CoastGuidePicker'
import { BUILDING_HOVER_STROKE } from '@/tools/island/render/levelColors'
import { acreName } from '@/tools/island/terrain/zone'
import './IslandCanvas.css'

const MIN_CELL_SIZE = 2
const MAX_CELL_SIZE = 128
// Leaves the top and bottom pills clear: 52 px at 16 px from the edge, plus a gap.
const FIT_MARGIN_X = 24
const FIT_MARGIN_Y = 76
const PHONE_FIT_MARGIN = 12
const ZOOM_SPEED = 0.01
const ZOOM_STEP = 1.5
// A mouse notch sends about 100 px. Without a cap, one notch zooms ×2.7.
const WHEEL_ZOOM_MAX = 1.2
const LINE_HEIGHT = 16
// A finger that moves less than this is still a tap.
const TOUCH_SLOP = 8
const KEY_PAN_SPEED = 1400
// Physical positions: WASD on QWERTY is ZQSD on AZERTY.
// A readable field when the map is zoomed out.
const MIN_EDITOR_FONT = 14
const PAN_KEYS: Record<string, Point> = { KeyW: [0, -1], KeyA: [-1, 0], KeyS: [0, 1], KeyD: [1, 0] }

export type View = { cellSize: number; x: number; y: number }

export type CanvasHandle = {
  zoomIn: () => void
  zoomOut: () => void
  fit: () => void
  deleteSelection: () => boolean
  clearSelection: () => void
  // Restyles the selected texts.
  styleSelection: (style: Partial<TextStyle>) => void
  viewport: () => View
  centerOn: (x: number, y: number) => void
  // Starts the pan of a held key. False for any other key.
  holdPanKey: (code: string) => boolean
}

export type WheelZoomModifier = 'command' | 'option'

type Props = {
  ref: Ref<CanvasHandle>
  initialView?: View
  grid: Grid
  level: number
  category: Category
  floor: Floor
  building: BuildingType
  tree: TreeType
  variety: TreeVariety
  textStyle: TextStyle
  fence: FenceChoice
  coastTemplate: CoastPieceDef
  infra: InfraOptions
  tool: ActiveTool
  brush: Brush
  lines: GridLines
  mode: RenderMode
  overlay?: ImageBitmap
  margins: boolean
  free: boolean
  wheelZoomModifier: WheelZoomModifier
  onStrokeStart: () => void
  onStrokeEnd: () => void
  // The stroke ends without a history step: the island goes back to how it was at its start.
  onStrokeCancel: () => void
  onSelectionChange: (selected: boolean) => void
  onRefuse: (message: string) => void
  // Called after the frame that shows it.
  onViewChange: (view: View, width: number, height: number) => void
  onGuidePick: (target: GuideTarget) => void
}

function mapPanels() {
  return document.querySelectorAll<HTMLElement>('[data-map-panel]')
}

// On a phone, the panels hold the edges of the window, and the map fits between them. The CSS of each panel says
// which edge it holds (--map-edge); without one, the desktop panels float over the map.
function fitArea(width: number, height: number, panels: Iterable<HTMLElement>) {
  const area = { left: 0, top: 0, right: width, bottom: height }
  let held = false
  // offset* and not getBoundingClientRect: the opening bubble scales the panels.
  for (const panel of panels) {
    const edge = getComputedStyle(panel).getPropertyValue('--map-edge').trim()
    if (edge === 'top') area.top = Math.max(area.top, panel.offsetTop + panel.offsetHeight)
    else if (edge === 'bottom') area.bottom = Math.min(area.bottom, panel.offsetTop)
    else if (edge === 'left') area.left = Math.max(area.left, panel.offsetLeft + panel.offsetWidth)
    else if (edge === 'right') area.right = Math.min(area.right, panel.offsetLeft)
    else continue
    held = true
  }
  if (!held) return { left: FIT_MARGIN_X, top: FIT_MARGIN_Y, right: width - FIT_MARGIN_X, bottom: height - FIT_MARGIN_Y }
  return { left: area.left + PHONE_FIT_MARGIN, top: area.top + PHONE_FIT_MARGIN, right: area.right - PHONE_FIT_MARGIN, bottom: area.bottom - PHONE_FIT_MARGIN }
}

type Area = ReturnType<typeof fitArea>

// A small phone fits the map under MIN_CELL_SIZE: the zoom can then go out to the fit, not past it.
function minCellSize(grid: Grid, area: Area) {
  return Math.min(MIN_CELL_SIZE, fitInArea(grid, area).cellSize)
}

function fitView(grid: Grid, width: number, height: number, panels: Iterable<HTMLElement> = mapPanels()): View {
  return fitInArea(grid, fitArea(width, height, panels))
}

function fitInArea(grid: Grid, area: Area): View {
  const cellSize = Math.min(
    (area.right - area.left) / (grid.width + 2 * MAP_MARGIN),
    (area.bottom - area.top) / (grid.height + MAP_MARGIN),
  )
  return {
    cellSize,
    x: (area.left + area.right - grid.width * cellSize) / 2,
    y: (area.top + area.bottom - (grid.height + MAP_MARGIN) * cellSize) / 2,
  }
}

// When the window changes size, as when the phone turns, the place at the centre of the map area stays at its centre,
// and the zoom changes like the fit, so about the same place shows.
function keepView(grid: Grid, view: View, from: Area, to: Area): View {
  const k = fitInArea(grid, to).cellSize / fitInArea(grid, from).cellSize
  const cellSize = Math.min(MAX_CELL_SIZE, Math.max(minCellSize(grid, to), view.cellSize * k))
  const scale = cellSize / view.cellSize
  return {
    cellSize,
    x: (to.left + to.right) / 2 - ((from.left + from.right) / 2 - view.x) * scale,
    y: (to.top + to.bottom) / 2 - ((from.top + from.bottom) / 2 - view.y) * scale,
  }
}

function sameCell(a: [number, number], b: [number, number]): boolean {
  return a[0] === b[0] && a[1] === b[1]
}

function shapeCentre({ corners }: InfraShape): Point {
  return [corners.reduce((sum, [x]) => sum + x, 0) / corners.length, corners.reduce((sum, [, y]) => sum + y, 0) / corners.length]
}

// Trackpad pinch arrives as a wheel event with ctrlKey, and Firefox zooms the page on Cmd+wheel.
// Blocked on the whole page so it never zooms the menu.
function blockPageZoom(e: WheelEvent) {
  if (e.ctrlKey || e.metaKey) e.preventDefault()
}

export function IslandCanvas({ ref, initialView, grid, level, category, floor, building, tree, variety, textStyle, fence, coastTemplate, infra, tool, brush, lines, mode, overlay, margins, free, wheelZoomModifier, onStrokeStart, onStrokeEnd, onStrokeCancel, onSelectionChange, onRefuse, onViewChange, onGuidePick }: Props) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const seaRef = useRef<HTMLCanvasElement>(null)
  const hover = useRef<[number, number] | null>(null)
  // Pointer in cells, not rounded: bridges and inclines snap to half cells.
  const pointer = useRef<Point | null>(null)
  const lastStamp = useRef<[number, number] | null>(null)
  const lastPoint = useRef<[number, number] | null>(null)
  // A right-button stroke erases with the brush.
  const erasing = useRef(false)
  const lastClient = useRef<{ clientX: number; clientY: number } | null>(null)
  const panKeys = useRef(new Set<string>())
  const keyPanFrame = useRef(0)
  const shiftDown = useRef(false)
  // Last Shift preview, kept while its line stays the same: computing it can take a whole frame.
  const preview = useRef<{ from: [number, number]; to: [number, number]; grid: Grid } | null>(null)
  const pan = useRef<[number, number] | null>(null)
  const [panning, setPanning] = useState(false)
  // One finger draws, two pan and zoom. The first finger acts once it moves or lifts, so a second finger can still make it a gesture.
  const touches = useRef(new Map<number, Point>())
  const pendingTouch = useRef<React.PointerEvent<HTMLCanvasElement> | null>(null)
  const pinch = useRef<{ centre: Point; distance: number } | null>(null)
  const placing = useRef(false)
  const drag = useRef<{ index: number; from: [number, number]; offset: [number, number] } | null>(null)
  const selection = useRef<Selection>([])
  const marquee = useRef<{ from: Point; to: Point } | null>(null)
  const groupDrag = useRef<{
    start: [number, number]
    delta: [number, number]
    lists: Pick<Grid, 'buildings' | 'bridges' | 'inclines' | 'trees' | 'texts' | 'fences'>
    selection: Selection
  } | null>(null)
  const hoveredCell = useRef<[number, number] | null>(null)
  // Draggable, so no brush or placement preview.
  const hovered = useRef(-1)
  const hoveredTree = useRef(-1)
  const hoveredFence = useRef(-1)
  const hoveredPoint = useRef<Point | null>(null)
  const hoveredText = useRef(-1)
  const textDrag = useRef<{ index: number; offset: Point; from: Point } | null>(null)
  // index -1: a new text. The edited text is hidden under its field.
  const [editing, setEditing] = useState<{ index: number; x: number; y: number } & TextStyle | null>(null)
  const editRef = useRef<typeof editing>(null)
  const keepFocus = useRef(false)
  const editInput = useRef<HTMLInputElement>(null)
  const infraHover = useRef<InfraHit | undefined>(undefined)
  const hoveredMouth = useRef<Mouth | undefined>(undefined)
  const infraDrag = useRef<{ hit: InfraHit; offset: Point; from: PlacedInfra; valid: boolean } | null>(null)
  const infraShown = useRef('')
  const [buildingCursor, setBuildingCursor] = useState<'grab' | 'grabbing' | null>(null)
  // It takes the click, so no tool preview.
  const guideHover = useRef<CoastSlot | undefined>(undefined)
  const [guideCursor, setGuideCursor] = useState(false)
  const [size, setSize] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }))
  // The panels are not in the page yet: the mount effect fits the map again.
  const view = useRef<View>(initialView ?? fitView(grid, size.width, size.height, []))
  const area = useRef<Area | null>(null)
  const reportedView = useRef<{ view: View; size: typeof size } | null>(null)
  const frame = useRef(0)
  const latestRedraw = useRef(() => {})
  const latestHover = useRef<(e: { clientX: number; clientY: number }) => void>(() => {})
  // The canvas does not wait for web fonts: draw the labels again once Nunito is loaded.
  const [, setFontLoaded] = useState(false)
  // Same for the building drawings.
  const [, setArtLoaded] = useState(false)

  // On the game map, the waves move on a canvas of their own under the see-through sea of the grid.
  function drawSea(time: number) {
    const canvas = seaRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = window.devicePixelRatio
    const { cellSize, x, y } = view.current
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (mode !== 'map') return
    ctx.setTransform(dpr, 0, 0, dpr, Math.round(dpr * x), Math.round(dpr * y))
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    drawSeaWaves(ctx, cellSize, still ? 0 : time / 1000)
  }

  function redraw() {
    drawSea(performance.now())
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = window.devicePixelRatio
    const { cellSize, x, y } = view.current
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.setTransform(dpr, 0, 0, dpr, Math.round(dpr * x), Math.round(dpr * y))
    drawGrid(ctx, grid, cellSize, lines, mode, previewLine(), margins, mode !== 'map')
    if (overlay) {
      drawOverlay(ctx, overlay, cellSize)
      ctx.save()
      ctx.beginPath()
      ctx.rect(-MAP_MARGIN * cellSize, 0, (grid.width + 2 * MAP_MARGIN) * cellSize, (grid.height + MAP_MARGIN) * cellSize)
      ctx.clip()
      drawGridLines(ctx, grid, cellSize, lines)
      ctx.restore()
    }
    drawTexts(ctx, editing ? grid.texts.filter((_, i) => i !== editing.index) : grid.texts, cellSize)
    const index = drag.current?.index ?? hovered.current
    const underPointer = grid.buildings[index]
    if (drag.current && underPointer) {
      if (!canPlaceBuilding(grid, underPointer.type, underPointer.x, underPointer.y, index, free)) {
        drawBuildingPreview(ctx, underPointer.type, underPointer.x, underPointer.y, cellSize, false, margins, mode)
      }
    } else if (tool !== 'cursor' && hover.current && !guideHover.current && !underPointer && hoveredTree.current < 0 && hoveredFence.current < 0 && hoveredText.current < 0 && !infraHover.current && !infraDrag.current && !hoveredMouth.current) {
      if (category === 'trees') drawTreePreview(ctx, tree, ...hover.current, cellSize, canPlaceTree(grid, tree, ...hover.current, -1, free), variety)
      else if (category === 'fences') {
        const [hx, hy] = hover.current
        drawFencePreview(ctx, grid, { x: hx, y: hy, ...fence }, cellSize, !fenceRefusal(grid, hx, hy))
      }
      else if (category === 'buildings') {
        drawBuildingPreview(ctx, building, ...hover.current, cellSize, canPlaceBuilding(grid, building, ...hover.current, -1, free), margins, mode)
      } else if (category === 'coastTemplate') {
        const placement = coastTemplateNear(grid, coastTemplate, ...hover.current)
        if (tool === 'brush') drawCoastTemplatePreview(ctx, placement, cellSize, !coastTemplateRefusal(grid, placement))
      } else if (category !== 'infrastructure' && category !== 'texts') drawBrushOutline(ctx, ...hover.current, brush, cellSize)
    }
    drawInfraOverlay(ctx, cellSize, !underPointer)
    drawGuide(ctx, cellSize)
    const selected = selection.current
    if (underPointer && !selected.includes(underPointer)) drawBuildingHighlight(ctx, underPointer.type, underPointer.x, underPointer.y, cellSize, false)
    for (const b of grid.buildings) if (selected.includes(b)) drawBuildingHighlight(ctx, b.type, b.x, b.y, cellSize, true)
    const treeUnder = grid.trees[hoveredTree.current]
    if (treeUnder && !selected.includes(treeUnder)) drawTreeHighlight(ctx, treeUnder.x, treeUnder.y, cellSize, false)
    for (const t of grid.trees) if (selected.includes(t)) drawTreeHighlight(ctx, t.x, t.y, cellSize, true)
    const fenceUnder = grid.fences[hoveredFence.current]
    if (fenceUnder && !selected.includes(fenceUnder)) drawTreeHighlight(ctx, fenceUnder.x, fenceUnder.y, cellSize, false)
    for (const f of grid.fences) if (selected.includes(f)) drawTreeHighlight(ctx, f.x, f.y, cellSize, true)
    const textUnder = grid.texts[hoveredText.current]
    if (textUnder && !selected.includes(textUnder)) drawTextHighlight(ctx, textUnder, cellSize, false)
    for (const t of grid.texts) if (selected.includes(t)) drawTextHighlight(ctx, t, cellSize, true)
    const mouthUnder = hoveredMouth.current
    if (mouthUnder && !selected.includes(mouthUnder)) drawMouthHighlight(ctx, grid, mouthUnder, cellSize, false)
    for (const m of grid.mouths) if (selected.includes(m)) drawMouthHighlight(ctx, grid, m, cellSize, true)
    // A group dropped here goes back: its refused objects show in red.
    if (groupDrag.current) {
      for (const item of refusedInSelection(grid, selected, free)) {
        if ('u' in item) drawInfraPreview(ctx, grid, { kind: 'bridge', value: item }, cellSize, false, mode)
        else if ('side' in item) drawInfraPreview(ctx, grid, { kind: 'incline', value: item }, cellSize, false, mode)
        else if (isTree(item)) drawTreePreview(ctx, item.type, item.x, item.y, cellSize, false, item)
        else if (isFence(item)) drawFencePreview(ctx, grid, item, cellSize, false)
        else drawBuildingPreview(ctx, item.type, item.x, item.y, cellSize, false, margins, mode)
      }
    }
    if (marquee.current) drawSelectionRect(ctx, marquee.current.from, marquee.current.to, cellSize)
    if (reportedView.current?.view !== view.current || reportedView.current.size !== size) {
      reportedView.current = { view: view.current, size }
      onViewChange(view.current, size.width, size.height)
    }
  }

  function drawGuide(ctx: CanvasRenderingContext2D, cellSize: number) {
    const guide = grid.coastGuide
    if (!guide) return
    const size = ACRE_SIZE * cellSize
    ctx.save()
    ctx.strokeStyle = BUILDING_HOVER_STROKE
    for (const slot of GUIDE_SLOTS) {
      const hovered = slot === guideHover.current
      if (guide[slot] && !hovered) continue
      const [ax, ay] = COAST_SLOTS[slot]
      if (!guide[slot]) {
        ctx.fillStyle = 'rgb(25 195 180 / 0.2)'
        ctx.fillRect(ax * size, ay * size, size, size)
      }
      ctx.lineWidth = hovered ? 3 : 2
      ctx.setLineDash(hovered ? [] : [8, 5])
      const inset = ctx.lineWidth / 2 + 1
      ctx.strokeRect(ax * size + inset, ay * size + inset, size - 2 * inset, size - 2 * inset)
    }
    ctx.restore()
  }

  function guideSlotAt(e: { clientX: number; clientY: number }): CoastSlot | undefined {
    if (!grid.coastGuide) return undefined
    const [px, py] = pointerPosition(e)
    return slotAt(Math.floor(px / ACRE_SIZE), Math.floor(py / ACRE_SIZE))
  }

  function guideTarget(slot: CoastSlot): GuideTarget {
    const { cellSize, x, y } = view.current
    const [ax, ay] = COAST_SLOTS[slot]
    const size = ACRE_SIZE * cellSize
    return { slot, acre: acreName(ax * ACRE_SIZE, ay * ACRE_SIZE), rect: { left: x + ax * size, top: y + ay * size, width: size, height: size } }
  }

  function updateGuideHover(e: { clientX: number; clientY: number }): boolean {
    const slot = busy() ? undefined : guideSlotAt(e)
    if (slot === guideHover.current) return false
    guideHover.current = slot
    setGuideCursor(slot !== undefined)
    if (slot) clearHover()
    return true
  }

  function placementAt([px, py]: Point): InfraPlacement {
    if (infra.kind === 'bridge') {
      const { bridge, valid } = findBridge(grid, infra.bridge, infra.axis, infra.size, px, py, undefined, free)
      return { kind: 'bridge', value: bridge, valid: valid && canAddBridge(grid, free) }
    }
    const { incline, valid } = findIncline(grid, infra.incline, infra.side, px, py, undefined, free)
    return { kind: 'incline', value: incline, valid: valid && canAddIncline(grid, free) }
  }

  // A dragged bridge keeps its type and axis and takes the length of the river under it.
  function dragTarget(hit: InfraHit, [px, py]: Point): InfraPlacement | undefined {
    const placed = placedAt(grid, hit)
    if (placed?.kind === 'bridge') {
      const { type, axis } = placed.value
      const { bridge, valid } = findBridge(grid, type, axis, 'auto', px, py, hit.index, free)
      return { kind: 'bridge', value: bridge, valid }
    }
    if (placed?.kind === 'incline') {
      const { type, side } = placed.value
      const { incline, valid } = findIncline(grid, type, side, px, py, hit.index, free)
      return { kind: 'incline', value: incline, valid }
    }
  }

  // `key` names what it shows, so a pointer move redraws only when it changes.
  function infraOverlay(): { key: string; draw?: (ctx: CanvasRenderingContext2D, s: number) => void } {
    const dragged = infraDrag.current
    const moved = dragged && placedAt(grid, dragged.hit)
    const placing = category === 'infrastructure' && tool !== 'cursor' && !infraHover.current ? pointer.current : null
    const target = moved ? { ...moved, valid: dragged.valid } : placing ? placementAt(placing) : undefined
    if (moved && dragged.valid) return { key: JSON.stringify(moved) }
    if (target) {
      return {
        key: JSON.stringify(target),
        draw: (ctx, s) => drawInfraPreview(ctx, grid, target, s, target.valid, mode),
      }
    }
    const hit = infraHover.current
    const placed = hit && placedAt(grid, hit)
    if (!hit || !placed || selection.current.includes(placed.value)) return { key: '' }
    return {
      key: `${hit.kind}${hit.index}`,
      draw: (ctx, s) => drawInfraHighlight(ctx, placedShape(placed), s, false),
    }
  }

  function drawInfraOverlay(ctx: CanvasRenderingContext2D, s: number, free: boolean) {
    const overlay = free ? infraOverlay() : { key: '' }
    infraShown.current = overlay.key
    overlay.draw?.(ctx, s)
    const selected = selection.current
    for (const value of grid.bridges) if (selected.includes(value)) drawInfraHighlight(ctx, placedShape({ kind: 'bridge', value }), s, true)
    for (const value of grid.inclines) if (selected.includes(value)) drawInfraHighlight(ctx, placedShape({ kind: 'incline', value }), s, true)
  }

  function busy(): boolean {
    return !!(drag.current || infraDrag.current || groupDrag.current || textDrag.current || marquee.current || lastStamp.current)
  }

  function updateInfraHover(): boolean {
    if (busy()) return false
    const clear = hovered.current < 0 && hoveredTree.current < 0 && hoveredFence.current < 0 && hoveredText.current < 0
    const hit = pointer.current && clear ? infraAt(grid, ...pointer.current) : undefined
    const mouth = pointer.current && clear && !hit ? selectableMouthAt(pointer.current) : undefined
    const before = infraHover.current
    const mouthBefore = hoveredMouth.current
    infraHover.current = hit
    hoveredMouth.current = mouth
    if (clear) setBuildingCursor(hit ? 'grab' : null)
    return hit?.kind !== before?.kind || hit?.index !== before?.index || mouth !== mouthBefore
  }

  // Outside Pro mode, a mouth is fixed like a fixed building. A bridge or a template placed on the
  // channel takes the click instead.
  function selectableMouthAt([px, py]: Point): Mouth | undefined {
    if (!free || tool !== 'cursor' && (category === 'infrastructure' || category === 'coastTemplate')) return undefined
    return mouthAt(grid, Math.floor(px), Math.floor(py))
  }

  function requestRedraw() {
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      latestRedraw.current()
    })
  }

  // The Shift line is painted on a copy, so the preview follows the rules.
  function previewLine(): Grid | undefined {
    if (category === 'buildings' || category === 'infrastructure' || category === 'trees' || category === 'texts' || category === 'fences' || category === 'coastTemplate' || tool === 'cursor') return undefined
    if (!shiftDown.current || !lastPoint.current || lastStamp.current || !hover.current) return undefined
    if (hovered.current >= 0 || infraHover.current || hoveredMouth.current) return undefined
    const [from, to] = [lastPoint.current, hover.current]
    const cached = preview.current
    if (cached && sameCell(cached.from, from) && sameCell(cached.to, to)) return cached.grid
    const copy = {
      ...grid,
      levels: grid.levels.slice(),
      shapes: grid.shapes.slice(),
      water: grid.water.slice(),
      floors: grid.floors.slice(),
      floorShapes: grid.floorShapes.slice(),
      island: grid.island.slice(),
      beach: grid.beach.slice(),
      rocks: grid.rocks.slice(),
      tallRocks: grid.tallRocks.slice(),
      rockSlopes: grid.rockSlopes.slice(),
      buildings: grid.buildings,
    }
    paintLine(copy, from, to)
    preview.current = { from, to, grid: copy }
    return copy
  }

  function cellAt(e: { clientX: number; clientY: number }): [number, number] {
    const { cellSize, x, y } = view.current
    if (category === 'buildings') return buildingOrigin(grid, building, (e.clientX - x) / cellSize, (e.clientY - y) / cellSize)
    if (category === 'infrastructure' || category === 'trees' || category === 'texts' || category === 'fences' || category === 'coastTemplate') return pointerCell(e)
    return [
      brushAnchor((e.clientX - x) / cellSize, brush.size),
      brushAnchor((e.clientY - y) / cellSize, brush.size),
    ]
  }

  function pointerCell(e: { clientX: number; clientY: number }): [number, number] {
    const { cellSize, x, y } = view.current
    return [Math.floor((e.clientX - x) / cellSize), Math.floor((e.clientY - y) / cellSize)]
  }

  function pointerPosition(e: { clientX: number; clientY: number }): Point {
    const { cellSize, x, y } = view.current
    return [(e.clientX - x) / cellSize, (e.clientY - y) / cellSize]
  }

  // The game map shows no tree and no fence: a hidden one is neither hovered nor selected. A locked building is not selected either.
  function shown(item: Selection[number]): boolean {
    return (mode !== 'map' || !isTree(item) && !isFence(item)) && !lockedItem(item)
  }

  function lockedItem(item: Selection[number]): boolean {
    if (!free && grid.mouths.some((m) => m === item)) return true
    const found = grid.buildings.find((b) => b === item)
    return found !== undefined && isLocked(found, free)
  }

  function unlockedBuildingAt(x: number, y: number): number {
    const index = buildingAt(grid, x, y)
    return index >= 0 && isLocked(grid.buildings[index], free) ? -1 : index
  }

  function shownTreeAt(x: number, y: number): number {
    return mode === 'map' ? -1 : treeAt(grid, x, y)
  }

  function shownFenceAt(x: number, y: number): number {
    return mode === 'map' ? -1 : fenceAt(grid, x, y)
  }

  // A text lies over the buildings and trees.
  function refreshHoveredBuilding(): boolean {
    const textIndex = hoveredPoint.current ? textAt(grid.texts, ...hoveredPoint.current) : -1
    const index = hoveredCell.current && textIndex < 0 ? unlockedBuildingAt(...hoveredCell.current) : -1
    const treeIndex = hoveredCell.current && textIndex < 0 && index < 0 ? shownTreeAt(...hoveredCell.current) : -1
    const fenceIndex = hoveredCell.current && textIndex < 0 && index < 0 ? shownFenceAt(...hoveredCell.current) : -1
    if (index === hovered.current && treeIndex === hoveredTree.current && fenceIndex === hoveredFence.current && textIndex === hoveredText.current) return false
    hovered.current = index
    hoveredTree.current = treeIndex
    hoveredFence.current = fenceIndex
    hoveredText.current = textIndex
    setBuildingCursor(index >= 0 || treeIndex >= 0 || fenceIndex >= 0 || textIndex >= 0 ? 'grab' : null)
    return true
  }

  function updateHoveredBuilding(e: { clientX: number; clientY: number }): boolean {
    if (busy()) return false
    hoveredCell.current = pointerCell(e)
    hoveredPoint.current = pointerPosition(e)
    return refreshHoveredBuilding()
  }

  function updateHover(e: { clientX: number; clientY: number }) {
    hover.current = cellAt(e)
    pointer.current = pointerPosition(e)
    updateHoveredBuilding(e)
    updateInfraHover()
  }

  function keyPan(last: number) {
    keyPanFrame.current = requestAnimationFrame((time) => {
      if (!panKeys.current.size) {
        keyPanFrame.current = 0
        return
      }
      let [dx, dy] = [0, 0]
      for (const code of panKeys.current) {
        dx += PAN_KEYS[code][0]
        dy += PAN_KEYS[code][1]
      }
      const length = Math.hypot(dx, dy)
      if (length) {
        // A frame after a pause in the browser does not jump.
        const step = (KEY_PAN_SPEED * Math.min(50, Math.max(0, time - last))) / 1000 / length
        const v = view.current
        view.current = { ...v, x: v.x - dx * step, y: v.y - dy * step }
        if (lastClient.current) latestHover.current(lastClient.current)
        latestRedraw.current()
      }
      keyPan(time)
    })
  }

  function zoomAt(cx: number, cy: number, factor: number) {
    const v = view.current
    const min = area.current ? minCellSize(grid, area.current) : MIN_CELL_SIZE
    const cellSize = Math.min(MAX_CELL_SIZE, Math.max(min, v.cellSize * factor))
    const k = cellSize / v.cellSize
    view.current = { cellSize, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k }
  }

  useImperativeHandle(ref, () => ({
    viewport() {
      return { ...view.current }
    },
    centerOn(cx, cy) {
      const { cellSize } = view.current
      view.current = { cellSize, x: size.width / 2 - cx * cellSize, y: size.height / 2 - cy * cellSize }
      requestRedraw()
    },
    zoomIn() {
      zoomAt(size.width / 2, size.height / 2, ZOOM_STEP)
      requestRedraw()
    },
    zoomOut() {
      zoomAt(size.width / 2, size.height / 2, 1 / ZOOM_STEP)
      requestRedraw()
    },
    fit() {
      view.current = fitView(grid, size.width, size.height)
      requestRedraw()
    },
    holdPanKey(code) {
      if (!PAN_KEYS[code]) return false
      panKeys.current.add(code)
      if (!keyPanFrame.current) keyPan(performance.now())
      return true
    },
    deleteSelection() {
      if (busy() || pan.current) return false
      const selected = liveSelection(grid, selection.current)
      if (!selected.length) return false
      onStrokeStart()
      removeSelection(grid, selected)
      selection.current = []
      refreshHoveredBuilding()
      updateInfraHover()
      onStrokeEnd()
      onSelectionChange(false)
      requestRedraw()
      return true
    },
    clearSelection() {
      if (busy()) return
      selection.current = []
      requestRedraw()
    },
    styleSelection(style) {
      if (busy()) return
      const selected = liveSelection(grid, selection.current)
      if (!grid.texts.some((t) => selected.includes(t))) return
      onStrokeStart()
      const restyled = new Map<Selection[number], IslandText>()
      grid.texts = grid.texts.map((t) => {
        if (!selected.includes(t)) return t
        const next = { ...t, ...style }
        restyled.set(t, next)
        return next
      })
      selection.current = selected.map((item) => restyled.get(item) ?? item)
      onStrokeEnd()
      requestRedraw()
    },
  }))

  // A selection only lives with the cursor: taking a drawing tool ends it.
  useEffect(() => {
    if (tool === 'cursor') return
    selection.current = []
  }, [tool])

  // A new tool, level or brush, and an undo or redo, all come with a render: the preview is out of date.
  useEffect(() => {
    selection.current = selection.current.filter(shown)
    latestRedraw.current = redraw
    latestHover.current = updateHover
    preview.current = null
    // R mirrors the pier under a still pointer: its origin follows the new type.
    if (category === 'buildings' && pointer.current) hover.current = buildingOrigin(grid, building, ...pointer.current)
    if (!drag.current && !lastStamp.current) refreshHoveredBuilding()
    updateInfraHover()
    requestRedraw()
  })

  // The first drawing comes before the first paint: a new island never shows the empty sea.
  // The panels are in the page now, so the phone fit can measure them.
  useLayoutEffect(() => {
    if (!initialView) view.current = fitView(grid, size.width, size.height)
    redraw()
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once, at mount
  }, [])

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current)
      frame.current = 0
      cancelAnimationFrame(keyPanFrame.current)
      keyPanFrame.current = 0
    },
    [],
  )

  // macOS sends no keyup for a key released while ⌘ is down: releasing ⌘ stops every pan.
  useEffect(() => {
    function release(e: KeyboardEvent) {
      if (e.key === 'Meta') panKeys.current.clear()
      else panKeys.current.delete(e.code)
    }
    function releaseAll() {
      panKeys.current.clear()
    }
    window.addEventListener('keyup', release)
    window.addEventListener('blur', releaseAll)
    return () => {
      window.removeEventListener('keyup', release)
      window.removeEventListener('blur', releaseAll)
    }
  }, [])

  // The waves move at the screen's frame rate: the land does not redraw for them.
  useEffect(() => {
    if (mode !== 'map' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let id = requestAnimationFrame(function tick(time) {
      drawSea(time)
      id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- drawSea reads the view from a ref
  }, [mode])

  useEffect(() => {
    document.fonts.load('600 16px "Nunito Variable"').then(() => setFontLoaded(true))
  }, [])

  useEffect(() => {
    Promise.all([loadBuildingArt(), loadBridgeArt(), loadInclineArt(), loadTreeArt()]).then(() => setArtLoaded(true))
  }, [])

  // A folded or unfolded sheet only changes the area: the view stays. The resize event comes before the observer.
  useEffect(() => {
    const measure = () => fitArea(window.innerWidth, window.innerHeight, mapPanels())
    const panels = new ResizeObserver(() => {
      area.current = measure()
    })
    for (const panel of mapPanels()) panels.observe(panel)
    const onResize = () => {
      const to = measure()
      if (area.current) view.current = keepView(grid, view.current, area.current, to)
      area.current = to
      setSize({ width: window.innerWidth, height: window.innerHeight })
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('wheel', blockPageZoom, { passive: false })
    return () => {
      panels.disconnect()
      window.removeEventListener('resize', onResize)
      window.removeEventListener('wheel', blockPageZoom)
    }
  }, [grid])

  useEffect(() => {
    function handleShift(e: KeyboardEvent) {
      if (e.key !== 'Shift' || e.repeat) return
      shiftDown.current = e.type === 'keydown'
      requestRedraw()
    }
    function handleBlur() {
      shiftDown.current = false
      requestRedraw()
    }
    window.addEventListener('keydown', handleShift)
    window.addEventListener('keyup', handleShift)
    window.addEventListener('blur', handleBlur)
    return () => {
      window.removeEventListener('keydown', handleShift)
      window.removeEventListener('keyup', handleShift)
      window.removeEventListener('blur', handleBlur)
    }
  })

  // React wheel listeners are passive, so preventDefault needs a native listener.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    function handleWheel(e: WheelEvent) {
      e.preventDefault()
      const unit = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_HEIGHT : 1
      const v = view.current
      if (e.ctrlKey || (wheelZoomModifier === 'option' ? e.altKey : e.metaKey)) {
        const factor = Math.exp(-e.deltaY * unit * ZOOM_SPEED)
        zoomAt(e.clientX, e.clientY, Math.min(WHEEL_ZOOM_MAX, Math.max(1 / WHEEL_ZOOM_MAX, factor)))
      } else {
        // Some browsers already send Shift+wheel as deltaX, others keep deltaY.
        const [dx, dy] = e.shiftKey && !e.deltaX ? [e.deltaY, 0] : [e.deltaX, e.deltaY]
        view.current = { ...v, x: v.x - dx * unit, y: v.y - dy * unit }
      }
      updateHover(e)
      requestRedraw()
    }
    canvas.addEventListener('wheel', handleWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', handleWheel)
  })

  function paintLine(target: Grid, [fromX, fromY]: [number, number], [x, y]: [number, number]) {
    const active = erasing.current ? 'eraser' : tool
    for (const [cx, cy] of cellsOnLine(fromX, fromY, x, y)) {
      if (active === 'cursor') return
      if (category === 'water') stampWater(target, cx, cy, brush, active === 'brush')
      else if (category === 'rock' || category === 'sand') {
        stampShore(target, cx, cy, brush, category === 'rock' ? 'rocks' : 'beach', active === 'brush')
      }
      else if (category === 'tallRock') stampTallRock(target, cx, cy, brush, active === 'brush')
      else if (category === 'rockSlope') stampRockSlope(target, cx, cy, brush, active === 'brush')
      else if (category === 'floor') stampFloor(target, cx, cy, brush, active === 'brush' ? floor : Floor.None)
      else applyTool(target, cx, cy, active, level, brush)
    }
  }

  function paintTo(cell: [number, number]) {
    preview.current = null
    paintLine(grid, lastStamp.current ?? cell, cell)
    lastStamp.current = cell
  }

  function startPointer(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.button === 1) {
      e.currentTarget.setPointerCapture(e.pointerId)
      pan.current = [view.current.x - e.clientX, view.current.y - e.clientY]
      setPanning(true)
      return
    }
    if (e.button === 2) {
      if (!rightErases()) return
      canvasRef.current?.setPointerCapture(e.pointerId)
      startStroke(e, true)
      return
    }
    if (e.button !== 0) return
    // A click beside the open field only closes it.
    if (editRef.current) {
      commitText()
      return
    }
    const slot = guideSlotAt(e)
    if (slot) {
      onGuidePick(guideTarget(slot))
      return
    }
    if (e.pointerType !== 'touch') canvasRef.current?.setPointerCapture(e.pointerId)
    const [px, py] = pointerCell(e)
    const at = pointerPosition(e)
    const textIndex = textAt(grid.texts, ...at)
    if (textIndex >= 0) {
      const hit = grid.texts[textIndex]
      if (dragGroupAt(-1, at, [px, py], hit)) return
      onStrokeStart()
      selection.current = [hit]
      textDrag.current = { index: textIndex, offset: [at[0] - hit.x, at[1] - hit.y], from: [hit.x, hit.y] }
      setBuildingCursor('grabbing')
      onSelectionChange(true)
      requestRedraw()
      return
    }
    const index = unlockedBuildingAt(px, py)
    if (dragGroupAt(index, at, [px, py])) return
    if (index >= 0) {
      const hit = grid.buildings[index]
      onStrokeStart()
      selection.current = [hit]
      drag.current = { index, from: [hit.x, hit.y], offset: [px - hit.x, py - hit.y] }
      setBuildingCursor('grabbing')
      onSelectionChange(true)
      requestRedraw()
      return
    }
    const treeIndex = shownTreeAt(px, py)
    const fenceIndex = shownFenceAt(px, py)
    if (treeIndex >= 0 || fenceIndex >= 0) {
      // A tree or a fence is dragged like a group of one: the group drop puts it back on a refused spot.
      const hit = treeIndex >= 0 ? grid.trees[treeIndex] : grid.fences[fenceIndex]
      onStrokeStart()
      selection.current = [hit]
      groupDrag.current = { start: [px, py], delta: [0, 0], lists: groupLists(), selection: [hit] }
      setBuildingCursor('grabbing')
      onSelectionChange(true)
      requestRedraw()
      return
    }
    if (dragInfraAt(at)) return
    const mouth = selectableMouthAt(at)
    if (mouth) {
      selection.current = [mouth]
      onSelectionChange(true)
      requestRedraw()
      return
    }
    if (tool === 'cursor') {
      selection.current = []
      marquee.current = { from: at, to: at }
      requestRedraw()
      return
    }
    // A click beside the selection only ends it: the tool used before comes back for the next click.
    if (selection.current.length) {
      selection.current = []
      onSelectionChange(false)
      requestRedraw()
      return
    }
    if (category === 'buildings') {
      onStrokeStart()
      const refusal = placeBuilding(grid, building, ...cellAt(e), free)
      endPlacement(e)
      if (refusal) onRefuse(buildingRefusalMessage(refusal, building))
      updateHover(e)
      requestRedraw()
      return
    }
    if (category === 'trees') {
      onStrokeStart()
      const refusal = placeTree(grid, tree, px, py, variety, free)
      endPlacement(e)
      if (refusal) onRefuse(treeRefusalMessage(refusal))
      updateHover(e)
      requestRedraw()
      return
    }
    if (category === 'fences') {
      onStrokeStart()
      const refusal = placeFence(grid, px, py, fence)
      endPlacement(e)
      if (refusal) onRefuse(fenceRefusalMessage(refusal))
      updateHover(e)
      requestRedraw()
      return
    }
    if (category === 'texts') {
      const [x, y] = textPosition(grid.width, grid.height, ...at)
      keepFocus.current = true
      openEditor({ index: -1, x, y, ...textStyle })
      return
    }
    if (category === 'coastTemplate') {
      if (!free) return
      onStrokeStart()
      const refusal = placeCoastTemplate(grid, coastTemplateNear(grid, coastTemplate, px, py))
      endPlacement(e)
      if (refusal) onRefuse(pieceRefusalMessage(refusal))
      requestRedraw()
      return
    }
    if (category === 'infrastructure') {
      const target = placementAt(at)
      if (target.valid) {
        onStrokeStart()
        if (target.kind === 'bridge') placeBridge(grid, target.value, free)
        else placeIncline(grid, target.value, free)
        endPlacement(e)
      } else {
        const refusal = newInfraRefusal(grid, target, free)
        if (refusal) onRefuse(infraRefusalMessage(refusal, target.kind))
      }
      requestRedraw()
      return
    }
    startStroke(e, false)
  }

  // The categories that place objects have no eraser.
  function rightErases(): boolean {
    return tool === 'brush' && category !== 'buildings' && category !== 'trees' && category !== 'texts' && category !== 'fences' && category !== 'infrastructure' && category !== 'coastTemplate'
  }

  function startStroke(e: React.PointerEvent<HTMLCanvasElement>, erase: boolean) {
    erasing.current = erase
    lastStamp.current = e.shiftKey ? lastPoint.current : null
    const cell = cellAt(e)
    onStrokeStart()
    paintTo(cell)
    requestRedraw()
  }

  // A second finger can still cancel a placement by touch, so it is recorded when the finger lifts.
  function endPlacement(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.pointerType === 'touch') placing.current = true
    else onStrokeEnd()
  }

  function movePointer(e: React.PointerEvent<HTMLCanvasElement>) {
    if (pan.current) {
      view.current = { ...view.current, x: e.clientX + pan.current[0], y: e.clientY + pan.current[1] }
      requestRedraw()
      return
    }
    const dragged = drag.current
    if (dragged) {
      const [px, py] = pointerCell(e)
      const x = px - dragged.offset[0]
      const y = py - dragged.offset[1]
      const at = grid.buildings[dragged.index]
      if (at.x === x && at.y === y) return
      moveBuilding(grid, dragged.index, x, y)
      selection.current = [grid.buildings[dragged.index]]
      requestRedraw()
      return
    }
    if (marquee.current) {
      marquee.current.to = pointerPosition(e)
      selection.current = selectInRect(grid, marquee.current.from, marquee.current.to).filter(shown)
      requestRedraw()
      return
    }
    const moved = textDrag.current
    if (moved) {
      const [px, py] = pointerPosition(e)
      const [x, y] = textPosition(grid.width, grid.height, px - moved.offset[0], py - moved.offset[1])
      const at = grid.texts[moved.index]
      if (at.x === x && at.y === y) return
      setText(moved.index, { ...at, x, y })
      requestRedraw()
      return
    }
    const group = groupDrag.current
    if (group) {
      const [px, py] = pointerCell(e)
      const delta = clampMove({ ...grid, ...group.lists }, group.selection, px - group.start[0], py - group.start[1])
      if (sameCell(delta, group.delta)) return
      group.delta = delta
      Object.assign(grid, group.lists)
      selection.current = moveSelection(grid, group.selection, ...delta)
      requestRedraw()
      return
    }
    const dragging = infraDrag.current
    if (dragging) {
      const [px, py] = (pointer.current = pointerPosition(e))
      const to = dragTarget(dragging.hit, [px - dragging.offset[0], py - dragging.offset[1]])
      if (!to || JSON.stringify(to.value) === JSON.stringify(placedAt(grid, dragging.hit)?.value)) return
      setInfra(grid, dragging.hit, to)
      selection.current = [to.value]
      dragging.valid = to.valid
      requestRedraw()
      return
    }
    const guideChanged = updateGuideHover(e)
    if (guideHover.current) {
      if (guideChanged) requestRedraw()
      return
    }
    if (category === 'buildings' || category === 'trees' || category === 'texts' || category === 'fences' || category === 'coastTemplate') {
      updateHover(e)
      requestRedraw()
      return
    }
    if (category === 'infrastructure') {
      const buildingChanged = updateHoveredBuilding(e)
      hover.current = pointerCell(e)
      pointer.current = pointerPosition(e)
      const hoverChanged = updateInfraHover()
      if (!buildingChanged && !hoverChanged && infraOverlay().key === infraShown.current) return
      requestRedraw()
      return
    }
    const shiftChanged = shiftDown.current !== e.shiftKey
    shiftDown.current = e.shiftKey
    const cell = cellAt(e)
    const buildingChanged = updateHoveredBuilding(e)
    pointer.current = pointerPosition(e)
    const infraChanged = updateInfraHover()
    if (!shiftChanged && !buildingChanged && !infraChanged && hover.current?.[0] === cell[0] && hover.current?.[1] === cell[1]) return
    hover.current = cell
    if (lastStamp.current) paintTo(cell)
    requestRedraw()
  }

  function endPointer(e: React.PointerEvent<HTMLCanvasElement>) {
    if (pan.current) {
      pan.current = null
      setPanning(false)
      return
    }
    const dragged = drag.current
    if (dragged) {
      const at = grid.buildings[dragged.index]
      const refusal = at && buildingRefusal(grid, at.type, at.x, at.y, dragged.index, free)
      if (refusal) {
        moveBuilding(grid, dragged.index, ...dragged.from)
        onRefuse(buildingRefusalMessage(refusal, at.type))
      }
      selection.current = [grid.buildings[dragged.index]]
      drag.current = null
      hovered.current = -1
      setBuildingCursor(null)
      onStrokeEnd()
      updateHover(e)
      requestRedraw()
      return
    }
    const infraDragged = infraDrag.current
    if (infraDragged) {
      const { hit, from, valid } = infraDragged
      const to = placedAt(grid, hit)
      const refusal = to && !valid ? movedInfraRefusal(grid, hit, to, free) : undefined
      setInfra(grid, hit, from)
      selection.current = [to && valid && moveInfra(grid, hit, to, free) ? to.value : from.value]
      if (refusal) onRefuse(infraRefusalMessage(refusal, hit.kind))
      infraDrag.current = null
      setBuildingCursor(null)
      onStrokeEnd()
      updateHover(e)
      requestRedraw()
      return
    }
    if (textDrag.current) {
      textDrag.current = null
      setBuildingCursor(null)
      onStrokeEnd()
      updateHover(e)
      requestRedraw()
      return
    }
    if (marquee.current) {
      selection.current = selectInRect(grid, marquee.current.from, marquee.current.to).filter(shown)
      marquee.current = null
      onSelectionChange(selection.current.length > 0)
      requestRedraw()
      return
    }
    const group = groupDrag.current
    if (group) {
      const refused = refusedInSelection(grid, selection.current, free)
      const [only] = refused
      const treeRefused = selection.current.length === 1 && only && isTree(only)
        ? treeRefusal(grid, only.type, only.x, only.y, grid.trees.indexOf(only), free)
        : undefined
      if (refused.length) {
        Object.assign(grid, group.lists)
        selection.current = group.selection
      }
      const fenceRefused = selection.current.length === 1 && only && isFence(only)
        ? fenceRefusal(grid, only.x, only.y, grid.fences.indexOf(only))
        : undefined
      if (treeRefused) onRefuse(treeRefusalMessage(treeRefused))
      if (fenceRefused) onRefuse(fenceRefusalMessage(fenceRefused))
      groupDrag.current = null
      setBuildingCursor(null)
      onStrokeEnd()
      updateHover(e)
      requestRedraw()
      return
    }
    if (placing.current) {
      placing.current = false
      onStrokeEnd()
      return
    }
    if (!lastStamp.current) return
    lastPoint.current = lastStamp.current
    lastStamp.current = null
    erasing.current = false
    onStrokeEnd()
  }

  function cancelPointer(e: React.PointerEvent<HTMLCanvasElement>) {
    if (drag.current) moveBuilding(grid, drag.current.index, ...drag.current.from)
    if (infraDrag.current) infraDrag.current.valid = false
    const moved = textDrag.current
    if (moved) setText(moved.index, { ...grid.texts[moved.index], x: moved.from[0], y: moved.from[1] })
    if (groupDrag.current) {
      Object.assign(grid, groupDrag.current.lists)
      selection.current = groupDrag.current.selection
    }
    endPointer(e)
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.pointerType !== 'touch') return startPointer(e)
    touches.current.set(e.pointerId, [e.clientX, e.clientY])
    if (touches.current.size === 1) {
      pendingTouch.current = e
      return
    }
    pendingTouch.current = null
    abandonTouchAction()
    pinch.current = pinchState()
    requestRedraw()
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.pointerType !== 'touch') {
      lastClient.current = { clientX: e.clientX, clientY: e.clientY }
      return movePointer(e)
    }
    if (!touches.current.has(e.pointerId)) return
    touches.current.set(e.pointerId, [e.clientX, e.clientY])
    if (pinch.current) return movePinch()
    const pending = pendingTouch.current
    if (pending) {
      if (Math.hypot(e.clientX - pending.clientX, e.clientY - pending.clientY) < TOUCH_SLOP) return
      pendingTouch.current = null
      startPointer(pending)
    }
    movePointer(e)
  }

  function handlePointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.pointerType !== 'touch') return endPointer(e)
    if (!touches.current.delete(e.pointerId)) return
    if (pinch.current) {
      pinch.current = touches.current.size ? pinchState() : null
      return
    }
    const pending = pendingTouch.current
    pendingTouch.current = null
    if (pending) startPointer(pending)
    endPointer(e)
  }

  function handlePointerCancel(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.pointerType !== 'touch') return cancelPointer(e)
    if (!touches.current.delete(e.pointerId)) return
    pendingTouch.current = null
    if (pinch.current) pinch.current = touches.current.size ? pinchState() : null
    else cancelPointer(e)
  }

  // A second finger on the map undoes what the first finger started.
  function abandonTouchAction() {
    const started = drag.current || infraDrag.current || groupDrag.current || textDrag.current || lastStamp.current || placing.current
    const selecting = started || marquee.current
    drag.current = null
    infraDrag.current = null
    groupDrag.current = null
    textDrag.current = null
    marquee.current = null
    lastStamp.current = null
    erasing.current = false
    placing.current = false
    setBuildingCursor(null)
    if (started) onStrokeCancel()
    if (!selecting) return
    selection.current = []
    onSelectionChange(false)
  }

  // With one finger left, the distance is 0 and the map only pans.
  function pinchState(): { centre: Point; distance: number } {
    const [a, b = a] = touches.current.values()
    return { centre: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], distance: Math.hypot(a[0] - b[0], a[1] - b[1]) }
  }

  function movePinch() {
    const from = pinch.current
    if (!from) return
    const to = pinchState()
    const v = view.current
    view.current = { ...v, x: v.x + to.centre[0] - from.centre[0], y: v.y + to.centre[1] - from.centre[1] }
    if (from.distance && to.distance) zoomAt(...to.centre, to.distance / from.distance)
    pinch.current = to
    requestRedraw()
  }

  function dragGroupAt(index: number, at: Point, cell: [number, number], text?: IslandText): boolean {
    const selected = liveSelection(grid, selection.current)
    const treeIndex = index < 0 && !text ? shownTreeAt(...cell) : -1
    const fenceIndex = index < 0 && !text ? shownFenceAt(...cell) : -1
    const hit = index < 0 && treeIndex < 0 && fenceIndex < 0 && !text ? infraAt(grid, ...at) : undefined
    const item = text ?? index >= 0 ? grid.buildings[index] : treeIndex >= 0 ? grid.trees[treeIndex] : fenceIndex >= 0 ? grid.fences[fenceIndex] : hit && placedAt(grid, hit)?.value
    if (selected.length < 2 || !item || !selected.includes(item)) return false
    onStrokeStart()
    selection.current = selected
    groupDrag.current = {
      start: cell,
      delta: [0, 0],
      lists: groupLists(),
      selection: selected,
    }
    setBuildingCursor('grabbing')
    requestRedraw()
    return true
  }

  function groupLists(): Pick<Grid, 'buildings' | 'bridges' | 'inclines' | 'trees' | 'texts' | 'fences'> {
    return { buildings: grid.buildings, bridges: grid.bridges, inclines: grid.inclines, trees: grid.trees, texts: grid.texts, fences: grid.fences }
  }

  function setText(index: number, text: IslandText) {
    grid.texts = grid.texts.map((t, i) => (i === index ? text : t))
    selection.current = [text]
  }

  function openEditor(open: NonNullable<typeof editing>) {
    editRef.current = open
    setEditing(open)
  }

  // Enter, a click beside the field and its blur all close it: only the first counts.
  function commitText(cancel = false) {
    const open = editRef.current
    if (!open) return
    editRef.current = null
    setEditing(null)
    const text = cancel ? undefined : cleanText(editInput.current?.value ?? '')
    const old = grid.texts[open.index]
    if (text === undefined || (!old && !text) || old?.text === text) return
    onStrokeStart()
    if (!old) grid.texts = [...grid.texts, { x: open.x, y: open.y, text, size: open.size }]
    else if (text) grid.texts = grid.texts.map((t, i) => (i === open.index ? { ...t, text } : t))
    else grid.texts = grid.texts.filter((_, i) => i !== open.index)
    selection.current = old && text ? [grid.texts[open.index]] : []
    onSelectionChange(selection.current.length > 0)
    onStrokeEnd()
    refreshHoveredBuilding()
    requestRedraw()
  }

  function handleDoubleClick(e: React.MouseEvent<HTMLCanvasElement>) {
    const index = textAt(grid.texts, ...pointerPosition(e))
    if (index < 0 || busy()) return
    const t = grid.texts[index]
    openEditor({ index, x: t.x, y: t.y, size: t.size })
  }

  function dragInfraAt(at: Point): boolean {
    const hit = infraAt(grid, ...at)
    const placed = hit && placedAt(grid, hit)
    if (!hit || !placed) return false
    const [cx, cy] = shapeCentre(placedShape(placed))
    selection.current = [placed.value]
    onStrokeStart()
    infraDrag.current = { hit, offset: [at[0] - cx, at[1] - cy], from: placed, valid: true }
    setBuildingCursor('grabbing')
    onSelectionChange(true)
    requestRedraw()
    return true
  }

  function handlePointerLeave() {
    lastClient.current = null
    if (drag.current || infraDrag.current || groupDrag.current || textDrag.current || marquee.current) return
    guideHover.current = undefined
    setGuideCursor(false)
    clearHover()
    requestRedraw()
  }

  function clearHover() {
    hover.current = null
    pointer.current = null
    hoveredCell.current = null
    hovered.current = -1
    hoveredTree.current = -1
    hoveredFence.current = -1
    hoveredPoint.current = null
    hoveredText.current = -1
    infraHover.current = undefined
    hoveredMouth.current = undefined
    setBuildingCursor(null)
  }

  const dpr = window.devicePixelRatio
  return (
    <>
      <canvas ref={seaRef} className="sea-canvas" width={size.width * dpr} height={size.height * dpr} style={size} />
      <canvas
        ref={canvasRef}
        className={
          panning
            ? 'island-canvas panning'
            : guideCursor
              ? 'island-canvas guide'
              : buildingCursor
              ? `island-canvas ${buildingCursor}`
              : tool === 'cursor'
                ? 'island-canvas pointer'
                : category === 'texts'
                  ? 'island-canvas text'
                  : 'island-canvas'
        }
        width={size.width * dpr}
        height={size.height * dpr}
        style={size}
        // Windows and Linux start autoscroll on a middle click.
        // The click that opens the text field keeps the focus on it.
        onMouseDown={(e) => {
          if (e.button === 1 || keepFocus.current) e.preventDefault()
          keepFocus.current = false
        }}
        onDoubleClick={handleDoubleClick}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={handlePointerLeave}
      />
      {editing && (
        <input
          ref={editInput}
          className="text-editor"
          aria-label={t('textPicker.edit')}
          defaultValue={grid.texts[editing.index]?.text}
          maxLength={TEXT_MAX_LENGTH}
          autoFocus
          style={{
            left: view.current.x + editing.x * view.current.cellSize,
            top: view.current.y + editing.y * view.current.cellSize,
            fontSize: Math.max(MIN_EDITOR_FONT, TEXT_SIZES[editing.size] * view.current.cellSize),
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitText()
            else if (e.key === 'Escape') commitText(true)
          }}
          onBlur={() => commitText()}
        />
      )}
    </>
  )
}
