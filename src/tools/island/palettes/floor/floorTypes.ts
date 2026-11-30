import { Floor } from '@/tools/island/terrain/grid'

// In the order of the game menu. `path`: the name in the game. Grass is the eraser.
export const FLOORS = [
  { floor: Floor.Dirt, nameKey: 'floors.dirt.name', pathKey: 'floors.dirt.path' },
  { floor: Floor.Stone, nameKey: 'floors.stone.name', pathKey: 'floors.stone.path' },
  { floor: Floor.Brick, nameKey: 'floors.brick.name', pathKey: 'floors.brick.path' },
  { floor: Floor.DarkDirt, nameKey: 'floors.darkDirt.name', pathKey: 'floors.darkDirt.path' },
  { floor: Floor.ArchedTile, nameKey: 'floors.archedTile.name', pathKey: 'floors.archedTile.path' },
  { floor: Floor.Sand, nameKey: 'floors.sand.name', pathKey: 'floors.sand.path' },
  { floor: Floor.TerraCotta, nameKey: 'floors.terraCotta.name', pathKey: 'floors.terraCotta.path' },
  { floor: Floor.Wood, nameKey: 'floors.wood.name', pathKey: 'floors.wood.path' },
  { floor: Floor.Custom, nameKey: 'floors.custom.name', pathKey: 'floors.custom.path' },
] as const
