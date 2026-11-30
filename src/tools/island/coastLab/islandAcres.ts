import type { GameCoast } from '@/tools/island/import/gamePieces'
import { COAST_SLOTS } from '@/tools/island/terrain/coastCatalog'
import { ACRE_SIZE, type Grid } from '@/tools/island/terrain/grid'

export function islandAcres(grid: Grid, coast: GameCoast): Map<string, [number, number]> {
  const acres = new Map<string, [number, number]>()
  const slots = coast.pieces
  const own = new Map<string, string>([
    ...grid.mouths.filter((m) => m.variant).map((m): [string, string] => [m.side === 'S' ? `${m.acre},5` : `${m.side === 'W' ? 0 : 6},${m.acre}`, `${m.variant![0]}River${m.variant!.slice(1)}`]),
    ...grid.coastPieces.map((p): [string, string] => [p.side === 'N' ? `${p.acre},0` : `${p.side === 'W' ? 0 : 6},${p.acre}`, `${p.side === 'N' ? 'N_SecretBeach' : `${p.side}_Peninsula`}_0${p.variant}`]),
  ])
  for (const [slot, [ax, ay]] of Object.entries(COAST_SLOTS)) {
    const name = own.get(`${ax},${ay}`) ?? slots[slot as keyof typeof slots].name
    if (!acres.has(name)) acres.set(name, [ax * ACRE_SIZE, ay * ACRE_SIZE])
  }
  return acres
}
