import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type Cell, clampCell, zoneText } from '@/tools/island/terrain/zone'
import type { Grid } from '@/tools/island/terrain/grid'
import type { View } from '@/tools/island/canvas/IslandCanvas/IslandCanvas'
import { zoneDescription } from './zoneDescription'
import './ZoneTool.css'

type Props = {
  grid: Grid
  viewport: View
  onCopy: (text: string) => void
}

// Dev tool (key C): drag a zone over the map to copy its coordinates. It covers the map, so the
// map neither draws nor zooms while it is on.
export function ZoneTool({ grid, viewport, onCopy }: Props) {
  const { t } = useTranslation()
  const [zone, setZone] = useState<{ from: Cell; to: Cell } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [cell, setCell] = useState<Cell | null>(null)
  const [pointer, setPointer] = useState<[number, number]>([0, 0])
  const { cellSize, x, y } = viewport

  function cellOf(e: React.PointerEvent): Cell {
    return clampCell(Math.floor((e.clientX - x) / cellSize), Math.floor((e.clientY - y) / cellSize))
  }

  const shown = zone ?? (cell && { from: cell, to: cell })
  const label = dragging && zone ? zoneText(zone.from, zone.to) : cell && zoneText(cell, cell)
  const description = cell && zoneDescription(grid, (pointer[0] - x) / cellSize, (pointer[1] - y) / cellSize)
  return (
    <div
      className="zone-tool"
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        const at = cellOf(e)
        setZone({ from: at, to: at })
        setDragging(true)
      }}
      onPointerMove={(e) => {
        const at = cellOf(e)
        setPointer([e.clientX, e.clientY])
        setCell(at)
        if (dragging) setZone((current) => current && { from: current.from, to: at })
      }}
      onPointerUp={(e) => {
        if (!dragging || !zone) return
        const to = cellOf(e)
        setZone({ from: zone.from, to })
        setDragging(false)
        const text = zoneText(zone.from, to)
        navigator.clipboard.writeText(text).then(
          () => onCopy(t('zone.copied', { text })),
          () => onCopy(t('zone.copyError', { text })),
        )
      }}
      onPointerLeave={() => setCell(null)}
    >
      {shown && (
        <div
          className="zone-rect"
          style={{
            left: x + Math.min(shown.from[0], shown.to[0]) * cellSize,
            top: y + Math.min(shown.from[1], shown.to[1]) * cellSize,
            width: (Math.abs(shown.to[0] - shown.from[0]) + 1) * cellSize,
            height: (Math.abs(shown.to[1] - shown.from[1]) + 1) * cellSize,
          }}
        />
      )}
      {label && (
        // Near the right edge, the label goes to the left of the pointer.
        <p
          className="zone-label"
          style={pointer[0] > window.innerWidth - 360 ? { right: window.innerWidth - pointer[0] + 16, top: pointer[1] + 16 } : { left: pointer[0] + 16, top: pointer[1] + 16 }}
        >
          {label}
          {description && <><br />{description}</>}
        </p>
      )}
    </div>
  )
}
