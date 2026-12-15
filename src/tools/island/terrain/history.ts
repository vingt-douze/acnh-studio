import type { Building } from './buildings'
import type { CoastPiece } from './coastPieces'
import type { Fence } from './fences'
import type { Grid } from './grid'
import type { Bridge, Incline } from './infrastructure'
import type { Mouth } from './mouths'
import type { IslandText } from './texts'
import type { Tree } from './trees'

const MAX_UNDO = 100

export type Snapshot = {
  levels: Uint8Array
  shapes: Uint8Array
  water: Uint8Array
  floors: Uint8Array
  floorShapes: Uint8Array
  island: Uint8Array
  beach: Uint8Array
  rocks: Uint8Array
  tallRocks: Uint8Array
  rockSlopes: Uint8Array
  buildings: Building[]
  bridges: Bridge[]
  inclines: Incline[]
  trees: Tree[]
  fences: Fence[]
  texts: IslandText[]
  mouths: Mouth[]
  coastPieces: CoastPiece[]
  coastGuide: Grid['coastGuide']
  guideDrawn: Grid['guideDrawn']
}

export type History = { undo: Snapshot[]; redo: Snapshot[] }

export function createHistory(): History {
  return { undo: [], redo: [] }
}

export function snapshot(grid: Grid): Snapshot {
  return {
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
    buildings: grid.buildings.map((b) => ({ ...b })),
    bridges: grid.bridges.map((b) => ({ ...b })),
    inclines: grid.inclines.map((i) => ({ ...i })),
    trees: grid.trees.map((t) => ({ ...t })),
    fences: grid.fences.map((f) => ({ ...f })),
    texts: grid.texts.map((t) => ({ ...t })),
    mouths: grid.mouths.map((m) => ({ ...m })),
    coastPieces: grid.coastPieces.map((p) => ({ ...p })),
    coastGuide: grid.coastGuide && { ...grid.coastGuide },
    guideDrawn: grid.guideDrawn && [...grid.guideDrawn],
  }
}

export function restore(grid: Grid, s: Snapshot): void {
  grid.levels.set(s.levels)
  grid.shapes.set(s.shapes)
  grid.water.set(s.water)
  grid.floors.set(s.floors)
  grid.floorShapes.set(s.floorShapes)
  grid.island.set(s.island)
  grid.beach.set(s.beach)
  grid.rocks.set(s.rocks)
  grid.tallRocks.set(s.tallRocks)
  grid.rockSlopes.set(s.rockSlopes)
  grid.buildings = s.buildings.map((b) => ({ ...b }))
  grid.bridges = s.bridges.map((b) => ({ ...b }))
  grid.inclines = s.inclines.map((i) => ({ ...i }))
  grid.trees = s.trees.map((t) => ({ ...t }))
  grid.fences = s.fences.map((f) => ({ ...f }))
  grid.texts = s.texts.map((t) => ({ ...t }))
  grid.mouths = s.mouths.map((m) => ({ ...m }))
  grid.coastPieces = s.coastPieces.map((p) => ({ ...p }))
  grid.coastGuide = s.coastGuide && { ...s.coastGuide }
  grid.guideDrawn = s.guideDrawn && [...s.guideDrawn]
}

function sameAs(grid: Grid, s: Snapshot): boolean {
  return (
    grid.levels.every((v, i) => v === s.levels[i]) &&
    grid.shapes.every((v, i) => v === s.shapes[i]) &&
    grid.water.every((v, i) => v === s.water[i]) &&
    grid.floors.every((v, i) => v === s.floors[i]) &&
    grid.floorShapes.every((v, i) => v === s.floorShapes[i]) &&
    grid.island.every((v, i) => v === s.island[i]) &&
    grid.beach.every((v, i) => v === s.beach[i]) &&
    grid.rocks.every((v, i) => v === s.rocks[i]) &&
    grid.tallRocks.every((v, i) => v === s.tallRocks[i]) &&
    grid.rockSlopes.every((v, i) => v === s.rockSlopes[i]) &&
    JSON.stringify(grid.buildings) === JSON.stringify(s.buildings) &&
    JSON.stringify(grid.bridges) === JSON.stringify(s.bridges) &&
    JSON.stringify(grid.inclines) === JSON.stringify(s.inclines) &&
    JSON.stringify(grid.trees) === JSON.stringify(s.trees) &&
    JSON.stringify(grid.fences) === JSON.stringify(s.fences) &&
    JSON.stringify(grid.texts) === JSON.stringify(s.texts) &&
    JSON.stringify(grid.mouths) === JSON.stringify(s.mouths) &&
    JSON.stringify(grid.coastPieces) === JSON.stringify(s.coastPieces) &&
    JSON.stringify(grid.coastGuide) === JSON.stringify(s.coastGuide) &&
    JSON.stringify(grid.guideDrawn) === JSON.stringify(s.guideDrawn)
  )
}

// A stroke that changed nothing is not recorded.
export function record(history: History, grid: Grid, before: Snapshot): boolean {
  if (sameAs(grid, before)) return false
  history.undo.push(before)
  if (history.undo.length > MAX_UNDO) history.undo.shift()
  history.redo = []
  return true
}

export function undo(history: History, grid: Grid): boolean {
  const s = history.undo.pop()
  if (!s) return false
  history.redo.push(snapshot(grid))
  restore(grid, s)
  return true
}

export function redo(history: History, grid: Grid): boolean {
  const s = history.redo.pop()
  if (!s) return false
  history.undo.push(snapshot(grid))
  restore(grid, s)
  return true
}
