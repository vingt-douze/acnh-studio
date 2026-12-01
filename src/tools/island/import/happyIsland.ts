import { decompressFromUTF16 } from 'lz-string'
import { BUILDING_TYPES, type BuildingType } from '@/tools/island/terrain/buildings'
import { COAST_PIECE_DEFS } from '@/tools/island/terrain/coastCatalog'
import { ACRE_SIZE, type Corner, Cover, Floor, type Grid, GRID_HEIGHT, GRID_WIDTH, Shape } from '@/tools/island/terrain/grid'
import { findBridge, findIncline } from '@/tools/island/terrain/infraPlacement'
import { OPPOSITE_CORNER } from '@/tools/island/terrain/rules'
import type { BridgeAxis, BridgeType, InclineSide, InclineType } from '@/tools/island/terrain/infrastructure'
import { type FlowerColor, type Fruit, FLOWER_COLORS, FRUITS, type Tree, type TreeType } from '@/tools/island/terrain/trees'
import { AIRPORT_COLUMN, AIRPORT_ROWS, type ImportResult, importScreenshot } from './importScreenshot'
import { alignFrame, detectFrame, type Frame, type Picture, frameOf, PALETTE } from './picture'

// Reads the PNG exports of Happy Island Designer. The export hides its map in the pixels (steganography.js encoding),
// with the number of each border tile.

// Flat lists x, y, x, y… in cells, from (0, 0) at the top left of the 112×96 map.
type Polygons = number[][]
type HappyIslandObject = { type: string; x: number; y: number }
export type HappyIslandMap = { drawing: Record<string, Polygons>; edgeTiles?: number[]; objects: HappyIslandObject[] }

const WATER = 0x78d7c2
const SAND = 0xece6a2
const ROCK = 0x747c8c
const PATH = 0xb8aa70
const GRASS = [0x447c40, 0x45a140, 0x60c54a]

// Its layers, from the lowest priority to the highest. Its level 1 is the ground, our level 0.
const TERRAIN: [string, number][] = [
  ['sand', SAND],
  ['rock', ROCK],
  ['level1', GRASS[0]],
  ['level2', GRASS[1]],
  ['level3', GRASS[2]],
]
const PATHS: Record<string, Floor> = {
  pathDirt: Floor.Dirt,
  pathSand: Floor.Sand,
  pathStone: Floor.Stone,
  pathBrick: Floor.Brick,
}
// The 22 border acres of a v2 map, in the order of `edgeTiles`.
const EDGE_ACRES: [number, number][] = [
  [0, 1], [0, 2], [0, 3], [0, 4], [0, 5],
  [1, 5], [2, 5], [3, 5], [4, 5], [5, 5], [6, 5],
  [6, 4], [6, 3], [6, 2], [6, 1], [6, 0],
  [5, 0], [4, 0], [3, 0], [2, 0], [1, 0], [0, 0],
]

// Our piece (coastCatalog.ts) for each of its border tiles, found once by comparing their shapes with ours.
// 900 to 915 are the tiles not chosen yet.
const EDGE_PIECES: Record<number, string> = {
  1: 'E_Beach_02', 2: 'E_Beach_03', 3: 'E_Beach_04', 4: 'E_Peninsula_00', 5: 'E_Peninsula_01', 6: 'E_Peninsula_02', 7: 'E_River_00', 8: 'E_River_01',
  9: 'E_Rocks_00', 10: 'E_Rocks_01', 11: 'E_Rocks_02', 12: 'E_Rocks_03', 13: 'NE_Rocks_00', 14: 'NE_Rocks_01', 15: 'NE_Rocks_02', 16: 'N_SecretBeach_00',
  17: 'N_SecretBeach_01', 18: 'N_SecretBeach_02', 19: 'N_Rocks_00', 20: 'N_Rocks_01', 21: 'N_Rocks_02', 22: 'N_Rocks_03', 23: 'N_Rocks_06', 24: 'N_Rocks_05',
  25: 'N_Rocks_04', 26: 'NW_Rocks_00', 27: 'NW_Rocks_01', 28: 'NW_Rocks_02', 29: 'S_Beach_00', 30: 'S_Beach_01', 31: 'S_Beach_02', 32: 'S_Beach_03',
  34: 'S_Airport_L_00', 35: 'S_Airport_R_00', 39: 'SE_Beach_00', 40: 'SE_Beach_03', 41: 'SE_Beach_02', 42: 'SE_Beach_01', 43: 'SE_Pier_00', 44: 'SE_Pier_01',
  45: 'S_River_00', 46: 'S_River_01', 47: 'S_River_02', 48: 'SW_Beach_00', 49: 'SW_Beach_01', 50: 'SW_Beach_02', 51: 'SW_Beach_03', 52: 'SW_Pier_00',
  53: 'SW_Pier_01', 54: 'W_Beach_00', 55: 'W_Beach_01', 56: 'W_Beach_02', 57: 'W_Beach_03', 58: 'W_Beach_04', 59: 'W_Peninsula_00', 60: 'W_Peninsula_01',
  61: 'W_Peninsula_02', 62: 'W_River_00', 63: 'W_River_01', 64: 'W_Rocks_00', 65: 'W_Rocks_01', 66: 'W_Rocks_02', 67: 'W_Rocks_03', 68: 'E_Beach_01',
  69: 'E_Beach_00', 70: 'S_Beach_04', 71: 'S_Beach_02', 72: 'W_SouthEnd_00', 73: 'W_NorthEnd_01', 74: 'W_NorthEnd_02', 75: 'W_SouthEnd_02', 76: 'W_SouthEnd_01',
  77: 'W_NorthEnd_00', 78: 'E_NorthEnd_01', 79: 'E_SouthEnd_00', 80: 'E_NorthEnd_00', 81: 'E_SouthEnd_01', 82: 'E_NorthEnd_02', 83: 'E_SouthEnd_02', 900: 'NW_Rocks_00',
  901: 'NE_Rocks_00', 902: 'SW_Beach_02', 903: 'SE_Beach_02', 904: 'W_Beach_00', 905: 'E_Beach_04', 906: 'N_Rocks_00', 907: 'S_Beach_00', 908: 'S_River_00',
  909: 'W_River_00', 910: 'E_River_00', 911: 'N_SecretBeach_01', 912: 'W_Peninsula_00', 913: 'E_Peninsula_01', 914: 'W_Rocks_03', 915: 'E_Rocks_01',
}

// Each value takes 3 bits, as alpha 245 to 252. 16 opaque pixels end the message.
function hiddenText(data: Picture['data']): string | undefined {
  let text = ''
  let code = 0
  let bits = 0
  for (let i = 3; i < data.length; i += 4) {
    let end = true
    for (let j = 0; j < 16 && end; j++) end = data[i + j * 4] === 255
    if (end) break
    const value = data[i] - 245
    if (value < 0 || value > 7) return undefined
    code += value << bits
    bits += 3
    if (bits >= 16) {
      text += String.fromCharCode(code & 0xffff)
      bits %= 16
      code = value >> (3 - bits)
    }
  }
  if (code !== 0) text += String.fromCharCode(code & 0xffff)
  return text || undefined
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

// Version 0 keeps points as [x, y] pairs. Old saves name the levels ØoveØ1 to ØoveØ3.
function polygons(value: unknown, version: unknown): Polygons {
  if (!Array.isArray(value) || value.length === 0) return []
  if (version === 0) {
    const paths = (typeof value[0][0] === 'number' ? [value] : value) as number[][][]
    return paths.map((path) => path.flat())
  }
  return (typeof value[0] === 'number' ? [value] : value) as Polygons
}

// Version 0 keeps one record per object, later versions a flat x, y list per `category_type`.
function objects(value: unknown, version: unknown): HappyIslandObject[] {
  if (typeof value !== 'object' || value === null) return []
  if (version === 0) {
    return Object.values(value as Record<string, { type: string; position: [number, number] }>).map(({ type, position: [x, y] }) => ({ type, x, y }))
  }
  return Object.entries(value as Record<string, number[]>).flatMap(([key, list]) => {
    const type = key.slice(key.indexOf('_') + 1)
    return Array.from({ length: list.length >> 1 }, (_, i) => ({ type, x: list[2 * i], y: list[2 * i + 1] }))
  })
}

export function readHappyIsland(picture: Picture): HappyIslandMap | undefined {
  const text = hiddenText(picture.data)
  if (!text) return undefined
  const json = parse(text) ?? parse(decompressFromUTF16(text) ?? '')
  if (typeof json !== 'object' || json === null || !('drawing' in json)) return undefined
  const { drawing, version, edgeTiles, objects: placed } = json as { drawing: Record<string, unknown>; version?: unknown; edgeTiles?: number[]; objects?: unknown }
  if (typeof drawing !== 'object' || drawing === null) return undefined
  const map: HappyIslandMap = { drawing: {}, objects: objects(placed, version) }
  for (const [name, value] of Object.entries(drawing)) map.drawing[name.replace(/^ØoveØ(\d)$/, 'level$1')] = polygons(value, version)
  if (version === 'v2' && Array.isArray(edgeTiles)) map.edgeTiles = edgeTiles
  return map
}

// Even-odd fill of the pixels whose centre is inside the polygons.
function fill(pixels: Uint32Array, width: number, frame: Frame, shapes: Polygons, colour: number): void {
  const top = Math.max(0, Math.floor(frame.y))
  const bottom = Math.min(pixels.length / width, Math.ceil(frame.y + GRID_HEIGHT * frame.pitch))
  const crossings: number[] = []
  for (let py = top; py < bottom; py++) {
    const y = (py + 0.5 - frame.y) / frame.pitch
    crossings.length = 0
    for (const shape of shapes) {
      for (let i = 0; i < shape.length; i += 2) {
        const j = (i + 2) % shape.length
        const [x1, y1, x2, y2] = [shape[i], shape[i + 1], shape[j], shape[j + 1]]
        if (y1 <= y !== y2 <= y) crossings.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1))
      }
    }
    crossings.sort((a, b) => a - b)
    for (let k = 0; k + 1 < crossings.length; k += 2) {
      const from = Math.max(0, Math.ceil(frame.x + crossings[k] * frame.pitch - 0.5))
      const to = Math.min(width, Math.ceil(frame.x + crossings[k + 1] * frame.pitch - 0.5))
      pixels.fill(colour, py * width + from, py * width + Math.max(from, to))
    }
  }
}

function inside(shapes: Polygons, x: number, y: number): boolean {
  let odd = false
  for (const shape of shapes) {
    for (let i = 0; i < shape.length; i += 2) {
      const j = (i + 2) % shape.length
      const [x1, y1, x2, y2] = [shape[i], shape[i + 1], shape[j], shape[j + 1]]
      if (y1 <= y !== y2 <= y && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)) odd = !odd
    }
  }
  return odd
}

function coverPolygon(x: number, y: number, cover: Cover): number[] {
  const corners = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]]
  return (cover === Cover.Full ? corners : corners.filter((_, k) => k !== (cover + 1) % 4)).flat()
}

// The map as a 16:9 screenshot of the game map: the place of the map on it is known.
export function drawHappyIsland(map: HappyIslandMap): { picture: Picture; frame: Frame } {
  const width = 1920
  const height = 1080
  const frame = frameOf(width, height)!
  const pixels = new Uint32Array(width * height)
  // Little-endian RGBA.
  const rgba = (rgb: number) => (0xff000000 | ((rgb & 0xff) << 16) | (rgb & 0xff00) | (rgb >> 16)) >>> 0
  const v2 = map.edgeTiles !== undefined
  // In v1 the map starts as sea, in v2 as ground, its border drawn by the tiles.
  pixels.fill(rgba(v2 ? GRASS[0] : WATER))
  for (const [name, colour] of TERRAIN) fill(pixels, width, frame, map.drawing[name] ?? [], rgba(colour))
  // In v2 the water is drawn over the cliffs. In v1 it is the sea under the land.
  if (v2) fill(pixels, width, frame, map.drawing.water ?? [], rgba(WATER))
  for (const name of Object.keys(PATHS)) fill(pixels, width, frame, map.drawing[name] ?? [], rgba(PATH))
  // Its 7×2 dock: the import reads the pier from its bar.
  const docks = map.objects.filter((o) => o.type === 'dock').map(({ x, y }) => [x, y, x + 7, y, x + 7, y + 2, x, y + 2])
  fill(pixels, width, frame, docks, rgba(PATH))
  if (v2) {
    const parts = { water: [] as Polygons, sand: [] as Polygons, pier: [] as Polygons, rock: [] as Polygons }
    map.edgeTiles!.forEach((index, n) => {
      const piece = COAST_PIECE_DEFS.find((p) => p.name === EDGE_PIECES[index])
      const acre = EDGE_ACRES[n]
      if (!piece || !acre) return
      // The pier of the game is the whole rock of the jetty pieces.
      const pier = piece.category.endsWith('_Pier')
      for (let row = 0; row < ACRE_SIZE; row++) {
        for (let col = 0; col < ACRE_SIZE; col++) {
          const [island, beach, rocks] = [...piece.covers[row].slice(col * 3, col * 3 + 3)].map(Number) as Cover[]
          const at = [acre[0] * ACRE_SIZE + col, acre[1] * ACRE_SIZE + row] as const
          // The island and the shore never share a part of a cell: the sea lies under the rest.
          const sea = island === Cover.None ? Cover.Full : island === Cover.Full ? Cover.None : OPPOSITE_CORNER[island as Corner]
          if (sea) parts.water.push(coverPolygon(...at, sea))
          if (beach) parts.sand.push(coverPolygon(...at, beach))
          if (rocks) parts[pier ? 'pier' : 'rock'].push(coverPolygon(...at, rocks))
        }
      }
    })
    const colours = { water: WATER, sand: SAND, pier: PATH, rock: ROCK }
    for (const kind of Object.keys(parts) as (keyof typeof parts)[]) fill(pixels, width, frame, parts[kind], rgba(colours[kind]))
  }
  return { picture: { width, height, data: new Uint8Array(pixels.buffer) }, frame }
}

// The game map shows one colour for every path: the floor types come from the paths of the map.
const SAMPLE: Record<Shape, [number, number]> = {
  [Shape.Full]: [0.5, 0.5],
  [Shape.NW]: [0.3, 0.3],
  [Shape.NE]: [0.7, 0.3],
  [Shape.SE]: [0.7, 0.7],
  [Shape.SW]: [0.3, 0.7],
}

function setFloorTypes(grid: Grid, map: HappyIslandMap): void {
  const paths = Object.entries(PATHS).filter(([name]) => map.drawing[name]?.length)
  for (let i = 0; i < GRID_WIDTH * GRID_HEIGHT; i++) {
    if (grid.floors[i] === Floor.None) continue
    const [dx, dy] = SAMPLE[grid.floorShapes[i] as Shape]
    const x = (i % GRID_WIDTH) + dx
    const y = Math.floor(i / GRID_WIDTH) + dy
    const path = paths.find(([name]) => inside(map.drawing[name], x, y))
    if (path) grid.floors[i] = path[1]
  }
}

// Its buildings, by type: ours, and the top left of ours from the top left of its box. Its Resident Services box is the
// building, ours the 12×10 plaza around it. Its plain shapes (tents, hut, house, building) are villager houses.
const BUILDINGS: Record<string, [BuildingType, number, number]> = {
  museumIcon: ['museum', 0, 0],
  museumSprite: ['museum', 0, 0],
  nookIcon: ['nookShop', 0, 0],
  nookSprite: ['nookShop', 0, 0],
  ableIcon: ['ableSisters', 0, 0],
  ableSprite: ['ableSisters', 0, 0],
  tentIcon: ['campsite', 0, 0],
  campsiteSprite: ['campsite', 0, 0],
  playerHouseIcon: ['playerHouse', 0, 0],
  playerhouseSprite: ['playerHouse', 0, 0],
  playerTentIcon: ['playerTent', 0, 0],
  tentSprite: ['playerTent', 0, 0],
  townhallIcon: ['residentServices', -3, -2],
  centerIcon: ['residentServices', -3, -2],
  townhallSprite: ['residentServices', -3, 0],
  center: ['residentServices', -5, 2],
  ...Object.fromEntries(
    ['houseIcon', 'house', 'houseSprite', 'hut', 'building', 'tentRound', 'tentTriangle', 'tentTrapezoid'].map((type) => [type, ['villagerHouse', 0, 0]]),
  ),
}
// Its airport is 8×8 (the first one) or 10×6. Ours has the same place in its acre on every island.
const AIRPORTS = ['airport', 'airportIcon', 'airportBlue', 'airportRed', 'airportYellow', 'airportGreen']

const TREES: Record<string, [TreeType, Fruit?]> = {
  tree: ['hardwood'],
  treeAutumn: ['hardwood'],
  treeSakura: ['hardwood'],
  flatTree: ['hardwood'],
  fruit: ['hardwood'],
  treeFruitSprite: ['fruit', 'orange'],
  pine: ['cedar'],
  flatPine: ['cedar'],
  treePineSprite: ['cedar'],
  palm: ['palm'],
  flatPalm: ['palm'],
  treePalmSprite: ['palm'],
  bamboo: ['bamboo'],
  bush: ['bush'],
  flatBush: ['bush'],
}

function treeOf(type: string): Tree | undefined {
  const fruit = /^tree(Apple|Cherry|Orange|Pear|Peach)$/.exec(type)?.[1].toLowerCase()
  if (fruit && fruit in FRUITS) return { type: 'fruit', x: 0, y: 0, fruit: fruit as Fruit }
  if (TREES[type]) {
    const [tree, treeFruit] = TREES[type]
    return treeFruit ? { type: tree, x: 0, y: 0, fruit: treeFruit } : { type: tree, x: 0, y: 0 }
  }
  if (type.startsWith('weed')) return { type: 'weeds', x: 0, y: 0 }
  if (type === 'lilyOfTheValley') return { type: 'flowers', x: 0, y: 0, color: 'white' }
  // Ours have 6 flower colours: the others take the default one.
  const color = /^(cosmos|lily|rose|pansy|tulip|hyacinth|chrysanthemum|poppy)([A-Z]\w*)$/.exec(type)?.[2].toLowerCase()
  if (color === undefined) return undefined
  return { type: 'flowers', x: 0, y: 0, color: color in FLOWER_COLORS ? (color as FlowerColor) : 'pink' }
}

const AXES: Record<string, BridgeAxis> = { Vertical: 'ns', Horizontal: 'ew', TLBR: 'nwse', TRBL: 'nesw' }
const SIDES: Record<string, InclineSide> = { Up: 'n', Right: 'e', Down: 's', Left: 'w' }
const OPPOSITE: Record<InclineSide, InclineSide> = { n: 's', e: 'w', s: 'n', w: 'e' }

// Its bridges and stairs are icons or drawings. The bridge takes the width of its river, the incline climbs its cliff:
// the closest valid spot to its centre, else its own spot, kept out of the rules like any loaded object.
function addInfra(grid: Grid, { type, x, y }: HappyIslandObject): void {
  const bridge = /^bridge(Stone|Wood|Icon)?(Vertical|Horizontal|TLBR|TRBL)(\d)?/.exec(type)
  if (bridge) {
    const axis = AXES[bridge[2]]
    const kind: BridgeType = bridge[1] === 'Stone' ? 'stone' : bridge[1] === 'Wood' ? 'wood' : 'log'
    const straight = axis === 'ns' || axis === 'ew'
    // Its box: the bridge's length along the river for a sized icon, 4 for an old icon, 6 for a drawing.
    const along = bridge[3] ? Number(bridge[3]) : bridge[1] === 'Icon' ? 4 : 6
    const across = straight ? 4 : Math.min(along, 4)
    const [w, h] = straight ? (axis === 'ns' ? [4, along] : [along, 4]) : bridge[3] ? [across, across] : [6, 6]
    grid.bridges.push(findBridge(grid, kind, axis, 'auto', x + w / 2, y + h / 2, undefined, true).bridge)
    return
  }
  const stairs = /^stairs(Stone|Wood|Icon)(Up|Right|Down|Left)$/.exec(type) ?? (type === 'rampSprite' ? [type, 'Stone', 'Right'] : undefined)
  if (!stairs) return
  const kind: InclineType = stairs[1] === 'Stone' ? 'stone' : stairs[1] === 'Wood' ? 'log' : 'natural'
  const side = SIDES[stairs[2]]
  const [w, h] = side === 'n' || side === 's' ? [2, 4] : [4, 2]
  const found = [side, OPPOSITE[side]].map((s) => findIncline(grid, kind, s, x + w / 2, y + h / 2, undefined, true))
  grid.inclines.push((found.find((f) => f.valid) ?? found[0]).incline)
}

function addObjects(grid: Grid, map: HappyIslandMap): void {
  for (const object of map.objects) {
    const { type } = object
    const x = Math.round(object.x)
    const y = Math.round(object.y)
    if (AIRPORTS.includes(type)) {
      const centre = x + (type === 'airport' ? 4 : 5)
      const column = Math.floor((centre - AIRPORT_COLUMN) / ACRE_SIZE) * ACRE_SIZE + AIRPORT_COLUMN
      grid.buildings.push({ type: 'airport', x: column, y: GRID_HEIGHT - AIRPORT_ROWS })
    } else if (BUILDINGS[type]) {
      const [building, dx, dy] = BUILDINGS[type]
      const { width, height } = BUILDING_TYPES[building]
      const [bx, by] = [x + dx, y + dy]
      if (bx >= 0 && by >= 0 && bx + width <= GRID_WIDTH && by + height <= GRID_HEIGHT) grid.buildings.push({ type: building, x: bx, y: by })
    } else {
      const tree = treeOf(type)
      if (!tree) addInfra(grid, object)
      else if (x >= 0 && y >= 0 && x < GRID_WIDTH && y < GRID_HEIGHT && !grid.trees.some((t) => t.x === x && t.y === y)) grid.trees.push({ ...tree, x, y })
    }
  }
}

export function importHappyIsland(map: HappyIslandMap): ImportResult {
  const { picture, frame } = drawHappyIsland(map)
  const result = importScreenshot(picture, frame)
  if (!('grid' in result)) return result
  setFloorTypes(result.grid, map)
  addObjects(result.grid, map)
  return result
}

// An export that lost its hidden map, after a share or a new compression, is read from its pixels. The export draws the
// map at 708.5 dpi, 9.84 px a cell, on a picture of 137×112 cells.
const EXPORT = { width: 1348, height: 1102, x: 108.1, y: 58.6, pitch: 708.5 / 72 }
// Its colours, the game colour each one becomes and the floor of its paths. Its town square, under the
// Resident Services, is a path.
const COLOURS: [number, number, Floor][] = [
  [0x83e1c3, WATER, Floor.None],
  [0xa4f2d8, WATER, Floor.None],
  [0xeee9a9, SAND, Floor.None],
  [0x737a89, ROCK, Floor.None],
  [0x347941, GRASS[0], Floor.None],
  [0x35a043, GRASS[1], Floor.None],
  [0x4ac34e, GRASS[2], Floor.None],
  [0xd5ac71, PATH, Floor.Dirt],
  [0xe2aa78, PATH, Floor.Dirt],
  [0xf9df96, PATH, Floor.Sand],
  [0x999a8c, PATH, Floor.Stone],
  [0xe38f68, PATH, Floor.Brick],
  [0xa9926e, PATH, Floor.None],
]
// Farther than this squared distance from every colour, a pixel is a drawing or a line: it reads as nothing.
const MAX_DISTANCE = 1200
// Its grid lines can lay a white veil over the map, searched from 0 to 30 %.
const VEILS = Array.from({ length: 16 }, (_, i) => i * 0.02)
const MIN_SHARE = 0.6

const veiled = (rgb: number, veil: number) => [16, 8, 0].map((shift) => ((rgb >> shift) & 0xff) * (1 - veil) + 255 * veil)

function nearest(palette: number[][], r: number, g: number, b: number): [number, number] {
  let best = -1
  let bestDistance = MAX_DISTANCE
  palette.forEach(([pr, pg, pb], i) => {
    const d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2
    if (d < bestDistance) [best, bestDistance] = [i, d]
  })
  return [best, bestDistance]
}

function mapArea({ width, height, data }: Picture, frame: Frame) {
  return {
    left: Math.max(0, Math.floor(frame.x)),
    top: Math.max(0, Math.floor(frame.y)),
    right: Math.min(width, Math.ceil(frame.x + GRID_WIDTH * frame.pitch)),
    bottom: Math.min(height, Math.ceil(frame.y + GRID_HEIGHT * frame.pitch)),
    rgb: (x: number, y: number) => [0, 1, 2].map((c) => data[(y * width + x) * 4 + c]) as [number, number, number],
  }
}

// `game`: the share of the map closer to the game colours than to the export colours, under the same veil.
function matchVeil(picture: Picture, frame: Frame): { veil: number; share: number; game: number } {
  const { left, top, right, bottom, rgb } = mapArea(picture, frame)
  let best = { veil: 0, score: Infinity, share: 0, game: 0 }
  for (const veil of VEILS) {
    const palette = COLOURS.map(([colour]) => veiled(colour, veil))
    const gamePalette = PALETTE.map(([, colour]) => veiled(colour, veil))
    let score = 0
    let matched = 0
    let game = 0
    let count = 0
    for (let y = top; y < bottom; y += 5) {
      for (let x = left; x < right; x += 5) {
        const [i, distance] = nearest(palette, ...rgb(x, y))
        score += distance
        count++
        if (i < 0) continue
        matched++
        if (nearest(gamePalette, ...rgb(x, y))[1] < distance) game++
      }
    }
    if (score < best.score) best = { veil, score, share: matched / count, game: game / count }
  }
  return best
}

function repaint(picture: Picture, frame: Frame, veil: number): { picture: Picture; floors: Uint8Array } {
  const { width, height } = picture
  const { left, top, right, bottom, rgb } = mapArea(picture, frame)
  const palette = COLOURS.map(([colour]) => veiled(colour, veil))
  const pixels = new Uint32Array(width * height).fill(0xff000000)
  const floors = new Uint8Array(width * height)
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const [i] = nearest(palette, ...rgb(x, y))
      if (i < 0) continue
      const [, colour, floor] = COLOURS[i]
      pixels[y * width + x] = (0xff000000 | ((colour & 0xff) << 16) | (colour & 0xff00) | (colour >> 16)) >>> 0
      floors[y * width + x] = floor
    }
  }
  return { picture: { width, height, data: new Uint8Array(pixels.buffer) }, floors }
}

function setPixelFloors(grid: Grid, floors: Uint8Array, width: number, frame: Frame): void {
  for (let i = 0; i < GRID_WIDTH * GRID_HEIGHT; i++) {
    if (grid.floors[i] === Floor.None) continue
    const counts = new Map<number, number>()
    const x0 = frame.x + (i % GRID_WIDTH) * frame.pitch
    const y0 = frame.y + Math.floor(i / GRID_WIDTH) * frame.pitch
    for (let y = Math.ceil(y0); y < y0 + frame.pitch; y++) {
      for (let x = Math.ceil(x0); x < x0 + frame.pitch; x++) {
        const floor = floors[y * width + x]
        if (floor) counts.set(floor, (counts.get(floor) ?? 0) + 1)
      }
    }
    const [floor] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? []
    if (floor) grid.floors[i] = floor
  }
}

// The place of the map on an export, at any size, or on a cropped copy, and the veil of its grid. Undefined for a
// picture of other colours: the exports seen match on 91 and 93 % of their map, a white picture on 0 %, noise on 10 %.
export function happyMatch(picture: Picture): { frame: Frame; veil: number } | undefined {
  if (frameOf(picture.width, picture.height)) return undefined
  const k = picture.width / EXPORT.width
  const frame = Math.abs(picture.width / picture.height - EXPORT.width / EXPORT.height) > 0.02
    ? detectFrame(picture)
    : alignFrame(picture, { x: EXPORT.x * k, y: EXPORT.y * k, pitch: EXPORT.pitch * k })
  if (!frame) return undefined
  const { veil, share, game } = matchVeil(picture, frame)
  return share >= MIN_SHARE && game < share / 2 ? { frame, veil } : undefined
}

// Terrain and paths only: its drawings of objects are not read.
export function importHappyPicture(picture: Picture): ImportResult | undefined {
  const match = happyMatch(picture)
  if (!match) return undefined
  const { frame } = match
  const { picture: game, floors } = repaint(picture, frame, match.veil)
  const result = importScreenshot(game, frame)
  if ('grid' in result) setPixelFloors(result.grid, floors, picture.width, frame)
  return result
}
