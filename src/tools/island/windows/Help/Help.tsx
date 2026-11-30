import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ProjectLinks } from '@/shared/ProjectLinks/ProjectLinks'
import { EditorDialog } from '@/tools/island/windows/EditorDialog/EditorDialog'
import { HelpContent } from './HelpContent'
import type { WheelZoomModifier } from '@/tools/island/canvas/IslandCanvas/IslandCanvas'
import './Help.css'

type Props = {
  open: boolean
  wheelZoomModifier: WheelZoomModifier
  free: boolean
  onClose: () => void
}

export function Help({ open, wheelZoomModifier, free, onClose }: Props) {
  const { t } = useTranslation()
  const [session, setSession] = useState({ open, id: 0 })
  // Reset only on opening, keeping the content stable throughout the closing animation.
  if (open !== session.open) setSession({ open, id: session.id + (open ? 1 : 0) })
  return (
    <EditorDialog title={t('common.help')} className="help-dialog" open={open} onClose={onClose}>
      <HelpContent key={session.id} wheelZoomModifier={wheelZoomModifier} free={free} />
      {/* Before the close button, which the grid places between them, so focus follows the visual order. */}
      <div className="help-footer">
        <ProjectLinks />
        <p>{t('common.fanNotice')}</p>
      </div>
    </EditorDialog>
  )
}
