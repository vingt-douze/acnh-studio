import type { CoastPieceDef } from '@/tools/island/terrain/coastCatalog'
import { acreCovers, coverArt, coverPath } from '@/tools/island/terrain/coastPieces'
import { ACRE_SIZE, Cover, within } from '@/tools/island/terrain/grid'
import { inMouthRiver, isMouthSide } from '@/tools/island/terrain/mouths'

const cache = new Map<CoastPieceDef, { ocean: string; beach: string; rocks?: string; tall: string; slope: string; river: string }>()

export function coastTemplateArt(piece: CoastPieceDef) {
  const cached = cache.get(piece)
  if (cached) return cached
  const cells = acreCovers(piece, () => 0, ACRE_SIZE)
  const side = piece.category.split('_')[0]
  const rockPart = (rows: string[]) => coverPath(cells.map((c, i) => within(Number(rows[Math.floor(i / ACRE_SIZE)][i % ACRE_SIZE]) as Cover, c.rocks)))
  const river = coverPath(cells.map((_, i) => piece.category.endsWith('_River') && isMouthSide(side) && inMouthRiver(side, i % ACRE_SIZE, Math.floor(i / ACRE_SIZE)) ? Cover.Full : Cover.None))
  const art = { ...coverArt(cells), tall: rockPart(piece.tall), slope: rockPart(piece.slopes), river }
  cache.set(piece, art)
  return art
}
