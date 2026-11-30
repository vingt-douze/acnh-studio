import { COAST_PIECE_DEFS, type CoastPieceDef } from './coastCatalog'

export const MOUTH_VARIANTS = ['S00', 'S01', 'S02', 'W00', 'W01', 'E00', 'E01'] as const
export type MouthVariant = (typeof MOUTH_VARIANTS)[number]

// The river piece of each variant: S00 is S_River_00.
export const MOUTH_PIECES = Object.fromEntries(
  MOUTH_VARIANTS.map((v) => [v, COAST_PIECE_DEFS.find((p) => p.name === `${v[0]}_River_${v.slice(1)}`)!]),
) as Record<MouthVariant, CoastPieceDef>

export function isMouthVariant(value: unknown): value is MouthVariant {
  return typeof value === 'string' && (MOUTH_VARIANTS as readonly string[]).includes(value)
}
