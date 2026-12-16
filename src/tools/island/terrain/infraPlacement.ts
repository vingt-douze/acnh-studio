import { footprintParts } from './buildings'
import { Cover, type Grid, Shape, Water, inBounds } from './grid'
import {
  BRIDGE_LENGTHS,
  type Bridge,
  type BridgeAxis,
  type BridgeSize,
  type BridgeType,
  INFRA_MAX,
  type Incline,
  type InclineSide,
  type InclineType,
  type Point,
  type PlacedInfra,
  bridgeCells,
  bridgeContains,
  bridgeExtent,
  fromAxis,
  inclineCells,
  inclineContains,
  inclineFoot,
  inclineFront,
  inclineSize,
  isDiagonal,
  isInclineTop,
  toAxis,
} from './infrastructure'
import { needsSpace } from './trees'

// Level 3 is out of reach in the game: an incline climbs to level 2 at most.
const TOP_LEVEL = 2
const AUTO_PREVIEW_LENGTH = 4

export type InfraHit = { kind: 'bridge' | 'incline'; index: number }
export type InfraPlacement = PlacedInfra & { valid: boolean }
export type InfraRefusal =
  | 'limit'
  | 'outside'
  | 'taken'
  | 'notAcross'
  | 'noAccess'
  | 'tooHigh'
  | 'notCliff'
  | 'blockedFront'
  | 'tooClose'

export function placedAt(grid: Grid, hit: InfraHit): PlacedInfra | undefined {
  if (hit.kind === 'bridge') {
    const value = grid.bridges[hit.index]
    return value && { kind: 'bridge', value }
  }
  const value = grid.inclines[hit.index]
  return value && { kind: 'incline', value }
}

// Cells taken by the buildings, the trees and the space around them (not for a bush, not in Pro mode), the
// fences, the bridges and the inclines, except the one being moved.
function takenCells(grid: Grid, skip: InfraHit | undefined, free: boolean): Uint8Array {
  const taken = new Uint8Array(grid.width * grid.height)
  const mark = (x: number, y: number) => {
    if (inBounds(grid, x, y)) taken[y * grid.width + x] = 1
  }
  for (const b of grid.buildings) {
    for (const p of footprintParts(b.type)) {
      for (let y = b.y + p.y; y < b.y + p.y + p.height; y++) {
        for (let x = b.x + p.x; x < b.x + p.x + p.width; x++) mark(x, y)
      }
    }
  }
  for (const t of grid.trees) {
    const r = !free && needsSpace(t) ? 1 : 0
    for (let y = t.y - r; y <= t.y + r; y++) for (let x = t.x - r; x <= t.x + r; x++) mark(x, y)
  }
  for (const f of grid.fences) mark(f.x, f.y)
  grid.bridges.forEach((b, i) => {
    if (skip?.kind !== 'bridge' || skip.index !== i) for (const { x, y } of bridgeCells(b)) mark(x, y)
  })
  grid.inclines.forEach((incline, i) => {
    if (skip?.kind !== 'incline' || skip.index !== i) for (const [x, y] of inclineCells(incline)) mark(x, y)
  })
  return taken
}

function isFlatLand(grid: Grid, x: number, y: number, level: number): boolean {
  if (!inBounds(grid, x, y)) return false
  const i = y * grid.width + x
  return grid.levels[i] === level && grid.shapes[i] === Shape.Full && grid.water[i] === Water.Dry && grid.island[i] === Cover.Full
}

// Past each land row, a row at the level of the bridge, then a row at its level or one above. Dry, on the island.
function hasStraightAccess(grid: Grid, { axis, length, u, v }: Bridge, level: number): boolean {
  const { along, across } = bridgeExtent(axis, length)
  const rows: [number, boolean][] = [[u - 1, false], [u - 2, true], [u + along, false], [u + along + 1, true]]
  for (let b = v; b < v + across; b++) {
    for (const [a, third] of rows) {
      const [x, y] = fromAxis(axis, a + 0.5, b + 0.5).map(Math.floor)
      if (isFlatLand(grid, x, y, level)) continue
      if (!third || !inBounds(grid, x, y)) return false
      const i = y * grid.width + x
      if (grid.levels[i] !== level + 1 || grid.water[i] !== Water.Dry || grid.island[i] !== Cover.Full) return false
    }
  }
  return true
}

/**
 * Every cell of the footprint is on the island, at one level, with full cells: dry land at both ends, full water
 * between them, and for a diagonal bridge a row of bank triangles facing each other on each side.
 * Nothing else on the footprint (building, bridge, incline). Straight bridges need access rows at both ends.
 * @param skip the bridge being moved, ignored by the overlap rule.
 * @param free Pro mode: no access rows, and no space kept around the trees.
 */
export function bridgeRefusal(grid: Grid, bridge: Bridge, skip?: number, free = false): InfraRefusal | undefined {
  return checkBridge(grid, bridge, takenCells(grid, skip === undefined ? undefined : { kind: 'bridge', index: skip }, free), free)
}

export function canPlaceBridge(grid: Grid, bridge: Bridge, skip?: number, free = false): boolean {
  return !bridgeRefusal(grid, bridge, skip, free)
}

function checkBridge(grid: Grid, bridge: Bridge, taken: Uint8Array, free: boolean): InfraRefusal | undefined {
  const cells = bridgeCells(bridge)
  const land = cells.find((c) => c.water === Water.Dry)
  if (!land || !inBounds(grid, land.x, land.y)) return 'outside'
  const level = grid.levels[land.y * grid.width + land.x]
  for (const { x, y, water, end } of cells) {
    if (!inBounds(grid, x, y)) return 'outside'
    const i = y * grid.width + x
    if (taken[i]) return 'taken'
    if (grid.levels[i] !== level || grid.shapes[i] !== Shape.Full || grid.island[i] !== Cover.Full) return 'notAcross'
    if (grid.water[i] !== water && !(end && grid.water[i] === Water.Full)) return 'notAcross'
  }
  if (!free && !isDiagonal(bridge.axis) && !hasStraightAccess(grid, bridge, level)) return 'noAccess'
  return undefined
}

// Two inclines keep one cell between them, even by a corner or back to back.
function tooCloseInclines(a: Incline, b: Incline): boolean {
  const sa = inclineSize(a.side)
  const sb = inclineSize(b.side)
  return a.x - 1 < b.x + sb.width && b.x < a.x + sa.width + 1 && a.y - 1 < b.y + sb.height && b.y < a.y + sa.height + 1
}

/**
 * 2×4 full, dry cells on the island: the top row one level above the 3 other rows, at level 2 at most.
 * The 2 cells in front of the foot are flat dry land at the level of the foot (no water in front).
 * One cell between two inclines. Nothing else on the footprint (building, bridge, tree). No tree in front.
 * @param skip the incline being moved, ignored by the gap and overlap rules.
 * @param free Pro mode: no rule for the cells in front, no gap between inclines, and no space kept around the trees.
 */
export function inclineRefusal(grid: Grid, incline: Incline, skip?: number, free = false): InfraRefusal | undefined {
  const taken = takenCells(grid, skip === undefined ? undefined : { kind: 'incline', index: skip }, free)
  return checkIncline(grid, incline, taken, skip, free)
}

export function canPlaceIncline(grid: Grid, incline: Incline, skip?: number, free = false): boolean {
  return !inclineRefusal(grid, incline, skip, free)
}

function checkIncline(grid: Grid, incline: Incline, taken: Uint8Array, skip: number | undefined, free: boolean): InfraRefusal | undefined {
  const cells = inclineCells(incline)
  const foot = inclineFoot(incline)
  if (!inBounds(grid, ...foot)) return 'outside'
  const level = grid.levels[foot[1] * grid.width + foot[0]]
  if (level + 1 > TOP_LEVEL) return 'tooHigh'
  for (const [x, y] of cells) {
    if (!inBounds(grid, x, y)) return 'outside'
    if (taken[y * grid.width + x]) return 'taken'
    if (!isFlatLand(grid, x, y, isInclineTop(incline, x, y) ? level + 1 : level)) return 'notCliff'
  }
  if (free) return undefined
  const clear = ([x, y]: Point) => isFlatLand(grid, x, y, level) && !grid.trees.some((t) => t.x === x && t.y === y)
  if (!inclineFront(incline).every(clear)) return 'blockedFront'
  if (grid.inclines.some((other, i) => i !== skip && tooCloseInclines(other, incline))) return 'tooClose'
  return undefined
}

/**
 * The bridge to build near the pointer (px, py), in cells: the valid spot whose centre is closest, up to 2 cells away
 * (3 diagonally), over every length for Auto. With no valid spot, the bridge centred on the pointer, refused.
 */
export function findBridge(
  grid: Grid,
  type: BridgeType,
  axis: BridgeAxis,
  size: BridgeSize,
  px: number,
  py: number,
  skip?: number,
  free = false,
): { bridge: Bridge; valid: boolean } {
  const [pu, pv] = toAxis(axis, px, py)
  const reach = isDiagonal(axis) ? 3 : 2
  const taken = takenCells(grid, skip === undefined ? undefined : { kind: 'bridge', index: skip }, free)
  let best: Bridge | undefined
  let bestDistance = Infinity
  for (const length of size === 'auto' ? BRIDGE_LENGTHS : [size]) {
    const { along, across } = bridgeExtent(axis, length)
    const u0 = Math.round(pu - along / 2)
    const v0 = Math.round(pv - across / 2)
    for (let du = -reach; du <= reach; du++) {
      for (let dv = -reach; dv <= reach; dv++) {
        const bridge: Bridge = { type, axis, length, u: u0 + du, v: v0 + dv }
        const distance = (bridge.u + along / 2 - pu) ** 2 + (bridge.v + across / 2 - pv) ** 2
        if (distance < bestDistance && !checkBridge(grid, bridge, taken, free)) {
          best = bridge
          bestDistance = distance
        }
      }
    }
  }
  if (best) return { bridge: best, valid: true }
  const length = size === 'auto' ? AUTO_PREVIEW_LENGTH : size
  const { along, across } = bridgeExtent(axis, length)
  return { bridge: { type, axis, length, u: Math.round(pu - along / 2), v: Math.round(pv - across / 2) }, valid: false }
}

/** Like `findBridge` for an incline, up to 1 cell away from the pointer. */
export function findIncline(
  grid: Grid,
  type: InclineType,
  side: InclineSide,
  px: number,
  py: number,
  skip?: number,
  free = false,
): { incline: Incline; valid: boolean } {
  const { width, height } = inclineSize(side)
  const x0 = Math.round(px - width / 2)
  const y0 = Math.round(py - height / 2)
  const taken = takenCells(grid, skip === undefined ? undefined : { kind: 'incline', index: skip }, free)
  let best: Incline | undefined
  let bestDistance = Infinity
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const incline: Incline = { type, side, x: x0 + dx, y: y0 + dy }
      const distance = (incline.x + width / 2 - px) ** 2 + (incline.y + height / 2 - py) ** 2
      if (distance < bestDistance && !checkIncline(grid, incline, taken, skip, free)) {
        best = incline
        bestDistance = distance
      }
    }
  }
  return best ? { incline: best, valid: true } : { incline: { type, side, x: x0, y: y0 }, valid: false }
}

// 10 bridges and 10 inclines at most, and no limit in Pro mode.
export function canAddBridge(grid: Grid, free = false): boolean {
  return free || grid.bridges.length < INFRA_MAX
}

export function canAddIncline(grid: Grid, free = false): boolean {
  return free || grid.inclines.length < INFRA_MAX
}

/** The limit first, then the rules. */
export function newInfraRefusal(grid: Grid, placed: PlacedInfra, free = false): InfraRefusal | undefined {
  if (placed.kind === 'bridge') return canAddBridge(grid, free) ? bridgeRefusal(grid, placed.value, undefined, free) : 'limit'
  return canAddIncline(grid, free) ? inclineRefusal(grid, placed.value, undefined, free) : 'limit'
}

export function movedInfraRefusal(grid: Grid, hit: InfraHit, to: PlacedInfra, free = false): InfraRefusal | undefined {
  return to.kind === 'bridge' ? bridgeRefusal(grid, to.value, hit.index, free) : inclineRefusal(grid, to.value, hit.index, free)
}

export function placeBridge(grid: Grid, bridge: Bridge, free = false): boolean {
  if (!canAddBridge(grid, free) || !canPlaceBridge(grid, bridge, undefined, free)) return false
  grid.bridges = [...grid.bridges, bridge]
  return true
}

export function placeIncline(grid: Grid, incline: Incline, free = false): boolean {
  if (!canAddIncline(grid, free) || !canPlaceIncline(grid, incline, undefined, free)) return false
  grid.inclines = [...grid.inclines, incline]
  return true
}

export function moveInfra(grid: Grid, hit: InfraHit, to: PlacedInfra, free = false): boolean {
  if (to.kind !== hit.kind) return false
  const allowed = to.kind === 'bridge'
    ? canPlaceBridge(grid, to.value, hit.index, free)
    : canPlaceIncline(grid, to.value, hit.index, free)
  if (!allowed) return false
  setInfra(grid, hit, to)
  return true
}

/** Puts `to` in place of the bridge or incline `hit`, without the rules: a drag moves it live, like a building. */
export function setInfra(grid: Grid, hit: InfraHit, to: PlacedInfra): void {
  if (to.kind === 'bridge') grid.bridges = grid.bridges.map((b, i) => (i === hit.index ? to.value : b))
  else grid.inclines = grid.inclines.map((b, i) => (i === hit.index ? to.value : b))
}

// The last placed one is on top.
export function infraAt(grid: Grid, px: number, py: number): InfraHit | undefined {
  for (let i = grid.inclines.length - 1; i >= 0; i--) {
    if (inclineContains(grid.inclines[i], px, py)) return { kind: 'incline', index: i }
  }
  for (let i = grid.bridges.length - 1; i >= 0; i--) {
    if (bridgeContains(grid.bridges[i], px, py)) return { kind: 'bridge', index: i }
  }
  return undefined
}
