import { type PointerEvent, type Ref, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { drawGrid } from '@/tools/island/render/drawGrid'
import { OCEAN_COLOR } from '@/tools/island/render/levelColors'
import type { Grid } from '@/tools/island/terrain/grid'
import type { View } from '@/tools/island/canvas/IslandCanvas/IslandCanvas'
import './Minimap.css'

export type MinimapHandle = { show: (view: View, width: number, height: number) => void }

type Props = {
  ref: Ref<MinimapHandle>
  grid: Grid
  // The open island changes in place: a new revision draws it again.
  revision: number
  onMove: (x: number, y: number) => void
}

const OCEAN = 2

export function Minimap({ ref, grid, revision, onMove }: Props) {
  const { t } = useTranslation()
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [shown, setShown] = useState<{ view: View; width: number; height: number } | null>(null)

  useImperativeHandle(ref, () => ({ show: (view, width, height) => setShown({ view, width, height }) }), [])

  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight })
    // Measured and drawn before the first paint, like the map.
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const cell = Math.min(size.width / (grid.width + 2 * OCEAN), size.height / (grid.height + 2 * OCEAN))
  const left = (size.width - grid.width * cell) / 2
  const top = (size.height - grid.height * cell) / 2

  useLayoutEffect(() => {
    const element = canvas.current
    const ctx = element?.getContext('2d')
    if (!element || !ctx || !cell) return
    const dpr = window.devicePixelRatio
    element.width = Math.round(size.width * dpr)
    element.height = Math.round(size.height * dpr)
    ctx.fillStyle = OCEAN_COLOR
    ctx.fillRect(0, 0, element.width, element.height)
    ctx.setTransform(dpr, 0, 0, dpr, dpr * left, dpr * top)
    drawGrid(ctx, grid, cell, { cells: false, acres: false }, 'map', undefined)
  }, [grid, revision, size, cell, left, top])

  function move(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    onMove((e.clientX - rect.left - left) / cell, (e.clientY - rect.top - top) / cell)
  }

  const frame = shown && cell ? frameStyle({
    left: left - (shown.view.x / shown.view.cellSize) * cell,
    top: top - (shown.view.y / shown.view.cellSize) * cell,
    width: (shown.width / shown.view.cellSize) * cell,
    height: (shown.height / shown.view.cellSize) * cell,
  }, size) : undefined

  return (
    <div
      ref={box}
      className="minimap"
      role="img"
      aria-label={t('view.minimap')}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        move(e)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e)
      }}
    >
      <canvas ref={canvas} />
      {frame && <span className="minimap-frame" style={frame} />}
    </div>
  )
}

// The frame fades out as it fills the minimap: a frame around the whole minimap only pales it.
const FADE_START = 0.6
const FADE_END = 0.95

function frameStyle(frame: { left: number; top: number; width: number; height: number }, box: { width: number; height: number }) {
  const shownWidth = Math.min(frame.left + frame.width, box.width) - Math.max(frame.left, 0)
  const shownHeight = Math.min(frame.top + frame.height, box.height) - Math.max(frame.top, 0)
  const filled = Math.min(shownWidth / box.width, shownHeight / box.height)
  return { ...frame, opacity: Math.min(1, Math.max(0, (FADE_END - filled) / (FADE_END - FADE_START))) }
}
