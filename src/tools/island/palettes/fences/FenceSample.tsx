import { FENCE_FREE_END, FENCE_LINE_WIDTH, FENCE_OUTLINE_COLOR, FENCE_OUTLINE_WIDTH } from '@/tools/island/render/drawFences'
import { FENCE_MATERIALS, type FenceAxis, type FenceMaterial } from '@/tools/island/terrain/fences'
import './FenceSample.css'

// A lone fence in one cell, as on the map.
export function FenceSample({ material, axis = 'h' }: { material: FenceMaterial; axis?: FenceAxis }) {
  const [a, b] = [0.5 - FENCE_FREE_END, 0.5 + FENCE_FREE_END]
  const [x1, y1, x2, y2] = axis === 'h' ? [a, 0.5, b, 0.5] : [0.5, a, 0.5, b]
  return (
    <svg className="fence-sample" viewBox="0 0 1 1" aria-hidden="true">
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={FENCE_OUTLINE_COLOR} strokeWidth={FENCE_OUTLINE_WIDTH} />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={FENCE_MATERIALS[material].color} strokeWidth={FENCE_LINE_WIDTH} />
    </svg>
  )
}
