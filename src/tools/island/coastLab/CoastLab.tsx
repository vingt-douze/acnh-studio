import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Link } from 'react-router'
import { drawGrid, drawGridLines } from '@/tools/island/render/drawGrid'
import { overlayOrigin } from '@/tools/island/render/drawOverlay'
import { LEVEL_COLORS, OCEAN_COLOR, SHORE_COLORS } from '@/tools/island/render/levelColors'
import { COAST_PIECE_DEFS, type CoastPieceDef } from '@/tools/island/terrain/coastCatalog'
import { innerCorner } from '@/tools/island/terrain/coastPieces'
import { inMouthRiver, isMouthSide } from '@/tools/island/terrain/mouths'
import { ACRE_SIZE, Cover, createGrid, type Grid, layRockParts, Water, within } from '@/tools/island/terrain/grid'
import type { CaptureMessage } from './captureWorker'
import { islandAcres } from './islandAcres'
import { OPPOSITE_CORNER } from '@/tools/island/terrain/rules'
import { acreName } from '@/tools/island/terrain/zone'
import { loadOverlay } from '@/tools/island/storage/overlayApi'
import { getItem } from '@/tools/island/storage/store'
import { importScreenshot } from '@/tools/island/import/importScreenshot'
import './CoastLab.css'

const SIZE = ACRE_SIZE
// A whole number of pixels on the board (64 px per cell) and on the thumbnails (5.5 px per cell).
const PAD = 2
const BOARD = 512
const THUMB = 44
const TOOLS = [
  { id: 'island', name: 'Grass', color: LEVEL_COLORS[0] },
  { id: 'beach', name: 'Sand', color: SHORE_COLORS.beach },
  { id: 'rocks', name: 'Low rock', color: SHORE_COLORS.rocks },
  { id: 'tall', name: 'High rock', color: SHORE_COLORS.tallRocks },
  { id: 'slope', name: 'Slope', color: SHORE_COLORS.rockSlope },
  { id: 'sea', name: 'Sea', color: OCEAN_COLOR },
] as const
const SHAPES = [
  { cover: Cover.Full, label: 'Full cell', path: 'M2 2H22V22H2Z' },
  { cover: Cover.NW, label: 'Northwest corner', path: 'M2 2H22L2 22Z' },
  { cover: Cover.NE, label: 'Northeast corner', path: 'M2 2H22V22Z' },
  { cover: Cover.SE, label: 'Southeast corner', path: 'M22 2V22H2Z' },
  { cover: Cover.SW, label: 'Southwest corner', path: 'M2 2V22H22Z' },
] as const
// Sides in the order of the map, then the kind of piece after the side in the category name.
const SIDES = [['NW', 'Northwest'], ['N', 'North'], ['NE', 'Northeast'], ['W', 'West'], ['E', 'East'], ['SW', 'Southwest'], ['S', 'South'], ['SE', 'Southeast']] as const
const KINDS: Record<string, string> = {
  Rocks: 'Rock', Beach: 'Beach', Peninsula: 'Peninsula', SecretBeach: 'Secret beach', River: 'River mouth',
  NorthEnd: 'North end', SouthEnd: 'South end', Pier: 'Pier', Airport_L: 'Left airport', Airport_R: 'Right airport',
}
const GROUPS = SIDES.map(([side, name]) => {
  const categories = [...new Set(COAST_PIECE_DEFS.map((p) => p.category))].filter((c) => c.split('_')[0] === side)
  return { name, categories: categories.map((c) => ({ id: c, label: KINDS[c.slice(side.length + 1)], names: COAST_PIECE_DEFS.filter((p) => p.category === c).map((p) => p.name) })) }
})

type Tool = typeof TOOLS[number]['id']
type BrushShape = typeof SHAPES[number]['cover']
type Point = [number, number]
type Status = 'saving' | 'saved' | 'error'
const STATUS: Record<Status, string> = { saving: 'Saving…', saved: 'Saved', error: 'Unable to save' }
type Pieces = Record<string, CoastPieceDef>
// Grass, sand, rock (all), tall rock and slope in the rock.
type Layers = [number, number, number, number, number]

function combine(a: number, b: number): number {
  if (a === Cover.None) return b
  if (b === Cover.None || a === b) return a
  return Cover.Full
}

// The shape takes its part of the cell from every layer, then the tool covers it. Every rock keeps the sand under it
// only where the cell had sand. Tall rock and slope lie inside the rock.
function paint([island, beach, rocks, tall, slope]: Layers, tool: Tool, shape: BrushShape): Layers {
  const remaining = shape === Cover.Full ? Cover.None : OPPOSITE_CORNER[shape]
  const keep = (previous: number) => (previous === remaining || previous === Cover.Full ? remaining : Cover.None)
  const next: Layers = [keep(island), keep(beach), keep(rocks), keep(tall), keep(slope)]
  if (tool === 'island') next[0] = combine(next[0], shape)
  if (tool === 'beach') next[1] = combine(next[1], shape)
  if (tool === 'rocks' || tool === 'tall' || tool === 'slope') {
    next[2] = combine(next[2], shape)
    if (beach !== Cover.None) next[1] = combine(next[1], shape)
  }
  if (tool === 'tall') next[3] = combine(next[3], shape)
  if (tool === 'slope') next[4] = combine(next[4], shape)
  next[3] = within(next[3] as Cover, next[2] as Cover)
  next[4] = within(next[4] as Cover, next[2] as Cover)
  return next
}

function cellValue(piece: CoastPieceDef, [x, y]: Point): string {
  return piece.covers[y].slice(x * 3, x * 3 + 3) + piece.tall[y][x] + piece.slopes[y][x]
}

// The same piece when the cell does not change: the canvases draw again only when a piece changes.
function withCell(piece: CoastPieceDef, [x, y]: Point, [island, beach, rocks, tall, slope]: Layers): CoastPieceDef {
  const covers = `${island}${beach}${rocks}`
  if (cellValue(piece, [x, y]) === covers + tall + slope) return piece
  const set = (row: string, at: number, value: string) => row.slice(0, at) + value + row.slice(at + value.length)
  const rows = (list: string[], at: number, value: string) => list.map((row, k) => (k === y ? set(row, at, value) : row))
  return { ...piece, covers: rows(piece.covers, x * 3, covers), tall: rows(piece.tall, x, String(tall)), slopes: rows(piece.slopes, x, String(slope)) }
}

// `PAD` cells around repeat its edge, so the sand joins at the ends as next to other coast pieces. Only the piece is drawn.
function pieceGrid(piece: CoastPieceDef): Grid {
  const size = SIZE + 2 * PAD
  const grid = createGrid(size, size)
  const side = piece.category.split('_')[0]
  const river = piece.category.endsWith('_River') && isMouthSide(side) ? side : undefined
  const clamp = (n: number) => Math.min(SIZE - 1, Math.max(0, n - PAD))
  for (let i = 0; i < size * size; i++) {
    const [x, y] = [clamp(i % size), clamp(Math.floor(i / size))]
    ;[grid.island[i], grid.beach[i], grid.rocks[i]] = [...piece.covers[y].slice(x * 3, x * 3 + 3)].map(Number)
    layRockParts(grid, i, piece, y, x)
    if (river && inMouthRiver(river, x, y)) [grid.island[i], grid.water[i]] = [Cover.Full, Water.Full]
  }
  const ocean = (i: number) => !grid.island[i] && !grid.beach[i] && !grid.rocks[i]
  const sand = (i: number) => grid.beach[i] === Cover.Full && !grid.rocks[i] && !grid.island[i]
  const grass = (i: number) => grid.island[i] === Cover.Full
  const cells = [...grid.island.keys()]
  const sandCorners = cells.map((i) => innerCorner(size, size, i, ocean, sand, ocean))
  const grassCorners = cells.map((i) => innerCorner(size, size, i, sand, grass, sand))
  sandCorners.forEach((c, i) => { if (c) grid.beach[i] = c })
  grassCorners.forEach((c, i) => { if (c) [grid.island[i], grid.beach[i]] = [c, OPPOSITE_CORNER[c as Exclude<Cover, 0 | 5>]] })
  return grid
}

// No `number`: the current island.
type Capture = { image: ImageBitmap; number?: string; acre: Point }

function render(canvas: HTMLCanvasElement | null, piece: CoastPieceDef, lines: boolean, margins: boolean, capture?: ImageBitmap) {
  const ctx = canvas?.getContext('2d')
  if (!ctx || !canvas) return
  const grid = pieceGrid(piece)
  const s = canvas.width / SIZE
  ctx.setTransform(1, 0, 0, 1, -PAD * s, -PAD * s)
  drawGrid(ctx, grid, s, { cells: false, acres: false }, 'plan', undefined, margins)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (capture) ctx.drawImage(capture, 0, 0, canvas.width, canvas.height)
  if (lines) drawGridLines(ctx, createGrid(SIZE, SIZE), s, { cells: true, acres: false })
}

function Thumb({ piece, selected, onSelect }: { piece: CoastPieceDef; selected: boolean; onSelect: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => render(canvas.current, piece, false, true), [piece])
  return (
    <button type="button" className="coast-lab-thumb" aria-pressed={selected} title={piece.name} onClick={onSelect}>
      <canvas ref={canvas} width={THUMB * 2} height={THUMB * 2} aria-hidden="true" />
      <span>{piece.name.slice(-2)}</span>
    </button>
  )
}

function pointOf(event: PointerEvent<HTMLCanvasElement>): Point {
  const box = event.currentTarget.getBoundingClientRect()
  const cell = (offset: number, length: number) => Math.max(0, Math.min(SIZE - 1, Math.floor(offset * SIZE / length)))
  return [cell(event.clientX - box.left, box.width), cell(event.clientY - box.top, box.height)]
}

function initialName(): string {
  const name = decodeURIComponent(window.location.hash.slice(1))
  return COAST_PIECE_DEFS.some((p) => p.name === name) ? name : 'W_Peninsula_00'
}

export default function CoastLab() {
  const [name, setName] = useState(initialName)
  const [pieces, setPieces] = useState<Pieces>(() => Object.fromEntries(COAST_PIECE_DEFS.map((p) => [p.name, p])))
  const [status, setStatus] = useState<Status>('saved')
  const [tool, setTool] = useState<Tool>('island')
  const [shape, setShape] = useState<BrushShape>(Cover.Full)
  const [margins, setMargins] = useState(true)
  const [captures, setCaptures] = useState(new Map<string, Capture>())
  const [searching, setSearching] = useState(true)
  const [showCapture, setShowCapture] = useState(false)
  const [hover, setHover] = useState<Point>()
  const [live, setLive] = useState<CoastPieceDef>()
  const [history, setHistory] = useState<{ undo: CoastPieceDef[]; redo: CoastPieceDef[] }>({ undo: [], redo: [] })
  const pending = useRef(0)
  const queue = useRef(Promise.resolve())
  const stroke = useRef<{ start: CoastPieceDef; current: CoastPieceDef; last: Point; pointer: number } | undefined>(undefined)
  const board = useRef<HTMLCanvasElement>(null)
  const shown = live ?? pieces[name]
  const capture = captures.get(name)

  useEffect(() => {
    // The current island wins over the captures.
    const add = (name: string, found: Capture) => setCaptures((old) => (old.get(name) && found.number ? old : new Map(old).set(name, found)))
    getItem<string>('currentIsland').then((id) => id === undefined ? undefined : loadOverlay(id)).then(async (png) => {
      if (!png) return
      const overlay = await createImageBitmap(png)
      const origin = overlayOrigin(overlay)
      const canvas = new OffscreenCanvas(overlay.width, overlay.height)
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(overlay, 0, 0)
      const result = importScreenshot(ctx.getImageData(0, 0, overlay.width, overlay.height), {
        x: origin.x * origin.pixels, y: origin.y * origin.pixels, pitch: origin.pixels,
      })
      if (!('grid' in result)) return
      for (const [name, acre] of islandAcres(result.grid, result.coast)) {
        const [x, y] = [(acre[0] + origin.x) * origin.pixels, (acre[1] + origin.y) * origin.pixels]
        add(name, { image: await createImageBitmap(overlay, x, y, SIZE * origin.pixels, SIZE * origin.pixels), acre })
      }
    }, () => {})
    const worker = new Worker(new URL('./captureWorker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<CaptureMessage | null>) => {
      if (data) add(data.name, data)
      else setSearching(false)
    }
    return () => worker.terminate()
  }, [])

  useEffect(() => {
    render(board.current, shown, true, margins, showCapture ? capture?.image : undefined)
  }, [shown, margins, showCapture, capture])

  // One piece per request, in order: a body under the 64 kB of a keepalive request.
  function save({ name, covers, tall, slopes }: CoastPieceDef) {
    pending.current++
    setStatus('saving')
    queue.current = queue.current.then(async () => {
      try {
        const response = await fetch(`/api/coast-pieces/${name}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ covers, tall, slopes }), keepalive: true })
        if (!response.ok) throw new Error()
        if (--pending.current === 0) setStatus('saved')
      } catch {
        pending.current--
        setStatus('error')
      }
    })
  }

  function update(piece: CoastPieceDef) {
    setPieces((all) => ({ ...all, [piece.name]: piece }))
    save(piece)
  }

  function commit(before: CoastPieceDef, after: CoastPieceDef) {
    if (before === after) return
    setHistory(({ undo }) => ({ undo: [...undo, before], redo: [] }))
    update(after)
  }

  function step(back: boolean) {
    if (stroke.current) return
    const next = (back ? history.undo : history.redo).at(-1)
    if (!next) return
    const current = pieces[next.name]
    setHistory(({ undo, redo }) => back ? { undo: undo.slice(0, -1), redo: [...redo, current] } : { undo: [...undo, current], redo: redo.slice(0, -1) })
    update(next)
    select(next.name)
  }

  function select(next: string) {
    if (stroke.current) return
    window.history.replaceState(window.history.state, '', '#' + next)
    setName(next)
  }

  function paintCell(piece: CoastPieceDef, point: Point): CoastPieceDef {
    return withCell(piece, point, paint([...cellValue(piece, point).slice(0, 5)].map(Number) as Layers, tool, shape))
  }

  function drawTo(event: PointerEvent<HTMLCanvasElement>) {
    const drawing = stroke.current
    if (!drawing) return
    const point = pointOf(event)
    let next = drawing.current
    const [ax, ay] = drawing.last
    const [dx, dy] = [point[0] - ax, point[1] - ay]
    const steps = Math.max(1, Math.abs(dx), Math.abs(dy))
    for (let n = 0; n <= steps; n++) {
      const [px, py] = [Math.round(ax + dx * n / steps), Math.round(ay + dy * n / steps)]
      next = paintCell(next, [px, py])
    }
    drawing.current = next
    drawing.last = point
    setLive(next)
  }

  function startStroke(event: PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0 || stroke.current) return
    event.preventDefault()
    const point = pointOf(event)
    stroke.current = { start: pieces[name], current: pieces[name], last: point, pointer: event.pointerId }
    event.currentTarget.setPointerCapture(event.pointerId)
    drawTo(event)
  }

  function endStroke(event: PointerEvent<HTMLCanvasElement>) {
    const drawing = stroke.current
    if (!drawing || drawing.pointer !== event.pointerId) return
    stroke.current = undefined
    setLive(undefined)
    commit(drawing.start, drawing.current)
  }

  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => { if (pending.current) event.preventDefault() }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [])

  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'z' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        step(!event.shiftKey)
        return
      }
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return
      const k = event.key.toLowerCase()
      const t = Number(k) - 1
      if (TOOLS[t]) setTool(TOOLS[t].id)
      else if (k === 'm') setMargins((v) => !v)
      else if (k === 'o') setShowCapture((v) => !v)
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  })

  useEffect(() => { document.title = 'Coast workshop' }, [])
  const statusText = STATUS[status]
  const hovered = hover && cellValue(shown, hover)

  return (
    <div className="coast-lab">
      <aside className="coast-lab-pieces" aria-label="Coast pieces">
        <header>
          <Link to="/island">← Island Studio</Link>
          <h1>Coast workshop</h1>
        </header>
        {GROUPS.map((group) => (
          <section key={group.name}>
            <h2>{group.name}</h2>
            {group.categories.map((category) => (
              <div key={category.id} className="coast-lab-category">
                <h3 title={category.id}>{category.label ?? category.id}</h3>
                <div className="coast-lab-thumbs">
                  {category.names.map((piece) => (
                    <Thumb key={piece} piece={piece === name && live ? live : pieces[piece]} selected={piece === name} onSelect={() => select(piece)} />
                  ))}
                </div>
              </div>
            ))}
          </section>
        ))}
      </aside>
      <main className="coast-lab-main">
        <div className="coast-lab-bar">
          <div className="coast-lab-title">
            <strong>{name}</strong>
            <span>{shown.category}</span>
          </div>
          <span role="status" data-status={status}>{statusText}</span>
        </div>
        <div className="coast-lab-bar">
          <div className="coast-lab-group" role="group" aria-label="Tool">
            {TOOLS.map(({ id, name: label, color }, k) => (
              <button type="button" key={id} aria-pressed={tool === id} title={`${label} (${k + 1})`} onClick={() => setTool(id)}>
                <span className="coast-lab-swatch" style={{ background: color }} />{label}
              </button>
            ))}
          </div>
          <div className="coast-lab-group" role="group" aria-label="Shape">
            {SHAPES.map(({ cover, label, path }) => (
              <button type="button" key={cover} className="coast-lab-icon" aria-label={label} title={label} aria-pressed={shape === cover} onClick={() => setShape(cover)}>
                <svg aria-hidden="true" viewBox="0 0 24 24"><path d={path} fill="currentColor" /></svg>
              </button>
            ))}
          </div>
        </div>
        <canvas aria-label="Editable piece, 16 by 16 cells" className="coast-lab-board" ref={board} width={BOARD * 2} height={BOARD * 2}
          onPointerDown={startStroke}
          onPointerMove={(event) => { setHover(pointOf(event)); if (stroke.current?.pointer === event.pointerId) drawTo(event) }}
          onPointerLeave={() => setHover(undefined)}
          onPointerUp={endStroke} onPointerCancel={endStroke} onLostPointerCapture={endStroke} />
        <div className="coast-lab-bar">
          <div className="coast-lab-group">
            <button type="button" disabled={!history.undo.length} title="Undo (⌘Z)" onClick={() => step(true)}>Undo</button>
            <button type="button" disabled={!history.redo.length} title="Redo (⇧⌘Z)" onClick={() => step(false)}>Redo</button>
          </div>
          <div className="coast-lab-group">
            <button type="button" aria-pressed={showCapture && !!capture} disabled={!capture}
              title={capture ? (capture.number ? `Test capture ${capture.number}, acre ${acreName(...capture.acre)} (O)` : `Game screenshot, acre ${acreName(...capture.acre)} of your island (O)`) : searching ? 'Searching for this piece in screenshots…' : 'No screenshot uses this piece'}
              onClick={() => setShowCapture(!showCapture)}>Screenshot <kbd>O</kbd></button>
            <button type="button" aria-pressed={margins} title="Edge margins, as in the app (M)" onClick={() => setMargins(!margins)}>Margins <kbd>M</kbd></button>
          </div>
        </div>
        <p className="coast-lab-hover">
          {hovered ? `x ${hover![0]}, y ${hover![1]} · grass ${hovered[0]}, sand ${hovered[1]}, rock ${hovered[2]}, high rock ${hovered[3]}, slope ${hovered[4]}` : 'Hover over a cell to see its values.'}
        </p>
        {status === 'error' && <button type="button" onClick={() => save(pieces[name])}>Retry saving</button>}
      </main>
    </div>
  )
}
