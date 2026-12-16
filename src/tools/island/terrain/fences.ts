import { buildingAt } from './buildings'
import { SandKind, sandKindAt } from './coast'
import { Cover, type Grid, Shape, Water, inBounds } from './grid'
import { infraMask, isUnderInfra } from './infrastructure'

// The game has 30 fences. Key order is the ‹ › order.
export const FENCE_MATERIALS = {
  corral: { nameKey: 'fences.corral' },
  verticalBoard: { nameKey: 'fences.verticalBoard' },
  stone: { nameKey: 'fences.stone' },
  iron: { nameKey: 'fences.iron' },
  hedge: { nameKey: 'fences.hedge' },
  zen: { nameKey: 'fences.zen' },
} as const

export type FenceMaterial = keyof typeof FENCE_MATERIALS
export const FENCE_SHORTCUTS = Object.keys(FENCE_MATERIALS) as FenceMaterial[]
// 'h': west–east, as placed by a player who looks north or south.
export type FenceAxis = 'h' | 'v'
export type Fence = { x: number; y: number; axis: FenceAxis; material: FenceMaterial }
export type FenceChoice = { material: FenceMaterial; axis: FenceAxis }
export type FenceRefusal = 'outside' | 'taken' | 'water' | 'slope' | 'beachSlope' | 'offIsland'
export type Side = 'n' | 'e' | 's' | 'w'

const SIDES: Record<Side, [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] }
const AXIS_SIDES: Record<FenceAxis, Side[]> = { h: ['w', 'e'], v: ['n', 's'] }

export function isFenceMaterial(value: unknown): value is FenceMaterial {
  return typeof value === 'string' && Object.hasOwn(FENCE_MATERIALS, value)
}

// A hedge has no axis (tested in game): it only joins its neighbours.
export function fenceTurns(material: FenceMaterial): boolean {
  return material !== 'hedge'
}

export function isFenceAxis(value: unknown): value is FenceAxis {
  return value === 'h' || value === 'v'
}

export function stepFenceMaterial(material: FenceMaterial, step: 1 | -1): FenceMaterial | undefined {
  return FENCE_SHORTCUTS[FENCE_SHORTCUTS.indexOf(material) + step]
}

export function fenceAt(grid: Grid, x: number, y: number): number {
  return grid.fences.findIndex((f) => f.x === x && f.y === y)
}

// Anywhere a player can stand, in both modes (tested in game): the island, a path, the beach, a cliff edge.
export function fenceRefusal(grid: Grid, x: number, y: number, skip = -1): FenceRefusal | undefined {
  if (!inBounds(grid, x, y)) return 'outside'
  const i = y * grid.width + x
  if (grid.fences.some((f, n) => n !== skip && f.x === x && f.y === y)) return 'taken'
  if (grid.trees.some((t) => t.x === x && t.y === y) || buildingAt(grid, x, y) >= 0 || isUnderInfra(infraMask(grid)?.[i])) return 'taken'
  const beach = grid.island[i] === Cover.None && grid.beach[i] === Cover.Full && grid.rocks[i] === Cover.None
  if (beach) return sandKindAt(grid, i) === SandKind.Slope ? 'beachSlope' : undefined
  if (grid.island[i] !== Cover.Full) return 'offIsland'
  if (grid.water[i] !== Water.Dry) return 'water'
  if (grid.shapes[i] !== Shape.Full) return 'slope'
}

export function placeFence(grid: Grid, x: number, y: number, { material, axis }: FenceChoice): FenceRefusal | undefined {
  const refusal = fenceRefusal(grid, x, y)
  if (refusal) return refusal
  grid.fences = [...grid.fences, { x, y, axis, material }]
}

/**
 * The sides a fence draws an arm to (tested in game). It joins each fence of the same material and level on its 4
 * sides, never diagonally. With a neighbour on its own axis and one beside it, it is a corner, T or cross: only the arms to its
 * neighbours. Otherwise it keeps its whole axis and adds the arms to its neighbours. A hedge has only the arms to its neighbours.
 * @returns Each side, and whether a joined fence is there (the arm then reaches the cell edge).
 */
export function fenceArms(grid: Grid, fence: Fence): Map<Side, boolean> {
  const level = grid.levels[fence.y * grid.width + fence.x]
  const joined = (Object.keys(SIDES) as Side[]).filter((side) => {
    const [x, y] = [fence.x + SIDES[side][0], fence.y + SIDES[side][1]]
    return grid.levels[y * grid.width + x] === level && grid.fences.some((f) => f.x === x && f.y === y && f.material === fence.material)
  })
  const own = fenceTurns(fence.material) ? AXIS_SIDES[fence.axis] : []
  const bent = joined.some((side) => own.includes(side)) && joined.some((side) => !own.includes(side))
  const sides = bent ? joined : [...new Set([...own, ...joined])]
  return new Map(sides.map((side) => [side, joined.includes(side)]))
}
