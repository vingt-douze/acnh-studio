import { useTranslation } from 'react-i18next'
import type { ParseKeysWithoutVariables } from 'i18next'
import { treeArt } from '@/tools/island/render/treeArt'
import { TREE_SHORTCUTS, type TreeChoice, TREE_TYPES, type TreeSection, type TreeType } from '@/tools/island/terrain/trees'
import { Tip } from '@/tools/island/ui/Tip'

const SECTIONS: { id: TreeSection; title: ParseKeysWithoutVariables }[] = [
  { id: 'trees', title: 'treePicker.trees' },
  { id: 'plants', title: 'treePicker.plants' },
]

type Props = {
  tree: TreeType
  choice: TreeChoice
  onChange: (tree: TreeType) => void
}

export function TreePicker({ tree, choice, onChange }: Props) {
  const { t } = useTranslation()
  return SECTIONS.map(({ id, title }) => (
    <section key={id} className="menu-section">
      <h2 className="menu-label">{t(title)}</h2>
      <div className="levels tile-grid">
        {TREE_SHORTCUTS.filter((type) => TREE_TYPES[type].section === id).map((type) => {
          const { nameKey } = TREE_TYPES[type]
          return (
            <button
              key={type}
              type="button"
              className="level"
              aria-pressed={type === tree}
              aria-label={t(nameKey)}
              onClick={() => onChange(type)}
            >
              <span className="level-tile building-tile" style={{ width: 'auto', borderWidth: 0 }}>
                <img className="building-art" src={treeArt(type, choice)} alt="" />
              </span>
              <Tip label={t(nameKey)} shortcut={String(TREE_SHORTCUTS.indexOf(type) + 1)} />
            </button>
          )
        })}
      </div>
    </section>
  ))
}
