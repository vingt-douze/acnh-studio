import { buildingAt, protectedBuildingLevel } from './buildings'
import { SandKind, sandKindAt } from './coast'
import { fenceAt } from './fences'
import { type Corner, Cover, Floor, type Grid, Shape, Water, inBounds } from './grid'
import { InfraCell, infraMask, isUnderInfra } from './infrastructure'
import { CORNER_OFFSET } from './rules'

// `ground`: grass, sand (beach or sand path), soil (grass or sand path) or grassOrBeach. `space`: a free cell
// all around, not for the bush and the small plants. `section`: the palette row, `decor` for the rock of the Décor
// sub-tab. Key order is the menu order.
export const TREE_TYPES = {
  hardwood: { nameKey: 'trees.hardwood', shortKey: 'treeShort.hardwood', ground: 'grass', space: true, section: 'trees' },
  cedar: { nameKey: 'trees.cedar', shortKey: 'treeShort.cedar', ground: 'grass', space: true, section: 'trees' },
  palm: { nameKey: 'trees.palm', shortKey: 'treeShort.palm', ground: 'sand', space: true, section: 'trees' },
  fruit: { nameKey: 'trees.fruit', shortKey: 'treeShort.fruit', ground: 'grass', space: true, section: 'trees' },
  bamboo: { nameKey: 'trees.bamboo', shortKey: 'treeShort.bamboo', ground: 'soil', space: true, section: 'trees' },
  bush: { nameKey: 'trees.bush', shortKey: 'treeShort.bush', ground: 'grass', space: false, section: 'trees' },
  weeds: { nameKey: 'trees.weeds', shortKey: 'treeShort.weeds', ground: 'grassOrBeach', space: false, section: 'plants' },
  crops: { nameKey: 'trees.crops', shortKey: 'treeShort.crops', ground: 'grass', space: false, section: 'plants' },
  flowers: { nameKey: 'trees.flowers', shortKey: 'treeShort.flowers', ground: 'grassOrBeach', space: false, section: 'plants' },
  rock: { nameKey: 'trees.rock', shortKey: 'treeShort.rock', ground: 'grass', space: false, section: 'decor' },
} as const

export const MAX_ROCKS = 6

export type TreeType = keyof typeof TREE_TYPES
export const TREE_SHORTCUTS = (Object.keys(TREE_TYPES) as TreeType[]).filter((type) => !isDecorTree(type))
export type TreeSection = (typeof TREE_TYPES)[TreeType]['section']

export function isDecorTree(type: TreeType): boolean {
  return TREE_TYPES[type].section === 'decor'
}

// Key order is the switch order.
export const FRUITS = {
  apple: 'fruits.apple',
  pear: 'fruits.pear',
  orange: 'fruits.orange',
  cherry: 'fruits.cherry',
  peach: 'fruits.peach',
} as const
export const FLOWER_COLORS = {
  red: 'colors.red',
  yellow: 'colors.yellow',
  white: 'colors.white',
  orange: 'colors.orange',
  pink: 'colors.pink',
  black: 'colors.black',
} as const
export const CROPS = {
  carrot: 'crops.carrot',
  potato: 'crops.potato',
  pumpkin: 'crops.pumpkin',
  sugarcane: 'crops.sugarcane',
  tomato: 'crops.tomato',
  wheat: 'crops.wheat',
} as const

export type Fruit = keyof typeof FRUITS
export type FlowerColor = keyof typeof FLOWER_COLORS
export type Crop = keyof typeof CROPS
const FRUIT_ORDER = Object.keys(FRUITS) as Fruit[]
const FLOWER_ORDER = Object.keys(FLOWER_COLORS) as FlowerColor[]
const CROP_ORDER = Object.keys(CROPS) as Crop[]

export function isFruit(value: unknown): value is Fruit {
  return typeof value === 'string' && Object.hasOwn(FRUITS, value)
}

export function isFlowerColor(value: unknown): value is FlowerColor {
  return typeof value === 'string' && Object.hasOwn(FLOWER_COLORS, value)
}

export function isCrop(value: unknown): value is Crop {
  return typeof value === 'string' && Object.hasOwn(CROPS, value)
}

// `fruit` only on a fruit tree, `color` only on flowers, `crop` only on crops: saves without them hold apples, pink
// flowers and carrots.
export type TreeVariety = { fruit?: Fruit; color?: FlowerColor; crop?: Crop }
export type TreeChoice = Required<TreeVariety>

function stepIn<T>(order: readonly T[], value: T, step: 1 | -1): T {
  const n = order.length
  return order[(order.indexOf(value) + step + n) % n]
}

export function stepChoice(type: TreeType, choice: TreeChoice, step: 1 | -1): TreeChoice | undefined {
  if (type === 'fruit') return { ...choice, fruit: stepIn(FRUIT_ORDER, choice.fruit, step) }
  if (type === 'flowers') return { ...choice, color: stepIn(FLOWER_ORDER, choice.color, step) }
  if (type === 'crops') return { ...choice, crop: stepIn(CROP_ORDER, choice.crop, step) }
}

export type Tree = { type: TreeType; x: number; y: number } & TreeVariety

export function isTreeType(value: unknown): value is TreeType {
  return typeof value === 'string' && Object.hasOwn(TREE_TYPES, value)
}

export type TreeRefusal =
  | 'outside'
  | 'taken'
  | 'blocksAccess'
  | 'tooHigh'
  | 'water'
  | 'slope'
  | 'path'
  | 'notGrass'
  | 'notSand'
  | 'offIsland'
  | 'beachSlope'
  | 'crowded'
  | 'limit'

// Level 3 can't be reached on foot, as for water and floors.
const MAX_TREE_LEVEL = 2

export function treeAt(grid: Grid, x: number, y: number): number {
  return grid.trees.findIndex((t) => t.x === x && t.y === y)
}

// The tree or bamboo taking the space around it. A bush, weeds, crops or flowers do not.
export function needsSpace(tree: Tree): boolean {
  return TREE_TYPES[tree.type].space
}

// The ground the type needs. A full sand path holds a palm or a bamboo.
// `free`: any type on the beach or on the island, path or not, but never in water, on a slope or in the ocean.
// Nothing on the slope between grass and beach, in both modes.
function groundRefusal(grid: Grid, type: TreeType, i: number, free: boolean): TreeRefusal | undefined {
  const { ground } = TREE_TYPES[type]
  const sandPath = grid.floors[i] === Floor.Sand && grid.floorShapes[i] === Shape.Full
  const beach = grid.island[i] === Cover.None && grid.beach[i] === Cover.Full && grid.rocks[i] === Cover.None
  if (beach && sandKindAt(grid, i) === SandKind.Slope) return 'beachSlope'
  // On the beach, the one floor is a custom design: nothing is planted on it.
  if ((free || ground === 'sand' || ground === 'grassOrBeach') && beach) return !free && grid.floors[i] !== Floor.None ? 'path' : undefined
  if (grid.island[i] !== Cover.Full) {
    return free || ground === 'grassOrBeach' ? 'offIsland' : ground === 'sand' ? 'notSand' : 'notGrass'
  }
  if (grid.water[i] !== Water.Dry) return 'water'
  if (grid.shapes[i] !== Shape.Full) return 'slope'
  if (free) return undefined
  if (grid.floors[i] !== Floor.None && !(sandPath && (ground === 'sand' || ground === 'soil'))) return 'path'
  if (ground === 'sand' && !sandPath) return 'notSand'
}

function pointsAt(corner: Corner, dx: number, dy: number): boolean {
  const [cx, cy] = CORNER_OFFSET[corner]
  return cx === dx && cy === dy
}

// A corner of the 3×3 may be half a cell (reported by a player, not tested here): a cliff diagonal whose
// high half faces the tree, so its low half is the cliff below, or water whose triangle faces away from the tree.
function isHalfOpen(grid: Grid, i: number, dx: number, dy: number): boolean {
  const shape = grid.shapes[i] as Shape
  const water = grid.water[i] as Water
  if (shape !== Shape.Full) return pointsAt(shape, -dx, -dy)
  return water !== Water.Dry && water !== Water.Full && pointsAt(water, dx, dy)
}

// Open ground at the tree's level, grass or beach, with or without a path. A cliff, water, the ocean, the rocks,
// another tree, a building, a bridge or an incline takes the space. A bush does not.
function isFreeAround(
  grid: Grid,
  x: number,
  y: number,
  dx: number,
  dy: number,
  skip: number,
  infra: Uint8Array | undefined,
): boolean {
  const [ax, ay] = [x + dx, y + dy]
  if (!inBounds(grid, ax, ay)) return false
  const i = ay * grid.width + ax
  const ground = grid.island[i] === Cover.Full ||
    (grid.island[i] === Cover.None && grid.beach[i] === Cover.Full && grid.rocks[i] === Cover.None)
  const open = (grid.shapes[i] === Shape.Full && grid.water[i] === Water.Dry) || (dx !== 0 && dy !== 0 && isHalfOpen(grid, i, dx, dy))
  return ground && open && grid.levels[i] === grid.levels[y * grid.width + x] &&
    !isUnderInfra(infra?.[i]) && buildingAt(grid, ax, ay) < 0 &&
    !grid.trees.some((t, n) => n !== skip && t.x === ax && t.y === ay && needsSpace(t))
}

/**
 * Hardwood and cedar on full, dry grass of the island, palm on a full beach cell or a full sand path. No path.
 * Weeds and flowers on grass or the beach (a player's report, not tested here).
 * One tree per cell, never on a building, a bridge or an incline. Never on the row in front of a building
 * or the 2 cells in front of an incline. The 8 cells around are free, open ground at the same level (a corner may be half).
 * Level 2 at most. A bush, weeds, crops or flowers need no free cell around them.
 * The rock goes on grass like the bush, 6 per island at most.
 * @param skip index in `grid.trees` of the tree being moved.
 * @param free Pro mode: only one tree per cell, and dry, full ground on the island or the beach.
 */
export function treeRefusal(grid: Grid, type: TreeType, x: number, y: number, skip = -1, free = false): TreeRefusal | undefined {
  if (!inBounds(grid, x, y)) return 'outside'
  const i = y * grid.width + x
  if (!free && type === 'rock' && grid.trees.filter((t, n) => n !== skip && t.type === 'rock').length >= MAX_ROCKS) return 'limit'
  if (grid.trees.some((t, n) => n !== skip && t.x === x && t.y === y) || fenceAt(grid, x, y) >= 0) return 'taken'
  const infra = infraMask(grid)
  if (buildingAt(grid, x, y) >= 0 || isUnderInfra(infra?.[i])) return 'taken'
  if (free) return groundRefusal(grid, type, i, free)
  if (protectedBuildingLevel(grid, x, y) !== undefined || infra?.[i] === InfraCell.InclineFront) return 'blocksAccess'
  if (grid.levels[i] > MAX_TREE_LEVEL) return 'tooHigh'
  const ground = groundRefusal(grid, type, i, free)
  if (ground) return ground
  if (!TREE_TYPES[type].space) return undefined
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dy) && !isFreeAround(grid, x, y, dx, dy, skip, infra)) return 'crowded'
    }
  }
}

export function canPlaceTree(grid: Grid, type: TreeType, x: number, y: number, skip = -1, free = false): boolean {
  return !treeRefusal(grid, type, x, y, skip, free)
}

export function placeTree(
  grid: Grid,
  type: TreeType,
  x: number,
  y: number,
  variety: TreeVariety = {},
  free = false,
): TreeRefusal | undefined {
  const refusal = treeRefusal(grid, type, x, y, -1, free)
  if (refusal) return refusal
  const tree: Tree = { type, x, y }
  if (type === 'fruit') tree.fruit = variety.fruit ?? 'apple'
  if (type === 'flowers') tree.color = variety.color ?? 'pink'
  if (type === 'crops') tree.crop = variety.crop ?? 'carrot'
  grid.trees = [...grid.trees, tree]
}

/**
 * Cells with a tree and, with `reach` 1, the 8 cells around it: the terrain, water and shore tools leave the space
 * around a tree as it is, the floor tool only the tree cell. A bush keeps only its own cell.
 */
export const TreeCell = { None: 0, Taken: 1, Corner: 2 } as const

// `Corner`: only a corner of trees' 3×3, which the water and terrain tools may still cut in half.
export function treeMask(grid: Grid, reach: 0 | 1 = 1): Uint8Array | undefined {
  if (!grid.trees.length) return undefined
  const mask = new Uint8Array(grid.width * grid.height)
  for (const t of grid.trees) {
    const r = needsSpace(t) ? reach : 0
    for (let y = t.y - r; y <= t.y + r; y++) {
      for (let x = t.x - r; x <= t.x + r; x++) {
        if (!inBounds(grid, x, y)) continue
        const i = y * grid.width + x
        mask[i] = x !== t.x && y !== t.y && mask[i] !== TreeCell.Taken ? TreeCell.Corner : TreeCell.Taken
      }
    }
  }
  return mask
}

// The changed corners of trees' 3×3 that no longer leave the tree its space.
export function brokenTreeCorners(grid: Grid, changed: (i: number) => boolean): number[] {
  const infra = infraMask(grid)
  const broken: number[] = []
  grid.trees.forEach((t, n) => {
    if (!needsSpace(t)) return
    for (const [dx, dy] of Object.values(CORNER_OFFSET)) {
      const [x, y] = [t.x + dx, t.y + dy]
      const i = y * grid.width + x
      if (inBounds(grid, x, y) && changed(i) && !isFreeAround(grid, t.x, t.y, dx, dy, n, infra)) broken.push(i)
    }
  })
  return broken
}
