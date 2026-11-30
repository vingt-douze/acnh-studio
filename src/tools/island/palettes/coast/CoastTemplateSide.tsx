import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { stepVariant } from '@/tools/island/terrain/coastPieces'
import { COAST_PIECE_DEFS } from '@/tools/island/terrain/coastCatalog'
import { templateFamily } from '@/tools/island/terrain/coastTemplates'
import { type Choice, ChoicePopover } from '@/tools/island/ui/ChoicePopover'
import { familyLabel } from './coastTemplateLabels'
import { CoastTemplateTile } from './CoastTemplateTile'
import { Tip } from '@/tools/island/ui/Tip'

type Props = { selected: string; onChange: (name: string) => void }

const STEPS = [
  { step: -1, label: 'pieces.previous', shortcut: '^ / [', path: 'm15 18-6-6 6-6' },
  { step: 1, label: 'pieces.next', shortcut: '$ / ]', path: 'm9 18 6-6-6-6' },
] as const

// The chosen template, like the coast pieces had: ‹ and › step through its family, a click opens the family.
export function CoastTemplateSide({ selected, onChange }: Props) {
  const { t } = useTranslation()
  const popoverId = useId()
  const piece = COAST_PIECE_DEFS.find((p) => p.name === selected)!
  const { pieces } = templateFamily(piece)
  const variant = Math.max(0, pieces.indexOf(piece))
  const choices = pieces.map((p, i): Choice => ({
    key: p.name,
    label: t('pieces.shape', { number: i + 1 }),
    art: <CoastTemplateTile piece={p} className="choice-art" />,
    pressed: p === piece,
    onSelect: () => onChange(p.name),
  }))
  const [previous, next] = STEPS.map(({ step, label, shortcut, path }) => (
    <button key={step} type="button" className="shape brush-size" aria-label={t(label)} disabled={pieces.length < 2}
      onClick={() => onChange(pieces[stepVariant(variant, step, pieces.length)].name)}>
      <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d={path} />
      </svg>
      <Tip label={t(label)} shortcut={shortcut} />
    </button>
  ))
  return (
    <div className="brush-picker" role="group" aria-label={t('pieces.selected')}>
      {previous}
      <button type="button" className="shape brush-current building-side" popoverTarget={popoverId}
        aria-label={t('pieces.current', { name: familyLabel(templateFamily(piece)), number: variant + 1, total: pieces.length })}>
        <CoastTemplateTile piece={piece} />
        <span className="brush-dimensions">{variant + 1}/{pieces.length}</span>
        <Tip label={t('common.chooseShape')} />
      </button>
      {next}
      <ChoicePopover id={popoverId} label={t('common.shapes')} groups={[{ choices }]} />
    </div>
  )
}
