import { useTranslation } from 'react-i18next'
import './TextSide.css'

type Props = {
  writing: boolean
  onPick: () => void
}

// One section of the Décor sub-tab. The other decor items will add their own.
export function TextPicker({ writing, onPick }: Props) {
  const { t } = useTranslation()
  return (
    <section className="menu-section">
      <h2 className="menu-label">{t('textPicker.texts')}</h2>
      <div className="levels tile-grid">
        <button type="button" className="level" aria-pressed={writing} onClick={onPick}>
          <span className="level-tile floor-tile text-tile" aria-hidden="true">
            <span className="text-sample">Aa</span>
          </span>
          <span className="level-label">{t('textPicker.text')}</span>
        </button>
      </div>
    </section>
  )
}
