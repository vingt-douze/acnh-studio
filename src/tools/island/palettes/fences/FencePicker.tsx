import { useTranslation } from 'react-i18next'
import { FENCE_MATERIALS, FENCE_SHORTCUTS, type FenceMaterial } from '@/tools/island/terrain/fences'
import { Tip } from '@/tools/island/ui/Tip'
import { FenceSample } from './FenceSample'

type Props = {
  // Undefined while another section of the Décor sub-tab is in use.
  material: FenceMaterial | undefined
  onChange: (material: FenceMaterial) => void
}

// One material per colour: the map cannot show the 30 fences of the game.
export function FencePicker({ material, onChange }: Props) {
  const { t } = useTranslation()
  return (
    <section className="menu-section">
      <h2 className="menu-label">{t('fencePicker.fences')}</h2>
      <div className="levels tile-grid">
        {FENCE_SHORTCUTS.map((m, index) => (
          <button key={m} type="button" className="level" aria-pressed={m === material} onClick={() => onChange(m)}>
            <span className="level-tile floor-tile fence-tile" aria-hidden="true">
              <FenceSample material={m} />
            </span>
            <span className="level-label">{t(FENCE_MATERIALS[m].nameKey)}</span>
            <Tip label={t(FENCE_MATERIALS[m].nameKey)} shortcut={String(index + 1)} />
          </button>
        ))}
      </div>
    </section>
  )
}
