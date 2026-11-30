import { type ReactNode, useRef } from 'react'
import { useAnimatedPopover } from './useAnimatedPopover'

export type Choice = { key: string; label: string; art: ReactNode; pressed: boolean; onSelect: () => void }

type Props = {
  id: string
  label: string
  groups: { title?: string; choices: Choice[] }[]
}

// The brush's shape popover, reused for the shapes of the coast pieces and the varieties of the trees:
// larger art in rows of 3, one titled group per direction for the mouths.
export function ChoicePopover({ id, label, groups }: Props) {
  const popover = useRef<HTMLDivElement>(null)
  const { open, close } = useAnimatedPopover(popover)
  return (
    <div ref={popover} id={id} popover="manual" className={open ? 'brush-shapes choice-popover' : 'brush-shapes choice-popover closing'} aria-label={label}>
      {groups.map(({ title, choices }) => (
        <section key={title ?? ''} className="choice-group" aria-label={title}>
          {title && <h3 className="choice-title">{title}</h3>}
          <div className="choice-row">
            {choices.map(({ key, label, art, pressed, onSelect }) => (
              <button
                key={key}
                type="button"
                className="shape brush-option"
                aria-pressed={pressed}
                title={label}
                onClick={() => {
                  onSelect()
                  close()
                }}
              >
                {art}
                <span className="level-label">{label}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
