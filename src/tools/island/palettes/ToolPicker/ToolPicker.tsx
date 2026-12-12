import { useTranslation } from 'react-i18next'
import type { ParseKeysWithoutVariables } from 'i18next'
import type { ActiveTool } from '@/tools/island/terrain/brush'
import { Tip } from '@/tools/island/ui/Tip'
import './ToolPicker.css'

type ToolButton = { tool: ActiveTool; label: ParseKeysWithoutVariables; shortcut: string; path: string }

const BRUSH: ToolButton = {
  tool: 'brush',
  label: 'tools.brush',
  shortcut: 'B',
  path: 'm9.06 11.9 8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z',
}
const ERASER: ToolButton = {
  tool: 'eraser',
  label: 'tools.eraser',
  shortcut: 'E',
  path: 'm7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21M22 21H7M5 11l9 9',
}
const BUILD: ToolButton = {
  tool: 'brush',
  label: 'tools.build',
  shortcut: 'B',
  path: 'm15 12-8.37 8.37a2.12 2.12 0 1 1-3-3L12 9M18 15l4-4M21.5 11.5l-1.91-1.91A2 2 0 0 1 19 8.17V7l-2.26-2.26a6 6 0 0 0-4.2-1.76L9 2.96l.92.82A6.18 6.18 0 0 1 12 8.4V10l2 2h1.17a2 2 0 0 1 1.42.59l1.91 1.91',
}
const PLANT: ToolButton = {
  tool: 'brush',
  label: 'tools.plant',
  shortcut: 'B',
  path: 'M7 20h10M10 20c5.5-2.5.8-6.4 3-10M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8zM14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z',
}
const WRITE: ToolButton = {
  tool: 'brush',
  label: 'tools.write',
  shortcut: 'B',
  path: 'M4 7V4h16v3M9 20h6M12 4v16',
}
const CURSOR: ToolButton = {
  tool: 'cursor',
  label: 'tools.cursor',
  shortcut: 'V',
  path: 'M4.04 4.69a.5.5 0 0 1 .65-.65l16 6.5a.5.5 0 0 1-.06.95l-6.13 1.58a2 2 0 0 0-1.43 1.43l-1.58 6.13a.5.5 0 0 1-.95.06z',
}

// Two tools per tab. Painting tabs hide the cursor (V): with it on, neither button is pressed.
const TOOLS = { paint: [BRUSH, ERASER], place: [BUILD, CURSOR], plant: [PLANT, CURSOR], write: [WRITE, CURSOR] } as const

type Props = {
  variant: keyof typeof TOOLS
  tool: ActiveTool
  canErase?: boolean
  onChange: (tool: ActiveTool) => void
}

export function ToolPicker({ variant, tool, canErase = true, onChange }: Props) {
  const { t } = useTranslation()
  // Placing has no eraser: it stays the build tool.
  const shown = (variant !== 'paint' || !canErase) && tool === 'eraser' ? 'brush' : tool
  return (
    <div className="tools" role="group" aria-label={t('tools.group')}>
      {TOOLS[variant].map(({ tool: value, label, shortcut, path }) => (
        <button
          key={value}
          type="button"
          className="tool"
          aria-label={t(label)}
          aria-pressed={shown === value}
          disabled={value === 'eraser' && !canErase}
          onClick={() => onChange(value)}
        >
          <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d={path} />
          </svg>
          <Tip label={t(label)} shortcut={shortcut} />
        </button>
      ))}
    </div>
  )
}
