import { useLayoutEffect, useRef } from 'react'
import { drawThumbnail } from '@/tools/island/render/islandThumbnail'
import type { Grid } from '@/tools/island/terrain/grid'

type Props = {
  grid: Grid
  width: number
  // The open island changes in place: a new revision draws it again.
  revision?: number
}

export function IslandThumbnail({ grid, width, revision }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    if (canvas.current) drawThumbnail(canvas.current, grid, width)
  }, [grid, width, revision])
  return <canvas ref={canvas} className="island-thumbnail" style={{ width, aspectRatio: `${grid.width} / ${grid.height}` }} aria-hidden="true" />
}
