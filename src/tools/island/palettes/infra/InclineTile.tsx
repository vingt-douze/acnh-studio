import { useEffect, useRef } from 'react'
import { drawInclineTile, loadInclineArt } from '@/tools/island/render/inclineArt'
import type { InclineType } from '@/tools/island/terrain/infrastructure'

const TILE_HEIGHT = 48

export function InclineTile({ type }: { type: InclineType }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let live = true
    loadInclineArt().then(() => {
      if (live && ref.current) drawInclineTile(ref.current, type, TILE_HEIGHT)
    })
    return () => {
      live = false
    }
  }, [type])
  return <canvas ref={ref} className="bridge-art" style={{ height: TILE_HEIGHT }} />
}
