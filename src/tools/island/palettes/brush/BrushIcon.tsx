import { brushOutline } from '@/tools/island/render/drawGrid'
import type { Brush } from '@/tools/island/terrain/brush'
import { Shape } from '@/tools/island/terrain/grid'

const MAX_SIZE = 26
const MAX_CELL = 6
const GAP = 1

type Props = {
  brush: Brush
}

/**
 * Cells drawn on whole pixels so the gaps stay sharp. Small brushes keep their true proportions;
 * a brush too big for 2px cells shows only its outline.
 */
export function BrushIcon({ brush }: Props) {
  const n = brush.size
  const cell = Math.min(MAX_CELL, Math.floor((MAX_SIZE + GAP) / n) - GAP)

  if (cell < 2) {
    return (
      <svg className="brush-icon" width={24} height={24} viewBox={`0 0 ${n} ${n}`} aria-hidden="true">
        <polygon points={brushOutline(brush).flat().join(' ')} />
      </svg>
    )
  }

  const step = cell + GAP
  const min = -Math.floor(n / 2)
  const span = n * step - GAP
  // An even box keeps the cells on whole pixels inside the even-sized button.
  const box = span + (span % 2)

  return (
    <svg className="brush-icon" width={box} height={box} viewBox={`0 0 ${box} ${box}`} aria-hidden="true">
      {brush.cells.map(({ dx, dy, corner }) => {
        const x0 = (dx - min) * step
        const y0 = (dy - min) * step
        if (corner === null) {
          return <rect key={`${dx},${dy}`} x={x0} y={y0} width={cell} height={cell} shapeRendering="crispEdges" />
        }
        const east = corner === Shape.NE || corner === Shape.SE
        const south = corner === Shape.SE || corner === Shape.SW
        const kx = east ? x0 + cell : x0
        const ky = south ? y0 + cell : y0
        const ox = east ? x0 : x0 + cell
        const oy = south ? y0 : y0 + cell
        return <polygon key={`${dx},${dy}`} points={`${kx},${ky} ${kx},${oy} ${ox},${ky}`} />
      })}
    </svg>
  )
}
