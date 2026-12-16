import { useTranslation } from 'react-i18next'
import { FENCE_MATERIALS, type FenceChoice, fenceTurns, stepFenceMaterial } from '@/tools/island/terrain/fences'
import { Tip } from '@/tools/island/ui/Tip'
import { FenceSample } from './FenceSample'

type Props = {
  fence: FenceChoice
  onChange: (fence: Partial<FenceChoice>) => void
}

const STEPS = [
  { step: -1, label: 'fencePicker.previous', shortcut: '^ / [', path: 'm15 18-6-6 6-6' },
  { step: 1, label: 'fencePicker.next', shortcut: '$ / ]', path: 'm9 18 6-6-6-6' },
] as const

export function FenceSide({ fence, onChange }: Props) {
  const { t } = useTranslation()
  const [previous, next] = STEPS.map(({ step, label, shortcut, path }) => {
    const material = stepFenceMaterial(fence.material, step)
    return (
      <button key={step} type="button" className="shape brush-size" aria-label={t(label)} disabled={!material}
        onClick={() => material && onChange({ material })}>
        <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d={path} />
        </svg>
        <Tip label={t(label)} shortcut={shortcut} />
      </button>
    )
  })
  const material = t(FENCE_MATERIALS[fence.material].nameKey)
  const axis = t(fence.axis === 'h' ? 'axes.ew' : 'axes.ns')
  const turns = fenceTurns(fence.material)
  return (
    <div className="brush-picker" role="group" aria-label={t('fencePicker.material')}>
      {previous}
      <button type="button" className="shape brush-current building-side" aria-label={turns ? t('fencePicker.current', { axis, material }) : material}
        onClick={turns ? () => onChange({ axis: fence.axis === 'h' ? 'v' : 'h' }) : undefined}>
        <FenceSample material={fence.material} axis={fence.axis} />
        <span className="brush-dimensions">{material}</span>
        {turns && <Tip label={t('common.rotate')} shortcut="R" />}
      </button>
      {next}
    </div>
  )
}
