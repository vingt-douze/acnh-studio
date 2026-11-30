import { Floor } from '@/tools/island/terrain/grid'

// Colours sampled on capture 27, level 3 on acre B2 of capture 28. The other shore colours show in the plan only.
export const LEVEL_COLORS = ['#457c40', '#45a140', '#60c54a', '#6ed84f']
export const SHORE_COLORS = { beach: '#ece6a4', wetSand: '#d9d39a', foam: '#bdd6ae', slope: '#d3dc9c', rocks: '#787e8c', tallRocks: '#666b77', rockSlope: '#9ba0ab' }
// Same as `--water`, so the grid ocean joins the sea around the map.
export const OCEAN_COLOR = '#79d6c2'
export const WATER_COLORS = ['#3b8fb8', '#4aa9cf', '#63c2df', '#8ad8ea']
// Niveau 1: the path icon hues of the game menu. Sol and Niveau 2: OKLab lightness -0.05 and +0.05.
// The arched tile takes the stone colours on purpose.
export const FLOOR_COLORS: Record<Exclude<Floor, typeof Floor.None>, readonly [string, string, string]> = {
  [Floor.Dirt]: ['#cfae7c', '#dfbe8b', '#f0ce9b'],
  [Floor.Stone]: ['#7e8381', '#8d9290', '#9ca19f'],
  [Floor.Brick]: ['#c86b3a', '#d97a4a', '#ea8a59'],
  [Floor.DarkDirt]: ['#8c5a39', '#9c6847', '#ac7755'],
  [Floor.ArchedTile]: ['#7e8381', '#8d9290', '#9ca19f'],
  [Floor.Sand]: ['#dec886', '#efd896', '#ffe8a6'],
  [Floor.TerraCotta]: ['#e2b885', '#f3c895', '#ffd8a5'],
  [Floor.Wood]: ['#7f4a35', '#8e5843', '#9e6651'],
  [Floor.Custom]: ['#a0869c', '#af95ac', '#bfa4bc'],
}

// "Carte du jeu": the game map shows all water and all paths in one colour. Mean colours of capture 27.
export const MAP_WATER_COLOR = '#7ad6c2'
export const MAP_FLOOR_COLOR = '#b8aa71'
export const MAP_WAVE_COLOR = '#55c7b0'
export const MAP_BRIDGE_COLOR = '#81836b'
export const MAP_BRIDGE_RIM_COLOR = '#8f9980'
export const MAP_INCLINE_COLOR = '#f0db9d'
export const MAP_INCLINE_STEP_COLOR = '#ac9862'

export const BUILDING_FILL = '#c9a77c'
export const BUILDING_STROKE = '#7a5c3e'
export const BUILDING_REFUSED_FILL = '#e0574f'
// Lighter than `--accent`, to show on the grass.
export const BUILDING_HOVER_STROKE = '#19c3b4'
export const BUILDING_SELECTED_STROKE = '#75e8db'
