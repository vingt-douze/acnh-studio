import i18n from '@/i18n/i18n'
import { foamCover, slopeCover, wetCover } from '@/tools/island/terrain/coast'
import { Cover, type Grid, Shape, inBounds } from '@/tools/island/terrain/grid'
import { FLOORS } from '@/tools/island/palettes/floor/floorTypes'

// Coordinates are in cells, including the fraction under the pointer.
export function zoneDescription(grid: Grid, x: number, y: number): string | null {
  const cx = Math.floor(x)
  const cy = Math.floor(y)
  if (!inBounds(grid, cx, cy)) return null
  const i = cy * grid.width + cx
  const dx = x - cx
  const dy = y - cy
  function covers(cover: number): boolean {
    switch (cover) {
      case Cover.Full: return true
      case Cover.NW: return dx + dy <= 1
      case Cover.NE: return dy <= dx
      case Cover.SE: return dx + dy >= 1
      case Cover.SW: return dy >= dx
      default: return false
    }
  }

  if (covers(grid.island[i])) {
    const shape = grid.shapes[i]
    const level = grid.levels[i] - (shape !== Shape.Full && !covers(shape) ? 1 : 0)
    let surface: string = i18n.t('zone.grass')
    if (shape === Shape.Full) {
      if (covers(grid.water[i])) surface = i18n.t('terrain.water')
      else if (grid.floors[i] && (grid.floorShapes[i] === Shape.Full || covers(grid.floorShapes[i]))) {
        surface = i18n.t(FLOORS.find(({ floor }) => floor === grid.floors[i])!.pathKey)
      }
    }
    return i18n.t('zone.surfaceLevel', { surface, level })
  }
  if (covers(grid.rocks[i])) {
    if (covers(grid.tallRocks[i])) return i18n.t('terrain.tallRock')
    if (covers(grid.rockSlopes[i])) return i18n.t('zone.rockSlope')
    return i18n.t('terrain.rock')
  }
  if (covers(grid.beach[i])) {
    if (covers(slopeCover(grid, i))) return i18n.t('zone.beachSlope')
    return covers(wetCover(grid, i)) ? i18n.t('zone.wetSand') : i18n.t('zone.drySand')
  }
  return covers(foamCover(grid, i)) ? i18n.t('zone.foam') : i18n.t('zone.sea')
}
