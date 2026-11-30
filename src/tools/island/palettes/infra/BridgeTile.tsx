import { useEffect, useRef } from 'react'
import { drawBridgeTile, loadBridgeArt } from '@/tools/island/render/bridgeArt'
import type { BridgeType } from '@/tools/island/terrain/infrastructure'

const TILE_HEIGHT = 48

export function BridgeTile({ type }: { type: BridgeType }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let live = true
    loadBridgeArt().then(() => {
      if (live && ref.current) drawBridgeTile(ref.current, type, TILE_HEIGHT)
    })
    return () => {
      live = false
    }
  }, [type])
  return <canvas ref={ref} className="bridge-art" style={{ height: TILE_HEIGHT }} />
}
