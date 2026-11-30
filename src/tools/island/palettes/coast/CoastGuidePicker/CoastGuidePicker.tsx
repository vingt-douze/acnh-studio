import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CoastSlot } from '@/tools/island/terrain/coastCatalog'
import { type CoastGuide, type GuideChoice, slotChoices } from '@/tools/island/terrain/coastGuide'
import { isAirport, type TemplateFamily, templateFamily } from '@/tools/island/terrain/coastTemplates'
import { CoastTemplateTile } from '@/tools/island/palettes/coast/CoastTemplateTile'
import './CoastGuidePicker.css'

export type GuideTarget = { slot: CoastSlot; acre: string; rect: { left: number; top: number; width: number; height: number } }

type Props = { guide: CoastGuide; target: GuideTarget; onPick: (choice: GuideChoice) => void; onClose: () => void }

// The anchor fallbacks can put the bubble on any side of the acre: the tail goes on the side that faces it, at the
// middle of the acre, kept off the rounded corners. offset* ignore the opening scale.
function placeTail(popover: HTMLElement, acre: GuideTarget['rect']) {
  const { offsetLeft: left, offsetTop: top, offsetWidth: width, offsetHeight: height } = popover
  const side =
    top >= acre.top + acre.height - 1 ? 'bottom' : top + height <= acre.top + 1 ? 'top' : left >= acre.left + acre.width - 1 ? 'right' : 'left'
  const vertical = side === 'bottom' || side === 'top'
  const tail = vertical ? acre.left + acre.width / 2 - left : acre.top + acre.height / 2 - top
  const length = vertical ? width : height
  popover.dataset.side = side
  popover.style.setProperty('--tail', `${Math.min(Math.max(tail, 28), length - 28)}px`)
}

// The pieces the game layouts still allow on a clicked edge acre, one group per family. All the pieces of a family
// reset the same acres: a choice that no layout shares with the chosen acres is grayed out.
export function CoastGuidePicker({ guide, target, onPick, onClose }: Props) {
  const { t } = useTranslation()
  const popover = useRef<HTMLDivElement>(null)
  const [closing, setClosing] = useState(false)
  const groups = new Map<string, { kind: TemplateFamily['kind']; resets: number; choices: { choice: GuideChoice; index: number; name: string }[] }>()
  for (const choice of slotChoices(guide, target.slot)) {
    const piece = choice.pieces[target.slot]!
    const family = templateFamily(piece)
    const group = groups.get(family.kind) ?? { kind: family.kind, resets: choice.resets.length, choices: [] }
    group.choices.push({ choice, index: family.pieces.indexOf(isAirport(piece) ? family.pieces[0] : piece), name: piece.name })
    groups.set(family.kind, group)
  }

  useEffect(() => {
    const element = popover.current
    element?.showPopover()
    if (element) placeTail(element, target.rect)
    // React mounts this during the click on the acre, which then bubbles up to the document.
    const opened = performance.now()
    const onPointerDown = (e: PointerEvent) => {
      if (e.timeStamp > opened && !element?.contains(e.target as Node)) setClosing(true)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setClosing(true)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once, the picker remounts for each acre (key)
  }, [])

  return (
    <>
      <div className="guide-anchor" style={target.rect} aria-hidden="true" />
      <div
        ref={popover}
        popover="manual"
        className={closing ? 'guide-picker closing' : 'guide-picker'}
        aria-label={t('guide.acre', { acre: target.acre })}
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) onClose()
        }}
      >
        <h3 className="choice-title">{t('guide.acre', { acre: target.acre })}</h3>
        <div className="guide-picker-scroll">
          {[...groups.values()].sort((a, b) => a.resets - b.resets).map(({ kind, resets, choices }) => (
            <section key={kind} className={resets ? 'guide-group guide-group-reset' : 'guide-group'} aria-label={t(`coast.kinds.${kind}`)}>
              <h4 className="guide-group-title">
                {t(`coast.kinds.${kind}`)}
                {resets > 0 && <span>{t('guide.resets', { count: resets })}</span>}
              </h4>
              <div className="coast-template-grid">
                {choices.map(({ choice, index, name }) => (
                  <button
                    key={name}
                    type="button"
                    className={isAirport(choice.pieces[target.slot]!) ? 'coast-template coast-template-wide' : 'coast-template'}
                    aria-pressed={guide[target.slot] === name}
                    aria-label={`${t(`coast.kinds.${kind}`)} · ${t('pieces.shape', { number: index + 1 })}`}
                    onClick={() => {
                      onPick(choice)
                      setClosing(true)
                    }}
                  >
                    <CoastTemplateTile piece={choice.pieces[target.slot]!} />
                    <span>{t('pieces.shape', { number: index + 1 })}</span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </>
  )
}
