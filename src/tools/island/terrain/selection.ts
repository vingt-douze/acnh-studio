import { type Building, canPlaceBuilding, clampOrigin, footprintParts } from './buildings'
import { type Fence, fenceRefusal } from './fences'
import type { Grid } from './grid'
import { canPlaceBridge, canPlaceIncline } from './infraPlacement'
import { type Bridge, type Incline, type Point, bridgeCells, inclineCells, toAxis } from './infrastructure'
import type { Mouth } from './mouths'
import type { IslandText } from './texts'
import { type Tree, canPlaceTree, isTreeType } from './trees'

type Movable = Building | Bridge | Incline | Tree | Fence | IslandText

// By reference: an undo replaces the objects, so they drop out.
// A mouth is picked only by a click, alone, and never moves.
export type Selection = (Movable | Mouth)[]

export function isTree(item: Selection[number]): item is Tree {
  return 'type' in item && isTreeType(item.type)
}

export function isFence(item: Selection[number]): item is Fence {
  return 'material' in item
}

function allPlaced(grid: Grid): Selection {
  return [...grid.buildings, ...grid.bridges, ...grid.inclines, ...grid.trees, ...grid.fences, ...grid.texts, ...grid.mouths]
}

export function liveSelection(grid: Grid, selection: Selection): Selection {
  const placed = allPlaced(grid)
  return selection.filter((item) => placed.includes(item))
}

export function selectInRect(grid: Grid, [ax, ay]: Point, [bx, by]: Point): Selection {
  const [x0, x1, y0, y1] = [Math.min(ax, bx), Math.max(ax, bx), Math.min(ay, by), Math.max(ay, by)]
  const overlaps = (x: number, y: number, width = 1, height = 1) => x < x1 && x + width > x0 && y < y1 && y + height > y0
  return [
    ...grid.buildings.filter((b) => footprintParts(b.type).some((p) => overlaps(b.x + p.x, b.y + p.y, p.width, p.height))),
    ...grid.bridges.filter((b) => bridgeCells(b).some(({ x, y }) => overlaps(x, y))),
    ...grid.inclines.filter((i) => inclineCells(i).some(([x, y]) => overlaps(x, y))),
    ...grid.trees.filter((t) => overlaps(t.x, t.y)),
    ...grid.fences.filter((f) => overlaps(f.x, f.y)),
    // By the middle of the label: its width depends on the font.
    ...grid.texts.filter((t) => t.x > x0 && t.x < x1 && t.y > y0 && t.y < y1),
  ]
}

export function clampMove(grid: Grid, selection: Selection, dx: number, dy: number): [number, number] {
  for (const b of grid.buildings) {
    if (!selection.includes(b)) continue
    const [x, y] = clampOrigin(grid, b.type, b.x + dx, b.y + dy)
    dx = x - b.x
    dy = y - b.y
  }
  for (const t of [...grid.trees, ...grid.fences]) {
    if (!selection.includes(t)) continue
    dx = Math.min(grid.width - 1 - t.x, Math.max(-t.x, dx))
    dy = Math.min(grid.height - 1 - t.y, Math.max(-t.y, dy))
  }
  for (const t of grid.texts) {
    if (!selection.includes(t)) continue
    // Whole cells: the buildings, trees and fences of the group move with it.
    dx = Math.min(Math.floor(grid.width - t.x), Math.max(Math.ceil(-t.x), dx))
    dy = Math.min(Math.floor(grid.height - t.y), Math.max(Math.ceil(-t.y), dy))
  }
  return [dx, dy]
}

// Without the rules.
export function moveSelection(grid: Grid, selection: Selection, dx: number, dy: number): Selection {
  const moved: Selection = []
  const keep = <T extends Selection[number]>(item: T): T => (moved.push(item), item)
  grid.buildings = grid.buildings.map((b) => (selection.includes(b) ? keep({ ...b, x: b.x + dx, y: b.y + dy }) : b))
  grid.bridges = grid.bridges.map((b) => {
    if (!selection.includes(b)) return b
    const [du, dv] = toAxis(b.axis, dx, dy)
    return keep({ ...b, u: b.u + du, v: b.v + dv })
  })
  grid.inclines = grid.inclines.map((i) => (selection.includes(i) ? keep({ ...i, x: i.x + dx, y: i.y + dy }) : i))
  grid.trees = grid.trees.map((t) => (selection.includes(t) ? keep({ ...t, x: t.x + dx, y: t.y + dy }) : t))
  grid.fences = grid.fences.map((f) => (selection.includes(f) ? keep({ ...f, x: f.x + dx, y: f.y + dy }) : f))
  grid.texts = grid.texts.map((t) => (selection.includes(t) ? keep({ ...t, x: t.x + dx, y: t.y + dy }) : t))
  return moved
}

export function refusedInSelection(grid: Grid, selection: Selection, free = false): Exclude<Movable, IslandText>[] {
  return [
    ...grid.buildings.filter((b, i) => selection.includes(b) && !canPlaceBuilding(grid, b.type, b.x, b.y, i, free)),
    ...grid.bridges.filter((b, i) => selection.includes(b) && !canPlaceBridge(grid, b, i, free)),
    ...grid.inclines.filter((b, i) => selection.includes(b) && !canPlaceIncline(grid, b, i, free)),
    ...grid.trees.filter((t, i) => selection.includes(t) && !canPlaceTree(grid, t.type, t.x, t.y, i, free)),
    ...grid.fences.filter((f, i) => selection.includes(f) && fenceRefusal(grid, f.x, f.y, i)),
  ]
}

export function removeSelection(grid: Grid, selection: Selection): void {
  grid.buildings = grid.buildings.filter((b) => !selection.includes(b))
  grid.bridges = grid.bridges.filter((b) => !selection.includes(b))
  grid.inclines = grid.inclines.filter((b) => !selection.includes(b))
  grid.trees = grid.trees.filter((t) => !selection.includes(t))
  grid.fences = grid.fences.filter((f) => !selection.includes(f))
  grid.texts = grid.texts.filter((t) => !selection.includes(t))
  grid.mouths = grid.mouths.filter((m) => !selection.includes(m))
}
