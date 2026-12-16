import { useId } from 'react'
import { FENCE_SHADOW_COLOR, loneFenceArt } from '@/tools/island/render/drawFences'
import { wallStonesSwatch } from '@/tools/island/render/floorPatterns'
import type { FenceAxis, FenceMaterial } from '@/tools/island/terrain/fences'
import './FenceSample.css'

export function FenceSample({ material, axis = 'h' }: { material: FenceMaterial; axis?: FenceAxis }) {
  const id = useId()
  const art = loneFenceArt(material, axis)
  // A front view overflows its cell: the square frames the whole drawing.
  const boxes = [...art.rects, ...art.shadows]
  const [x0, y0] = [Math.min(...boxes.map(([x]) => x)), Math.min(...boxes.map(([, y]) => y))]
  const [x1, y1] = [Math.max(...boxes.map(([x, , w]) => x + w)), Math.max(...boxes.map(([, y, , h]) => y + h))]
  const size = Math.max(x1 - x0, y1 - y0)
  const viewBox = [(x0 + x1 - size) / 2, (y0 + y1 - size) / 2, size, size].join(' ')
  return (
    <svg className="fence-sample" viewBox={viewBox} aria-hidden="true">
      {art.rects.some(([, , , , , shape]) => shape === 'stones') && (
        <pattern id={id} patternUnits="userSpaceOnUse" width={2} height={2}>
          <image href={wallStonesSwatch().slice(4, -1)} width={2} height={2} />
        </pattern>
      )}
      {art.shadows.map(([x, y, width, height, r]) => (
        <rect key={`${x} ${y}`} x={x} y={y} width={width} height={height} rx={r} fill={FENCE_SHADOW_COLOR} />
      ))}
      {art.rects.map(([x, y, width, height, color, shape], i) => (
        <g key={i}>
          {typeof shape === 'object' ? (
            <path d={shape.path} fill={color} />
          ) : (
            <rect x={x} y={y} width={width} height={height} rx={shape === 'round' ? width / 2 : undefined} ry={shape === 'round' ? height / 2 : undefined} fill={color} />
          )}
          {shape === 'stones' && <rect x={x} y={y} width={width} height={height} fill={`url(#${id})`} />}
        </g>
      ))}
    </svg>
  )
}
