import { afterEach, describe, expect, it, vi } from 'vitest'
import { Cover, Floor, GRID_HEIGHT, GRID_WIDTH, type Grid, Shape, Water, createGrid } from '@/tools/island/terrain/grid'
import { layMouth } from '@/tools/island/terrain/mouths'
import { createIsland, deleteIsland, duplicateIsland, islandFile, type IslandFile, listIslands, loadIsland, loadStartIsland, parseIsland, renameIsland, saveCurrentIsland, saveIsland } from './islandApi'
import { getItem, setItem } from './store'

const at = (x: number, y: number) => y * GRID_WIDTH + x

const ID = 'test'
const INFO = { name: 'Bonbon', createdAt: 1 }

function stubApi(initial?: object) {
  const files = new Map<string, string | Blob>()
  if (initial !== undefined) files.set(`island:${ID}`, JSON.stringify(initial))
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const key = url.replace(/^\/api\/store\/?/, '')
    if (key === '') return Response.json([...files.keys()])
    if (init?.method === 'POST') {
      const change = JSON.parse(init.body as string)
      const raw = files.get(key)
      const current = raw === undefined ? undefined : JSON.parse(raw as string)
      if ((current ? current.revision : null) !== change.expected) return new Response(null, { status: 409 })
      if (change.value) files.set(key, JSON.stringify(change.value))
      else files.delete(key)
      const reference = key.replace(/^island:/, 'overlay:')
      if (!change.value || change.overlay === null) files.delete(reference)
      else if (change.overlay !== undefined) files.set(reference, new Blob([Uint8Array.from(atob(change.overlay), (char) => char.charCodeAt(0))]))
      return new Response(null, { status: 204 })
    }
    if (init?.method === 'PUT') files.set(key, init.body as string | Blob)
    if (init?.method === 'DELETE') files.delete(key)
    if (init?.method) return new Response(null, { status: 204 })
    const body = files.get(key)
    if (body === undefined) return new Response(null, { status: 404 })
    return new Response(body, { headers: { 'Content-Type': body instanceof Blob ? 'image/png' : 'application/json' } })
  })
  return files
}

async function seedIsland(id: string, grid: Grid, info: typeof INFO) {
  await setItem(`island:${id}`, { ...islandFile(createGrid(), info), revision: 1 })
  return saveIsland(id, grid, info, 1)
}

const save = (grid: Grid) => seedIsland(ID, grid, INFO)
const load = async () => (await loadIsland(ID))!.grid

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('islandApi', () => {
  it('rejects an old revision instead of overwriting another tab’s changes', async () => {
    stubApi()
    await setItem('island:a', { ...islandFile(createGrid(), INFO), revision: 1 })
    await saveIsland('a', createGrid(), { ...INFO, name: 'Latest' }, 1)
    await expect(saveIsland('a', createGrid(), { ...INFO, name: 'Stale' }, 1)).rejects.toThrow()
    expect((await loadIsland('a'))!.name).toBe('Latest')
  })

  it('accepts only one of two simultaneous saves of the same revision', async () => {
    stubApi()
    await setItem('island:a', { ...islandFile(createGrid(), INFO), revision: 1 })
    const results = await Promise.allSettled([
      saveIsland('a', createGrid(), INFO, 1),
      saveIsland('a', createGrid(), INFO, 1),
    ])
    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected'])
  })

  it('does not let a late save bring a deleted island back', async () => {
    stubApi()
    await setItem('island:a', { ...islandFile(createGrid(), INFO), revision: 1 })
    await deleteIsland('a')
    await expect(saveIsland('a', createGrid(), INFO, 1)).rejects.toThrow()
    expect(await loadIsland('a')).toBeUndefined()
  })

  it('keeps the name and the creation date inside the file of the island', async () => {
    const files = stubApi()
    await save(createGrid())
    const file = JSON.parse(files.get(`island:${ID}`) as string)
    expect(file).toMatchObject({ version: 1, ...INFO })
    expect(file).not.toHaveProperty('width')
    expect(file).not.toHaveProperty('height')
    expect(await loadIsland(ID)).toMatchObject({ id: ID, ...INFO })
    expect(await load()).toMatchObject({ width: GRID_WIDTH, height: GRID_HEIGHT })
    expect(await loadIsland('other')).toBeUndefined()
  })

  it('uses the format dimensions and ignores extra dimension properties in JSON', () => {
    const file = { ...islandFile(createGrid()), width: 1, height: 2 }
    expect(parseIsland(JSON.parse(JSON.stringify(file)))).toMatchObject({ width: GRID_WIDTH, height: GRID_HEIGHT })
    file.levels.length = 2
    expect(() => parseIsland(JSON.parse(JSON.stringify(file)))).toThrow('Invalid island layer levels')
  })

  it('lists the islands from their keys, oldest first, without the screenshots', async () => {
    stubApi()
    await seedIsland('b', createGrid(), { name: 'B', createdAt: 2 })
    await seedIsland('a', createGrid(), { name: 'A', createdAt: 1 })
    await setItem('overlay:a', new Blob([new Uint8Array([0x89])]))
    expect((await listIslands()).map((island) => island.id)).toEqual(['a', 'b'])
  })

  it('opens the island of the last visit, else the oldest one', async () => {
    stubApi()
    expect(await loadStartIsland()).toBeUndefined()
    await seedIsland('b', createGrid(), { name: 'B', createdAt: 2 })
    await seedIsland('a', createGrid(), { name: 'A', createdAt: 1 })
    expect((await loadStartIsland())?.id).toBe('a')
    await saveCurrentIsland('b')
    expect((await loadStartIsland())?.id).toBe('b')
    await deleteIsland('b')
    expect((await loadStartIsland())?.id).toBe('a')
  })

  it('opens the island of this tab first, if it still exists', async () => {
    stubApi()
    await seedIsland('a', createGrid(), { name: 'A', createdAt: 1 })
    await seedIsland('b', createGrid(), { name: 'B', createdAt: 2 })
    await saveCurrentIsland('a')
    expect((await loadStartIsland('b'))?.id).toBe('b')
    expect((await loadStartIsland('gone'))?.id).toBe('a')
  })

  it('creates an island of sea with its name, saved at once, under the start window', async () => {
    stubApi()
    const island = await createIsland('Neuve')
    const loaded = await loadIsland(island.id)
    expect(loaded).toMatchObject({ id: island.id, name: 'Neuve', createdAt: island.createdAt, welcome: true })
    expect(loaded!.grid.island.every((c) => c === Cover.None)).toBe(true)
  })

  it('keeps the coast guide of a new island', async () => {
    stubApi()
    const grid = createGrid()
    grid.coastGuide = { S1: 'S_Airport_L_00', W2: 'nothing', X: 'W_Rocks_00' } as never
    await seedIsland('a', grid, { name: 'A', createdAt: 1 })
    expect((await loadIsland('a'))!.grid.coastGuide).toEqual({ S1: 'S_Airport_L_00' })
  })

  it('duplicates an island with its screenshot, under a new id', async () => {
    stubApi()
    const grid = createGrid()
    grid.levels[at(5, 5)] = 1
    await seedIsland('a', grid, { name: 'A', createdAt: 1 })
    await setItem('overlay:a', new Blob([new Uint8Array([0x89])]))
    await duplicateIsland('a', grid, 'A (copie)')
    const [original, copy] = await listIslands()
    expect(original.id).toBe('a')
    expect(copy).toMatchObject({ name: 'A (copie)' })
    expect(copy.grid.levels[at(5, 5)]).toBe(1)
    expect(await getItem(`overlay:${copy.id}`)).toBeInstanceOf(Blob)
  })

  it('renames an island and keeps its grid and creation date', async () => {
    stubApi()
    const grid = createGrid()
    grid.levels[at(5, 5)] = 1
    await seedIsland('a', grid, { name: 'A', createdAt: 1 })
    await renameIsland('a', 'Bonbon')
    const island = await loadIsland('a')
    expect(island).toMatchObject({ name: 'Bonbon', createdAt: 1 })
    expect(island!.grid.levels[at(5, 5)]).toBe(1)
    await renameIsland('gone', 'X')
    expect(await loadIsland('gone')).toBeUndefined()
  })

  it('deletes an island with its screenshot, and keeps the others', async () => {
    stubApi()
    await seedIsland('a', createGrid(), INFO)
    await seedIsland('b', createGrid(), INFO)
    await setItem('overlay:a', new Blob([new Uint8Array([0x89])]))
    await deleteIsland('a')
    expect(await getItem('overlay:a')).toBeUndefined()
    expect((await listIslands()).map((island) => island.id)).toEqual(['b'])
  })

  it('restores mouths with and without a bank template', async () => {
    stubApi()
    const grid = createGrid()
    const channel = { side: 'E', acre: 2 } as const
    const shaped = { side: 'S', acre: 3, variant: 'S02' } as const
    for (const mouth of [channel, shaped]) {
      grid.mouths.push(mouth)
      layMouth(grid, mouth)
    }
    await save(grid)
    const loaded = await load()
    expect(loaded.mouths).toEqual([channel, shaped])
    expect(loaded.rocks).toEqual(grid.rocks)
    expect(loaded.water).toEqual(grid.water)
  })

  it('saves and loads the island, the beach and the rocks', async () => {
    stubApi()
    const grid = createGrid()
    // A straight beach west of x 6, with a diagonal step at (6, 5): the shore edge rules keep it as it is.
    for (let y = 5; y < GRID_HEIGHT; y++) {
      for (let x = 0; x <= (y === 5 ? 5 : 6); x++) {
        grid.island[at(x, y)] = Cover.None
        grid.beach[at(x, y)] = Cover.Full
      }
    }
    grid.rocks[at(5, 5)] = Cover.NW
    grid.island[at(6, 5)] = Cover.NE
    grid.beach[at(6, 5)] = Cover.SW
    grid.floors[at(7, 5)] = Floor.Sand
    await save(grid)
    const loaded = await load()
    expect(loaded.island).toEqual(grid.island)
    expect(loaded.beach).toEqual(grid.beach)
    expect(loaded.rocks).toEqual(grid.rocks)
    expect(loaded.floors[at(7, 5)]).toBe(Floor.Sand)
  })

  it.each([undefined, 0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14])('rejects unsupported format version %s', (version) => {
    const file = { ...islandFile(createGrid()), version } as IslandFile
    expect(() => parseIsland(file)).toThrow('Unexpected island version')
  })

  it('rejects the former version 1 without the current layers', () => {
    const size = GRID_WIDTH * GRID_HEIGHT
    const file = { version: 1, width: GRID_WIDTH, height: GRID_HEIGHT, levels: Array(size).fill(0), shapes: Array(size).fill(0) }
    expect(() => parseIsland(JSON.parse(JSON.stringify(file)))).toThrow('Invalid island layer water')
  })

  it('rejects truncated layers and missing object lists', () => {
    const file = islandFile(createGrid())
    expect(() => parseIsland({ ...file, rocks: [Cover.Full] })).toThrow('Invalid island layer rocks')
    expect(() => parseIsland(JSON.parse(JSON.stringify({ ...file, buildings: undefined })))).toThrow('Invalid island objects buildings')
  })

  it('defaults invalid shore cells on load', async () => {
    const file = islandFile(createGrid())
    file.island[0] = Cover.None
    file.island[1] = 99
    file.beach[0] = Cover.Full
    file.beach[1] = 99
    stubApi(file)
    const loaded = await load()
    expect([...loaded.island.slice(0, 3)]).toEqual([Cover.None, Cover.Full, Cover.Full])
    expect([...loaded.beach.slice(0, 3)]).toEqual([Cover.Full, Cover.None, Cover.None])
    expect(loaded.rocks).toEqual(new Uint8Array(GRID_WIDTH * GRID_HEIGHT))
  })

  it('preserves rock triangles in format 1', () => {
    const grid = createGrid()
    grid.island.fill(Cover.None)
    grid.rocks[at(5, 5)] = Cover.Full
    grid.tallRocks[at(5, 5)] = Cover.NW
    grid.rockSlopes[at(5, 5)] = Cover.SE
    grid.rocks[at(6, 5)] = Cover.NE
    grid.tallRocks[at(6, 5)] = Cover.NE
    const loaded = parseIsland(JSON.parse(JSON.stringify(islandFile(grid))))
    expect(loaded.rocks).toEqual(grid.rocks)
    expect(loaded.tallRocks).toEqual(grid.tallRocks)
    expect(loaded.rockSlopes).toEqual(grid.rockSlopes)
  })

  it('saves and loads the water', async () => {
    stubApi()
    const grid = createGrid()
    grid.water[at(5, 5)] = Water.Full
    await save(grid)
    const loaded = await load()
    expect(loaded.water).toEqual(grid.water)
  })

  it('saves and loads the floors', async () => {
    stubApi()
    const grid = createGrid()
    grid.floors[at(5, 5)] = Floor.Dirt
    grid.floors[at(6, 5)] = Floor.Wood
    grid.floorShapes[at(6, 5)] = Shape.NE
    grid.floors[at(7, 5)] = Floor.Custom
    grid.floors[at(8, 5)] = Floor.ArchedTile
    await save(grid)
    const loaded = await load()
    expect(loaded.floors).toEqual(grid.floors)
    expect(loaded.floorShapes).toEqual(grid.floorShapes)
  })

  it('saves and loads the buildings, and drops broken ones', async () => {
    stubApi()
    const grid = createGrid()
    grid.buildings = [{ type: 'nookShop', x: 40, y: 20 }]
    await save(grid)
    const loaded = await load()
    expect(loaded.buildings).toEqual(grid.buildings)

    stubApi({
      ...islandFile(createGrid()),
      buildings: [{ type: 'castle', x: 40, y: 20 }, { type: 'toString', x: 40, y: 20 }, { type: 'museum', x: '40', y: 20 }, null],
    })
    expect((await load()).buildings).toEqual([])
  })

  it('saves and loads the fruit, the flower colour and the vegetable, and drops unknown ones', async () => {
    stubApi()
    const grid = createGrid()
    grid.trees = [
      { type: 'fruit', x: 10, y: 10, fruit: 'orange' },
      { type: 'fruit', x: 20, y: 10 },
      { type: 'flowers', x: 30, y: 10, color: 'white' },
      { type: 'crops', x: 40, y: 10, crop: 'pumpkin' },
    ]
    await save(grid)
    expect((await load()).trees).toEqual(grid.trees)

    stubApi({
      ...islandFile(createGrid()),
      trees: [
        { type: 'fruit', x: 10, y: 10, fruit: 'banana' },
        { type: 'flowers', x: 20, y: 10, color: 'blue' },
        { type: 'crops', x: 30, y: 10, crop: 'onion' },
      ],
    })
    expect((await load()).trees).toEqual([])
  })

  it('saves and loads the fences, and drops broken ones', async () => {
    stubApi()
    const grid = createGrid()
    grid.fences = [{ x: 12, y: 30, axis: 'v', material: 'hedge' }]
    await save(grid)
    expect((await load()).fences).toEqual(grid.fences)

    stubApi({
      ...islandFile(createGrid()),
      fences: [
        { x: 1, y: 2, axis: 'h', material: 'stone' },
        { x: 1, y: 2, axis: 'v', material: 'corral' },
        { x: -1, y: 2, axis: 'h', material: 'stone' },
        { x: 3, y: 2, axis: 'd', material: 'stone' },
        { x: 4, y: 2, axis: 'h', material: 'toString' },
        { x: 5.5, y: 2, axis: 'h', material: 'stone' },
        null,
      ],
    })
    expect((await load()).fences).toEqual([{ x: 1, y: 2, axis: 'h', material: 'stone' }])

    const { fences: _, ...older } = islandFile(createGrid())
    stubApi(older)
    expect((await load()).fences).toEqual([])
  })

  it('saves and loads the texts, and drops broken ones', async () => {
    stubApi()
    const grid = createGrid()
    grid.texts = [{ x: 12.5, y: 30.125, text: 'Plage', size: 'large' }]
    await save(grid)
    expect((await load()).texts).toEqual(grid.texts)

    stubApi({
      ...islandFile(createGrid()),
      texts: [
        { x: -4, y: 10.03, text: '  Port  ', size: 'small' },
        { x: 10, y: 10, text: '   ', size: 'small' },
        { x: 10, y: 10, text: 'A', size: 'huge' },
        { x: 10, y: 10, text: 'A', size: 'toString' },
        { x: '10', y: 10, text: 'A', size: 'small' },
        null,
      ],
    })
    expect((await load()).texts).toEqual([{ x: 0, y: 10, text: 'Port', size: 'small' }])

    const { texts: _, ...older } = islandFile(createGrid())
    stubApi(older)
    expect((await load()).texts).toEqual([])
  })

  it('saves and loads the bridges and the inclines, and drops broken ones', async () => {
    stubApi()
    const grid = createGrid()
    grid.bridges = [{ type: 'stone', axis: 'nwse', length: 4, u: 30, v: 2 }]
    grid.inclines = [{ type: 'natural', side: 'e', x: 12, y: 40 }]
    await save(grid)
    let loaded = await load()
    expect(loaded.bridges).toEqual(grid.bridges)
    expect(loaded.inclines).toEqual(grid.inclines)

    stubApi({
      ...islandFile(createGrid()),
      bridges: [{ type: 'stone', axis: 'up', length: 4, u: 0, v: 0 }, { type: 'toString', axis: 'nwse', length: 4, u: 30, v: 2 }, null],
      inclines: [{ type: 'natural', side: 'n', x: 1.5, y: 0 }, { type: 'constructor', side: 'e', x: 12, y: 40 }],
    })
    loaded = await load()
    expect(loaded.bridges).toEqual([])
    expect(loaded.inclines).toEqual([])
  })

  it('removes saved floors that the rules forbid', async () => {
    stubApi()
    const grid = createGrid()
    grid.water[at(5, 5)] = Water.Full
    grid.floors[at(5, 5)] = Floor.Stone
    await save(grid)
    const loaded = await load()
    expect(loaded.water[at(5, 5)]).toBe(Water.Full)
    expect(loaded.floors[at(5, 5)]).toBe(Floor.None)
  })

  it('dries saved water that the rules forbid', async () => {
    stubApi()
    const grid = createGrid()
    for (let y = 4; y <= 6; y++) for (let x = 4; x <= 6; x++) grid.levels[at(x, y)] = 3
    for (let y = 3; y <= 7; y++) for (let x = 3; x <= 7; x++) grid.levels[at(x, y)] ||= 2
    for (let y = 2; y <= 8; y++) for (let x = 2; x <= 8; x++) grid.levels[at(x, y)] ||= 1
    grid.water[at(5, 5)] = Water.Full
    await save(grid)
    const loaded = await load()
    expect(loaded.levels[at(5, 5)]).toBe(3)
    expect(loaded.water[at(5, 5)]).toBe(Water.Dry)
  })
})
