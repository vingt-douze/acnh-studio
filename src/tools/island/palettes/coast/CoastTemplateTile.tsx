import { LEVEL_COLORS, OCEAN_COLOR, SHORE_COLORS, WATER_COLORS } from '@/tools/island/render/levelColors'
import { coastTemplateArt } from '@/tools/island/render/coastTemplateArt'
import { COAST_PIECE_DEFS, type CoastPieceDef } from '@/tools/island/terrain/coastCatalog'
import { isAirport } from '@/tools/island/terrain/coastTemplates'
import { ACRE_SIZE } from '@/tools/island/terrain/grid'

const AIRPORT = ['S_Airport_L_00', 'S_Airport_R_00'].map((name) => COAST_PIECE_DEFS.find((p) => p.name === name)!)

export function CoastTemplateTile({ piece, className = '' }: { piece: CoastPieceDef; className?: string }) {
  const parts = isAirport(piece) ? AIRPORT : [piece]
  return (
    <svg className={`coast-template-art ${parts.length > 1 ? 'coast-template-art-wide' : ''} ${className}`} viewBox={`0 0 ${ACRE_SIZE * parts.length} ${ACRE_SIZE}`} aria-hidden="true">
      <rect width={ACRE_SIZE * parts.length} height={ACRE_SIZE} fill={LEVEL_COLORS[0]} />
      {parts.map((part, i) => {
        const art = coastTemplateArt(part)
        return (
          <g key={part.name} transform={`translate(${i * ACRE_SIZE} 0)`}>
            <path d={art.ocean} fill={OCEAN_COLOR} />
            <path d={art.beach} fill={SHORE_COLORS.beach} />
            <path d={art.rocks} fill={SHORE_COLORS.rocks} />
            <path d={art.slope} fill={SHORE_COLORS.rockSlope} />
            <path d={art.tall} fill={SHORE_COLORS.tallRocks} />
            <path d={art.river} fill={WATER_COLORS[0]} />
          </g>
        )
      })}
    </svg>
  )
}
