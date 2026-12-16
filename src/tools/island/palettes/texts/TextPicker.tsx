import { useTranslation } from 'react-i18next'
import { treeArt } from '@/tools/island/render/treeArt'
import './TextSide.css'

type Props = {
  writing: boolean
  rock: boolean
  onPick: () => void
  onRock: () => void
}

export function TextPicker({ writing, rock, onPick, onRock }: Props) {
  const { t } = useTranslation()
  return (
    <section className="menu-section">
      <h2 className="menu-label">{t('textPicker.other')}</h2>
      <div className="levels tile-grid">
        <button type="button" className="level" aria-pressed={rock} onClick={onRock}>
          <span className="level-tile building-tile" style={{ width: 'auto', borderWidth: 0 }} aria-hidden="true">
            <img className="building-art" src={treeArt('rock')} alt="" />
          </span>
          <span className="level-label">{t('trees.rock')}</span>
        </button>
        <button type="button" className="level" aria-pressed={writing} onClick={onPick}>
          <span className="level-tile building-tile text-tile" aria-hidden="true">
            <span className="text-sample">Aa</span>
          </span>
          <span className="level-label">{t('textPicker.text')}</span>
        </button>
      </div>
    </section>
  )
}
