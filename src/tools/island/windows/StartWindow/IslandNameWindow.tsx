import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BubbleDrops } from '@/shared/BubbleDrops/BubbleDrops'
import { useCloseAfterAnimations } from '@/tools/island/ui/useCloseAfterAnimations'

// `back`: after a start choice, Escape goes back to the start window. `current`: the name of the open island, when the
// import can replace it instead of making a new island.
export type NameRequest = { back: boolean; name: string; current?: string }

type Props = {
  request: NameRequest | null
  onConfirm: (name: string, asNew: boolean) => void
  onCancel: () => void
}

// Asks the island name after a start choice or an import. An import offers a new island,
// chosen by default, or the open island. Both choices always show, so the bubble keeps its size.
// The name follows the choice until the user types one.
export function IslandNameWindow({ request, onConfirm, onCancel }: Props) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const titleId = useId()
  // The last request stays shown while the window fades out.
  const [shown, setShown] = useState(request)
  const [name, setName] = useState(request?.name ?? '')
  const [asNew, setAsNew] = useState(true)
  const [edited, setEdited] = useState(false)
  // Each request plays the droplets again.
  const [opens, setOpens] = useState(0)
  if (request && request !== shown) {
    setShown(request)
    setOpens(opens + 1)
    setName(request.name)
    setAsNew(true)
    setEdited(false)
  }
  const open = request !== null
  const current = shown?.current
  const replaces = current !== undefined && !asNew

  // Like EditorDialog: it closes once its fade ends, and a reopen cancels the fade.
  useEffect(() => {
    const d = dialog.current
    if (!d || !open) return
    if (!d.open) d.showModal()
    input.current?.focus({ preventScroll: true })
    input.current?.select()
  }, [open, request])
  useCloseAfterAnimations(dialog, !open)

  return (
    <dialog
      ref={dialog}
      className={open ? 'name-window' : 'name-window closing'}
      aria-labelledby={titleId}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        if (open) onCancel()
      }}
    >
      <form
        className="name-window-content"
        onSubmit={(e) => {
          e.preventDefault()
          if (open) onConfirm(name.trim() || t('islands.defaultName'), current !== undefined && asNew)
        }}
      >
        <h2 id={titleId} className="start-title">{t(shown?.back ? 'naming.startTitle' : 'naming.importTitle')}</h2>
        {/* After a start choice the title already asks the name: no label under it. */}
        <label className="name-field">
          {!shown?.back && <span>{t('islands.name')}</span>}
          <input
            ref={input}
            aria-labelledby={shown?.back ? titleId : undefined}
            value={name}
            placeholder={t('islands.defaultName')}
            onChange={(e) => {
              setName(e.target.value)
              setEdited(true)
            }}
          />
        </label>
        {current !== undefined && (
          <div className="sub-tabs name-choice" role="radiogroup" aria-label={t('naming.where')}>
            {[true, false].map((option) => {
              const label = t(option ? 'naming.asNew' : 'naming.replaces', { name: current })
              return (
                <button
                  key={String(option)}
                  type="button"
                  role="radio"
                  className="sub-tab"
                  aria-checked={asNew === option}
                  title={label}
                  onClick={() => {
                    setAsNew(option)
                    if (!edited) setName(option ? shown!.name : current)
                  }}
                >
                  {label}
                </button>
              )
            })}
          </div>
        )}
        <div className="name-actions">
          <button type="button" className="start-button" onClick={() => open && onCancel()}>
            {t(shown?.back ? 'naming.back' : 'naming.cancel')}
          </button>
          <button type="submit" className="start-button start-primary">{t(shown?.back ? 'naming.confirm' : replaces ? 'naming.replace' : 'naming.create')}</button>
        </div>
      </form>
      <BubbleDrops key={opens} />
    </dialog>
  )
}
