import { type Building, isBuildingType } from '@/tools/island/terrain/buildings'
import { fixInvalidShore, fixShoreEdges } from '@/tools/island/terrain/coast'
import { COAST_SLOTS, type CoastSlot } from '@/tools/island/terrain/coastCatalog'
import { guidePiece, seaGrid } from '@/tools/island/terrain/coastGuide'
import { type CoastPiece, isValidPiece } from '@/tools/island/terrain/coastPieces'
import { type Fence, isFenceAxis, isFenceMaterial } from '@/tools/island/terrain/fences'
import { Cover, type Grid, GRID_HEIGHT, GRID_WIDTH, within } from '@/tools/island/terrain/grid'
import { fixInvalidFloors } from '@/tools/island/terrain/floor'
import { type Mouth, fixMouths, isMouthSide, isValidMouthAcre, mouthVariantSide } from '@/tools/island/terrain/mouths'
import { isMouthVariant } from '@/tools/island/terrain/mouthTemplates'
import { fixInvalidCells } from '@/tools/island/terrain/rules'
import { fixInvalidWater } from '@/tools/island/terrain/water'
import {
  BRIDGE_AXES,
  BRIDGE_LENGTHS,
  BRIDGE_TYPES,
  type Bridge,
  INCLINE_SIDES,
  INCLINE_TYPES,
  type Incline,
} from '@/tools/island/terrain/infrastructure'
import { type IslandText, cleanText, isTextSize, textPosition } from '@/tools/island/terrain/texts'
import { type Tree, isCrop, isFlowerColor, isFruit, isTreeType } from '@/tools/island/terrain/trees'
import { getItem, listKeys, setItem, updateIslandFile } from './store'
import { announceIslandChange } from './islandChanges'

export type IslandFile = {
  version: 1
  revision?: number
  levels: number[]
  shapes: number[]
  water: number[]
  floors: number[]
  floorShapes: number[]
  island: number[]
  beach: number[]
  rocks: number[]
  tallRocks: number[]
  rockSlopes: number[]
  buildings: Building[]
  bridges: unknown[]
  inclines: unknown[]
  trees: unknown[]
  // Missing in the saves made before the fences.
  fences?: unknown[]
  // Missing in the saves made before the texts.
  texts?: unknown[]
  mouths: unknown[]
  coastPieces: unknown[]
  coastGuide?: unknown
  guideDrawn?: unknown
  name?: string
  createdAt?: number
  welcome?: boolean
}

// `welcome`: the start window waits for a choice, even after a reload.
export type IslandInfo = { name: string; createdAt: number; welcome?: boolean }
export type SavedIsland = IslandInfo & { id: string; grid: Grid; revision: number }

// An export has no revision. A stored island always has one.
type StoredIslandFile = IslandFile & { revision: number }

export async function loadIsland(id: string): Promise<SavedIsland | undefined> {
  const file = await getItem<StoredIslandFile>(`island:${id}`)
  return file && { id, ...islandInfo(file), grid: parseIsland(file), revision: file.revision }
}

export async function islandRevision(id: string): Promise<number | null> {
  const file = await getItem<StoredIslandFile>(`island:${id}`)
  return file ? file.revision : null
}

// Oldest first. The keys are the list: no index to keep in step with the islands.
export async function listIslands(): Promise<SavedIsland[]> {
  const ids = (await listKeys()).filter((key) => key.startsWith('island:')).map((key) => key.slice('island:'.length))
  const islands = await Promise.all(ids.map(loadIsland))
  return islands.filter((island) => island !== undefined).sort((a, b) => a.createdAt - b.createdAt)
}

// The island of this tab before a reload, else the island of the last visit, else the oldest one. Undefined when there is none.
export async function loadStartIsland(tabIsland?: string): Promise<SavedIsland | undefined> {
  if (!import.meta.env.DEV) void keepStorage()
  for (const id of [tabIsland, await getItem<string>('currentIsland')]) {
    const island = typeof id === 'string' ? await loadIsland(id) : undefined
    if (island) return island
  }
  return (await listIslands())[0]
}

// Saved at once, so that it shows in the list. A new island is all sea, under the start window.
export async function createIsland(name: string, grid?: Grid, overlay?: Blob): Promise<SavedIsland> {
  const info: IslandInfo = { name, createdAt: Date.now(), ...(grid ? {} : { welcome: true }) }
  const island = { id: crypto.randomUUID(), ...info, grid: grid ?? seaGrid(), revision: 1 }
  await writeIsland(island.id, null, islandFile(island.grid, info), overlay)
  return island
}

// With its screenshot. The copy comes last in the list.
export async function duplicateIsland(id: string, grid: Grid, name: string): Promise<void> {
  const png = await getItem<Blob>(`overlay:${id}`)
  await createIsland(name, grid, png)
}

// The current editor saves its name with the grid. Other editors reload this rename through its new revision.
export async function renameIsland(id: string, name: string): Promise<void> {
  const file = await getItem<StoredIslandFile>(`island:${id}`)
  if (file) await writeIsland(id, file.revision, { ...file, name })
}

export function saveCurrentIsland(id: string): Promise<void> {
  return setItem('currentIsland', id)
}

export async function deleteIsland(id: string, expected?: number): Promise<void> {
  const revision = expected ?? await islandRevision(id)
  if (revision !== null) await writeIsland(id, revision, null)
}

export function islandInfo(file: IslandFile): IslandInfo {
  return {
    name: typeof file.name === 'string' ? file.name : '',
    createdAt: typeof file.createdAt === 'number' ? file.createdAt : 0,
    ...(file.welcome === true ? { welcome: true } : {}),
  }
}

// Without it, the browser may clear the save when the disk is low, and Safari after 7 days without a visit.
async function keepStorage(): Promise<void> {
  if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist()
}

export function parseIsland(file: IslandFile): Grid {
  if (file.version !== 1) throw new Error(`Unexpected island version ${file.version}`)
  const size = GRID_WIDTH * GRID_HEIGHT
  for (const layer of ['levels', 'shapes', 'water', 'floors', 'floorShapes', 'island', 'beach', 'rocks', 'tallRocks', 'rockSlopes'] as const) {
    if (!Array.isArray(file[layer]) || file[layer].length !== size) throw new Error(`Invalid island layer ${layer}`)
  }
  for (const objects of ['buildings', 'bridges', 'inclines', 'trees', 'mouths', 'coastPieces'] as const) {
    if (!Array.isArray(file[objects])) throw new Error(`Invalid island objects ${objects}`)
  }
  const rocks = loadCovers(file.rocks, Cover.None)
  const grid: Grid = {
    width: GRID_WIDTH,
    height: GRID_HEIGHT,
    levels: Uint8Array.from(file.levels),
    shapes: Uint8Array.from(file.shapes),
    water: Uint8Array.from(file.water),
    floors: Uint8Array.from(file.floors),
    floorShapes: Uint8Array.from(file.floorShapes),
    island: loadCovers(file.island, Cover.Full),
    beach: loadCovers(file.beach, Cover.None),
    rocks,
    tallRocks: loadRockPart(file.tallRocks, rocks),
    rockSlopes: loadRockPart(file.rockSlopes, rocks),
    buildings: file.buildings.filter(isBuilding),
    bridges: file.bridges.filter(isBridge),
    inclines: file.inclines.filter(isIncline),
    trees: file.trees.filter(isTree),
    fences: Array.isArray(file.fences) ? loadFences(file.fences) : [],
    texts: Array.isArray(file.texts) ? loadTexts(file.texts) : [],
    mouths: [],
    coastPieces: [],
  }
  grid.mouths = loadMouths(grid, file.mouths)
  grid.coastPieces = loadPieces(grid, file.coastPieces)
  grid.coastGuide = loadGuide(file.coastGuide)
  if (grid.coastGuide && Array.isArray(file.guideDrawn)) grid.guideDrawn = file.guideDrawn.filter((slot) => grid.coastGuide![slot as CoastSlot])
  fixGrid(grid)
  return grid
}

// Validate cliffs, then shore, then the channels of the mouths, then water, then floors:
// each fix can break the next layer. A cell that loses its water or its floor may then round its shore edge.
export function fixGrid(grid: Grid): void {
  fixInvalidCells(grid)
  fixInvalidShore(grid)
  fixMouths(grid)
  fixInvalidWater(grid)
  fixInvalidFloors(grid)
  fixShoreEdges(grid)
}

function isBuilding(value: unknown): value is Building {
  const b = value as Building
  return isBuildingType(b?.type) && Number.isInteger(b.x) && Number.isInteger(b.y)
}

function isBridge(value: unknown): value is Bridge {
  const b = value as Bridge
  return (
    typeof b?.type === 'string' &&
    Object.hasOwn(BRIDGE_TYPES, b.type) &&
    BRIDGE_AXES.includes(b.axis) &&
    BRIDGE_LENGTHS.includes(b.length) &&
    Number.isInteger(b.u) &&
    Number.isInteger(b.v)
  )
}

function isIncline(value: unknown): value is Incline {
  const i = value as Incline
  return typeof i?.type === 'string' && Object.hasOwn(INCLINE_TYPES, i.type) && INCLINE_SIDES.includes(i.side) && Number.isInteger(i.x) && Number.isInteger(i.y)
}

function isTree(value: unknown): value is Tree {
  const t = value as Tree
  return (
    isTreeType(t?.type) &&
    Number.isInteger(t.x) &&
    Number.isInteger(t.y) &&
    (t.fruit === undefined || isFruit(t.fruit)) &&
    (t.color === undefined || isFlowerColor(t.color)) &&
    (t.crop === undefined || isCrop(t.crop))
  )
}

// One fence per cell.
function loadFences(values: unknown[]): Fence[] {
  const fences: Fence[] = []
  for (const value of values) {
    const f = value as Fence
    if (!isFenceMaterial(f?.material) || !isFenceAxis(f.axis) || !Number.isInteger(f.x) || !Number.isInteger(f.y)) continue
    if (f.x < 0 || f.y < 0 || f.x >= GRID_WIDTH || f.y >= GRID_HEIGHT || fences.some((o) => o.x === f.x && o.y === f.y)) continue
    fences.push({ x: f.x, y: f.y, axis: f.axis, material: f.material })
  }
  return fences
}

function loadTexts(values: unknown[]): IslandText[] {
  const texts: IslandText[] = []
  for (const value of values) {
    const t = value as IslandText
    const text = typeof t?.text === 'string' ? cleanText(t.text) : ''
    if (!text || !Number.isFinite(t.x) || !Number.isFinite(t.y) || !isTextSize(t.size)) continue
    const [x, y] = textPosition(GRID_WIDTH, GRID_HEIGHT, t.x, t.y)
    texts.push({ x, y, text, size: t.size })
  }
  return texts
}

function loadMouths(grid: Grid, values: unknown[]): Mouth[] {
  const mouths: Mouth[] = []
  for (const value of values) {
    const m = value as Mouth
    if (!isMouthSide(m?.side) || !isValidMouthAcre(grid, m.side, m.acre)) continue
    if (!mouths.some((n) => n.side === m.side && n.acre === m.acre)) {
      const mouth: Mouth = { side: m.side, acre: m.acre }
      if (isMouthVariant(m.variant) && mouthVariantSide(m.variant) === m.side) mouth.variant = m.variant
      mouths.push(mouth)
    }
  }
  return mouths
}

// One piece per acre. A peninsula on the acre of a mouth gives way to the mouth.
function loadPieces(grid: Grid, values: unknown[]): CoastPiece[] {
  const pieces: CoastPiece[] = []
  for (const value of values) {
    const p = value as CoastPiece
    if (!p || !isValidPiece(grid, p) || pieces.some((q) => q.side === p.side && q.acre === p.acre)) continue
    if (grid.mouths.some((m) => m.side === p.side && m.acre === p.acre)) continue
    pieces.push({ kind: p.kind, side: p.side, acre: p.acre, variant: p.variant })
  }
  return pieces
}

function loadGuide(value: unknown): Grid['coastGuide'] {
  if (typeof value !== 'object' || value === null) return undefined
  return Object.fromEntries(Object.entries(value).filter(([slot, name]) => slot in COAST_SLOTS && typeof name === 'string' && guidePiece(name))) as Partial<Record<CoastSlot, string>>
}

function isCover(value: unknown): value is Cover {
  return Number.isInteger(value) && (value as number) >= Cover.None && (value as number) <= Cover.Full
}

function loadCovers(values: number[], fallback: Cover): Uint8Array {
  return Uint8Array.from(values, (value) => isCover(value) ? value : fallback)
}

function loadRockPart(values: number[], rocks: Uint8Array): Uint8Array {
  return rocks.map((rock, i) => isCover(values[i]) ? within(values[i], rock as Cover) : Cover.None)
}

export function saveIsland(id: string, grid: Grid, info: IslandInfo, expected: number, overlay?: Blob | null): Promise<number> {
  return writeIsland(id, expected, islandFile(grid, info), overlay)
}

async function writeIsland(id: string, expected: number | null, file: IslandFile | null, overlay?: Blob | null): Promise<number> {
  const revision = await updateIslandFile(id, expected, file, overlay)
  announceIslandChange(id)
  return revision
}

export function islandFile(grid: Grid, info?: IslandInfo): IslandFile {
  return {
    ...info,
    version: 1,
    levels: [...grid.levels],
    shapes: [...grid.shapes],
    water: [...grid.water],
    floors: [...grid.floors],
    floorShapes: [...grid.floorShapes],
    island: [...grid.island],
    beach: [...grid.beach],
    rocks: [...grid.rocks],
    tallRocks: [...grid.tallRocks],
    rockSlopes: [...grid.rockSlopes],
    buildings: grid.buildings,
    bridges: grid.bridges,
    inclines: grid.inclines,
    trees: grid.trees,
    fences: grid.fences,
    texts: grid.texts,
    mouths: grid.mouths,
    coastPieces: grid.coastPieces,
    coastGuide: grid.coastGuide,
    guideDrawn: grid.guideDrawn,
  }
}
