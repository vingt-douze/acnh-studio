import type { ParseKeysWithoutVariables } from 'i18next'
import { type Grid, Water } from './grid'

export type InfraKind = 'bridge' | 'incline'

// `color`: the map while the art loads.
type InfraSpec = { nameKey: ParseKeysWithoutVariables; shortKey: ParseKeysWithoutVariables; color: string }

// The 8 bridges and 8 inclines of Resident Services.
// Key order is the menu order, and the order of the digit shortcuts.
export const BRIDGE_TYPES = {
  log: { nameKey: 'bridges.log.name', shortKey: 'bridges.log.short', color: '#a57a4c' },
  suspension: { nameKey: 'bridges.suspension.name', shortKey: 'bridges.suspension.short', color: '#cfae74' },
  stone: { nameKey: 'bridges.stone.name', shortKey: 'bridges.stone.short', color: '#aaa69c' },
  wood: { nameKey: 'bridges.wood.name', shortKey: 'bridges.wood.short', color: '#c48d55' },
  brick: { nameKey: 'bridges.brick.name', shortKey: 'bridges.brick.short', color: '#b8664b' },
  iron: { nameKey: 'bridges.iron.name', shortKey: 'bridges.iron.short', color: '#6f7e88' },
  redZen: { nameKey: 'bridges.redZen.name', shortKey: 'bridges.redZen.short', color: '#cb4a3d' },
  zen: { nameKey: 'bridges.zen.name', shortKey: 'bridges.zen.short', color: '#8b6b4b' },
} satisfies Record<string, InfraSpec>

export const INCLINE_TYPES = {
  natural: { nameKey: 'inclines.natural.name', shortKey: 'inclines.natural.short', color: '#8fc25c' },
  bluePlank: { nameKey: 'inclines.bluePlank.name', shortKey: 'inclines.bluePlank.short', color: '#5f91c6' },
  whitePlank: { nameKey: 'inclines.whitePlank.name', shortKey: 'inclines.whitePlank.short', color: '#ebe4d2' },
  log: { nameKey: 'inclines.log.name', shortKey: 'inclines.log.short', color: '#a57a4c' },
  stone: { nameKey: 'inclines.stone.name', shortKey: 'inclines.stone.short', color: '#aaa69c' },
  brick: { nameKey: 'inclines.brick.name', shortKey: 'inclines.brick.short', color: '#b8664b' },
  blueSteel: { nameKey: 'inclines.blueSteel.name', shortKey: 'inclines.blueSteel.short', color: '#4f79aa' },
  redSteel: { nameKey: 'inclines.redSteel.name', shortKey: 'inclines.redSteel.short', color: '#c2473c' },
} satisfies Record<string, InfraSpec>

export type BridgeType = keyof typeof BRIDGE_TYPES
export type InclineType = keyof typeof INCLINE_TYPES

// The game holds 8 bridges and 8 inclines, 10 of each with the Pro Construction License of update 2.0.
export const INFRA_MAX = 10

// The 3 lengths of each bridge, straight or diagonal.
export type BridgeLength = 3 | 4 | 5
export const BRIDGE_LENGTHS: readonly BridgeLength[] = [3, 4, 5]
export type BridgeSize = 'auto' | BridgeLength
export const BRIDGE_SIZES: readonly BridgeSize[] = ['auto', ...BRIDGE_LENGTHS]

// A bridge is symmetric: its axis, from north-south, turning clockwise by 45° at a time.
export type BridgeAxis = 'ns' | 'nesw' | 'ew' | 'nwse'
export const BRIDGE_AXES: readonly BridgeAxis[] = ['ns', 'nesw', 'ew', 'nwse']
export type InclineSide = 'n' | 'e' | 's' | 'w'
export const INCLINE_SIDES: readonly InclineSide[] = ['n', 'e', 's', 'w']

// `u`, `v`: start of the footprint along and across the axis, in the frame of the axis (`toAxis`).
export type Bridge = { type: BridgeType; axis: BridgeAxis; length: BridgeLength; u: number; v: number }
export type Incline = { type: InclineType; side: InclineSide; x: number; y: number }

export type InfraOptions = {
  kind: InfraKind
  bridge: BridgeType
  incline: InclineType
  size: BridgeSize
  axis: BridgeAxis
  side: InclineSide
}

export const DEFAULT_INFRA: InfraOptions = {
  kind: 'bridge',
  bridge: 'log',
  incline: 'natural',
  size: 'auto',
  axis: 'ns',
  side: 'n',
}

export function nextOf<T>(list: readonly T[], value: T): T {
  return list[(list.indexOf(value) + 1) % list.length]
}

export function rotateInfra(options: InfraOptions): InfraOptions {
  return options.kind === 'bridge'
    ? { ...options, axis: nextOf(BRIDGE_AXES, options.axis) }
    : { ...options, side: nextOf(INCLINE_SIDES, options.side) }
}

export function pickInfraType(options: InfraOptions, index: number): InfraOptions {
  if (options.kind === 'bridge') {
    const bridge = (Object.keys(BRIDGE_TYPES) as BridgeType[])[index]
    return bridge ? { ...options, bridge } : options
  }
  const incline = (Object.keys(INCLINE_TYPES) as InclineType[])[index]
  return incline ? { ...options, incline } : options
}

/** Clamped at both ends. Inclines have one size. */
export function stepBridgeSize(options: InfraOptions, step: number): InfraOptions {
  const i = BRIDGE_SIZES.indexOf(options.size) + step
  return i < 0 || i >= BRIDGE_SIZES.length ? options : { ...options, size: BRIDGE_SIZES[i] }
}

export type Point = [number, number]

export function isDiagonal(axis: BridgeAxis): boolean {
  return axis === 'nesw' || axis === 'nwse'
}

/**
 * Frame of a bridge axis: `u` along the bridge, `v` across it. Straight axes use cells. Diagonal axes use
 * u = x + y and v = x − y (turned for `nesw`): a cell is a diamond centred on whole values, and a line u = const
 * through cell centres is the long side of their triangles.
 */
export function toAxis(axis: BridgeAxis, x: number, y: number): Point {
  switch (axis) {
    case 'ns':
      return [y, x]
    case 'ew':
      return [x, y]
    case 'nwse':
      return [x + y, x - y]
    case 'nesw':
      return [x - y, x + y]
  }
}

export function fromAxis(axis: BridgeAxis, u: number, v: number): Point {
  switch (axis) {
    case 'ns':
      return [v, u]
    case 'ew':
      return [u, v]
    case 'nwse':
      return [(u + v) / 2, (u - v) / 2]
    case 'nesw':
      return [(u + v) / 2, (v - u) / 2]
  }
}

// Water corners on the far (+u) and near (−u) side of a diagonal bank.
const BANK_CORNERS: Record<'nesw' | 'nwse', { far: Water; near: Water }> = {
  nwse: { far: Water.SE, near: Water.NW },
  nesw: { far: Water.NE, near: Water.SW },
}

/**
 * Footprint of a bridge in its frame. Straight: 4 cells wide, the water plus one row of land at each end.
 * Diagonal: 3 or 4 bank triangles wide (6 in v), the water between the banks (length + 2 in u: 2.5√2, 3√2,
 * 3.5√2 cells), and the dry half of the bank triangles plus the cells behind them.
 */
export function bridgeExtent(axis: BridgeAxis, length: BridgeLength): { along: number; across: number } {
  return isDiagonal(axis) ? { along: length + 4, across: 6 } : { along: length + 2, across: 4 }
}

// `end`: a bank triangle at a side of the footprint, where full water fits too (a river joining, seen in game).
export type BridgeCell = { x: number; y: number; water: Water; end?: boolean }

/**
 * Cells under a bridge and the water each one needs. The banks sit on u = start + 1 and u = end − 1: straight,
 * the edges of the land rows. Diagonal, the long sides of the bank triangles, so a cell overlaps the footprint
 * when its diamond does.
 */
export function bridgeCells({ axis, length, u, v }: Pick<Bridge, 'axis' | 'length' | 'u' | 'v'>): BridgeCell[] {
  const { along, across } = bridgeExtent(axis, length)
  const diagonal = isDiagonal(axis)
  const corners = [fromAxis(axis, u, v), fromAxis(axis, u + along, v), fromAxis(axis, u, v + across), fromAxis(axis, u + along, v + across)]
  const x0 = Math.floor(Math.min(...corners.map(([x]) => x)))
  const x1 = Math.ceil(Math.max(...corners.map(([x]) => x)))
  const y0 = Math.floor(Math.min(...corners.map(([, y]) => y)))
  const y1 = Math.ceil(Math.max(...corners.map(([, y]) => y)))
  const near = u + 1
  const far = u + along - 1
  const cells: BridgeCell[] = []
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const [cu, cv] = toAxis(axis, x + 0.5, y + 0.5)
      const out = Math.max(0, u - cu, cu - u - along) + Math.max(0, v - cv, cv - v - across)
      if (diagonal ? out >= 1 : out > 0) continue
      let water: Water = Water.Full
      if (cu < near || cu > far) water = Water.Dry
      else if (diagonal && cu === near) water = BANK_CORNERS[axis as 'nesw' | 'nwse'].far
      else if (diagonal && cu === far) water = BANK_CORNERS[axis as 'nesw' | 'nwse'].near
      const end = diagonal && (cu === near || cu === far) && (cv === v || cv === v + across)
      cells.push(end ? { x, y, water, end } : { x, y, water })
    }
  }
  return cells
}

export function inclineSize(side: InclineSide): { width: number; height: number } {
  return side === 'n' || side === 's' ? { width: 2, height: 4 } : { width: 4, height: 2 }
}

export function isInclineTop({ side, x, y }: Incline, cx: number, cy: number): boolean {
  if (side === 'n') return cy === y
  if (side === 's') return cy === y + 3
  if (side === 'e') return cx === x + 3
  return cx === x
}

export function inclineFoot(incline: Incline): Point {
  return inclineCells(incline).find(([x, y]) => !isInclineTop(incline, x, y))!
}

export function inclineCells({ side, x, y }: Pick<Incline, 'side' | 'x' | 'y'>): Point[] {
  const { width, height } = inclineSize(side)
  const cells: Point[] = []
  for (let cy = y; cy < y + height; cy++) {
    for (let cx = x; cx < x + width; cx++) cells.push([cx, cy])
  }
  return cells
}

export function inclineFront({ side, x, y }: Pick<Incline, 'side' | 'x' | 'y'>): Point[] {
  if (side === 'n') return [[x, y + 4], [x + 1, y + 4]]
  if (side === 's') return [[x, y - 1], [x + 1, y - 1]]
  if (side === 'e') return [[x - 1, y], [x - 1, y + 1]]
  return [[x + 4, y], [x + 4, y + 1]]
}

// What `infraMask` holds for a cell. Tested in the game: the cliff under the top row of an incline can be
// lowered afterwards (the incline then stands alone), and water stays one row away from its foot. Like the
// row in front of a house, the front of the foot also keeps its terrain, but takes floors.
export const InfraCell = { None: 0, Footprint: 1, InclineTop: 2, InclineFront: 3 } as const
export type InfraCell = (typeof InfraCell)[keyof typeof InfraCell]

/**
 * Cells taken by the bridges and the inclines, and the 2 cells in front of each incline. The terrain, water and
 * island tools leave every marked cell, except the terrain tool on an incline top.
 */
export function infraMask(grid: Grid): Uint8Array | undefined {
  if (!grid.bridges.length && !grid.inclines.length) return undefined
  const mask = new Uint8Array(grid.width * grid.height)
  // A cell keeps its first mark: the fronts come last, so they never hide a footprint.
  const mark = (x: number, y: number, cell: InfraCell) => {
    const i = y * grid.width + x
    if (x >= 0 && y >= 0 && x < grid.width && y < grid.height && mask[i] === InfraCell.None) mask[i] = cell
  }
  for (const b of grid.bridges) for (const { x, y } of bridgeCells(b)) mark(x, y, InfraCell.Footprint)
  for (const i of grid.inclines) {
    for (const [x, y] of inclineCells(i)) mark(x, y, isInclineTop(i, x, y) ? InfraCell.InclineTop : InfraCell.Footprint)
  }
  for (const i of grid.inclines) for (const [x, y] of inclineFront(i)) mark(x, y, InfraCell.InclineFront)
  return mask
}

export function isUnderInfra(cell: number | undefined): boolean {
  return cell === InfraCell.Footprint || cell === InfraCell.InclineTop
}

export type InfraShape = {
  corners: Point[]
  dividers: [Point, Point][]
  rails?: Point[][]
  arrow?: [Point, Point]
}

const RAIL_SHARE = 0.25

export function bridgeShape({ axis, length, u, v }: Pick<Bridge, 'axis' | 'length' | 'u' | 'v'>): InfraShape {
  const { along, across } = bridgeExtent(axis, length)
  const at = (a: number, b: number) => fromAxis(axis, u + a, v + b)
  const rail = across * RAIL_SHARE
  const strip = (b0: number, b1: number) => [at(0, b0), at(along, b0), at(along, b1), at(0, b1)]
  return {
    corners: strip(0, across),
    dividers: [1, along - 1].map((a) => [at(a, 0), at(a, across)]),
    rails: [strip(0, rail), strip(across - rail, across)],
  }
}

export function inclineShape(incline: Pick<Incline, 'side' | 'x' | 'y'>): InfraShape {
  const { side, x, y } = incline
  const { width, height } = inclineSize(side)
  const corners: Point[] = [[x, y], [x + width, y], [x + width, y + height], [x, y + height]]
  const cx = x + width / 2
  const cy = y + height / 2
  switch (side) {
    case 'n':
      return { corners, dividers: [[[x, y + 1], [x + 2, y + 1]]], arrow: [[cx, cy + 1.5], [cx, cy - 0.5]] }
    case 's':
      return { corners, dividers: [[[x, y + 3], [x + 2, y + 3]]], arrow: [[cx, cy - 1.5], [cx, cy + 0.5]] }
    case 'e':
      return { corners, dividers: [[[x + 3, y], [x + 3, y + 2]]], arrow: [[cx - 1.5, cy], [cx + 0.5, cy]] }
    case 'w':
      return { corners, dividers: [[[x + 1, y], [x + 1, y + 2]]], arrow: [[cx + 1.5, cy], [cx - 0.5, cy]] }
  }
}

export type PlacedInfra = { kind: 'bridge'; value: Bridge } | { kind: 'incline'; value: Incline }

export function placedShape(p: PlacedInfra): InfraShape {
  return p.kind === 'bridge' ? bridgeShape(p.value) : inclineShape(p.value)
}

export function bridgeContains({ axis, length, u, v }: Bridge, px: number, py: number): boolean {
  const { along, across } = bridgeExtent(axis, length)
  const [pu, pv] = toAxis(axis, px, py)
  return pu >= u && pu <= u + along && pv >= v && pv <= v + across
}

export function inclineContains({ side, x, y }: Incline, px: number, py: number): boolean {
  const { width, height } = inclineSize(side)
  return px >= x && px <= x + width && py >= y && py <= y + height
}
