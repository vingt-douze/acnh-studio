import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EditorDialog } from '@/tools/island/windows/EditorDialog/EditorDialog'

type Props = {
  disabled: boolean
  onReset: () => Promise<void>
}

export function ResetIsland({ disabled, onReset }: Props) {
  const { t } = useTranslation()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [error, setError] = useState(false)

  function close() {
    if (resetting) return
    setOpen(false)
    setError(false)
  }

  async function reset() {
    if (resetting) return
    setResetting(true)
    setError(false)
    try {
      await onReset()
    } catch {
      setError(true)
      setResetting(false)
    }
  }

  return (
    <div className="settings-row settings-reset">
      <span>
        <span>{t('settings.resetTitle')}</span>
        <small id={`${id}-description`}>{t('settings.resetDescription')}</small>
      </span>
      <button type="button" className="settings-danger" aria-describedby={`${id}-description`} aria-haspopup="dialog" disabled={disabled} onClick={() => setOpen(true)}>
        {t('settings.reset')}
      </button>
      <EditorDialog title={t('settings.resetTitle')} open={open} showCloseButton={false} onClose={close}>
        <div aria-busy={resetting}>
          <p id={`${id}-confirm`}>{t('settings.resetConfirm')}</p>
          <p>{t('settings.resetBackup')}</p>
          {error && <p role="alert" className="settings-reset-error">{t('settings.resetError')}</p>}
          <div className="settings-reset-actions">
            <button type="button" autoFocus disabled={resetting} onClick={close}>{t('settings.cancel')}</button>
            <button type="button" className="settings-danger" aria-describedby={`${id}-confirm`} disabled={resetting} onClick={() => void reset()}>
              {t(resetting ? 'settings.resetting' : 'settings.resetConfirmAction')}
            </button>
          </div>
        </div>
      </EditorDialog>
    </div>
  )
}
