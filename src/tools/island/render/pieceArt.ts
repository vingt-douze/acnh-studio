import { ACRE_SIZE } from '@/tools/island/terrain/grid'
import { BUILDING_REFUSED_FILL, LEVEL_COLORS, OCEAN_COLOR, SHORE_COLORS, WATER_COLORS } from './levelColors'
import { coastTemplateArt } from './coastTemplateArt'
import type { CoastTemplatePlacement } from '@/tools/island/terrain/coastTemplates'

export function drawCoastTemplatePreview(ctx: CanvasRenderingContext2D, placement: CoastTemplatePlacement, s: number, valid: boolean): void {
  for (const { piece, ax, ay } of placement) {
    const [x, y] = [ax * ACRE_SIZE, ay * ACRE_SIZE]
    drawCoastPreview(ctx, s, valid, [x, y, ACRE_SIZE, ACRE_SIZE], [x, y], coastTemplateArt(piece))
  }
}

function drawCoastPreview(ctx: CanvasRenderingContext2D, s: number, valid: boolean, [x0, y0, w, h]: [number, number, number, number], [ax, ay]: [number, number], template: ReturnType<typeof coastTemplateArt>): void {
  ctx.save()
  ctx.globalAlpha = valid ? 0.8 : 0.55
  if (!valid) {
    ctx.fillStyle = BUILDING_REFUSED_FILL
    ctx.fillRect(x0 * s, y0 * s, w * s, h * s)
  } else {
    ctx.beginPath()
    ctx.rect(x0 * s, y0 * s, w * s, h * s)
    ctx.clip()
    ctx.fillStyle = LEVEL_COLORS[0]
    ctx.fillRect(x0 * s, y0 * s, w * s, h * s)
    // The templates are in acre cells, from the top-left corner of the acre.
    ctx.setTransform(ctx.getTransform().translate(ax * s, ay * s).scale(s, s))
    const layers: [string | undefined, string][] = [[template.ocean, OCEAN_COLOR], [template.beach, SHORE_COLORS.beach], [template.rocks, SHORE_COLORS.rocks], [template.slope, SHORE_COLORS.rockSlope], [template.tall, SHORE_COLORS.tallRocks], [template.river, WATER_COLORS[0]]]
    for (const [d, color] of layers) {
      if (!d) continue
      ctx.fillStyle = color
      ctx.fill(new Path2D(d))
    }
  }
  ctx.restore()
  ctx.lineWidth = 1
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)'
  ctx.strokeRect(x0 * s, y0 * s, w * s, h * s)
}
