import { type ReactNode, useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useCloseAfterAnimations } from '@/tools/island/ui/useCloseAfterAnimations'
import './EditorDialog.css'

type Props = {
  title: string
  className?: string
  open: boolean
  showCloseButton?: boolean
  onClose: () => void
  children: ReactNode
}

export function EditorDialog({ title, className = '', open, showCloseButton = true, onClose, children }: Props) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const done = useRef<HTMLButtonElement>(null)
  const titleId = useId()

  useEffect(() => {
    const d = dialog.current
    if (!d || !open) return
    d.showModal()
    done.current?.focus({ preventScroll: true })
  }, [open])
  useCloseAfterAnimations(dialog, !open)

  return (
    <dialog
      ref={dialog}
      className={`editor-dialog ${className}${open ? '' : ' closing'}`}
      aria-labelledby={titleId}
      onCancel={(e) => {
        // A file picker closed without a file sends `cancel` too, and it bubbles up here.
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <h2 id={titleId} className="name-tag">{title}</h2>
      <div className="editor-dialog-card">
        {children}
        {showCloseButton && (
          <button ref={done} type="button" className="editor-dialog-done" onClick={onClose}>
            {t('common.close')}
          </button>
        )}
      </div>
    </dialog>
  )
}
