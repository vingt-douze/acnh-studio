import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import i18n from '@/i18n/i18n'
import { treeArt } from '@/tools/island/render/treeArt'
import { CROPS, type Crop, FLOWER_COLORS, type FlowerColor, FRUITS, type Fruit, TREE_TYPES, type TreeChoice, type TreeType, stepChoice } from '@/tools/island/terrain/trees'
import { type Choice, ChoicePopover } from '@/tools/island/ui/ChoicePopover'
import { Tip } from '@/tools/island/ui/Tip'

type Props = {
  tree: TreeType
  choice: TreeChoice
  onChoice: (choice: TreeChoice) => void
}

const STEPS = [
  {
    step: -1,
    labels: { fruit: 'treePicker.previousFruit', flowers: 'treePicker.previousColor', crops: 'treePicker.previousCrop' },
    shortcut: '^ / [',
    path: 'm15 18-6-6 6-6',
  },
  {
    step: 1,
    labels: { fruit: 'treePicker.nextFruit', flowers: 'treePicker.nextColor', crops: 'treePicker.nextCrop' },
    shortcut: '$ / ]',
    path: 'm9 18 6-6-6-6',
  },
] as const

function variantName(tree: TreeType, { fruit, color, crop }: TreeChoice): string | undefined {
  if (tree === 'fruit') return i18n.t(FRUITS[fruit])
  if (tree === 'flowers') return i18n.t(FLOWER_COLORS[color])
  if (tree === 'crops') return i18n.t(CROPS[crop])
}

function varieties(tree: TreeType, choice: TreeChoice): { title: string; choices: { key: string; label: string; choice: TreeChoice }[] } | undefined {
  if (tree === 'fruit') return { title: i18n.t('treePicker.chooseFruit'), choices: Object.entries(FRUITS).map(([fruit, label]) => ({ key: fruit, label: i18n.t(label), choice: { ...choice, fruit: fruit as Fruit } })) }
  if (tree === 'flowers') return { title: i18n.t('treePicker.chooseColor'), choices: Object.entries(FLOWER_COLORS).map(([color, label]) => ({ key: color, label: i18n.t(label), choice: { ...choice, color: color as FlowerColor } })) }
  if (tree === 'crops') return { title: i18n.t('treePicker.chooseCrop'), choices: Object.entries(CROPS).map(([crop, label]) => ({ key: crop, label: i18n.t(label), choice: { ...choice, crop: crop as Crop } })) }
}

// The chosen tree, where the other tabs have their brush. The fruit tree, the flowers and the crops have ‹ and › in
// place of − and + to switch fruit, colour or vegetable; the other trees have empty slots,
// to keep the row like in the other tabs. A click on a tree with varieties opens all of them.
export function TreeSide({ tree, choice, onChoice }: Props) {
  const { t } = useTranslation()
  const popoverId = useId()
  const options = varieties(tree, choice)
  const variant = variantName(tree, choice)
  const name = variant ? t('common.variant', { name: t(TREE_TYPES[tree].nameKey), variant }) : t(TREE_TYPES[tree].nameKey)
  const [previous, next] = STEPS.map(({ step, labels, shortcut, path }) => {
    const stepped = stepChoice(tree, choice, step)
    if (!stepped || !(tree in labels)) return <span key={step} className="brush-size" aria-hidden="true" />
    const label = t(labels[tree as keyof typeof labels])
    return (
      <button key={step} type="button" className="shape brush-size" aria-label={label} onClick={() => onChoice(stepped)}>
        <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d={path} />
        </svg>
        <Tip label={label} shortcut={shortcut} />
      </button>
    )
  })
  return (
    <div className="brush-picker" role="group" aria-label={t('treePicker.selected')}>
      {previous}
      {options ? (
        <button type="button" className="shape brush-current building-side" aria-label={t('common.footprintAction', { name, width: 1, height: 1, action: options.title })} popoverTarget={popoverId}>
          <img className="building-side-art" src={treeArt(tree, choice)} alt="" />
          <span className="brush-dimensions">1×1</span>
          <Tip label={options.title} />
        </button>
      ) : (
        <span className="shape brush-current building-side" role="img" aria-label={t('common.footprint', { name, width: 1, height: 1 })}>
          <img className="building-side-art" src={treeArt(tree, choice)} alt="" />
          <span className="brush-dimensions">1×1</span>
        </span>
      )}
      {next}
      {options && (
        <ChoicePopover
          id={popoverId}
          label={options.title}
          groups={[
            {
              choices: options.choices.map(({ key, label, choice: option }): Choice => ({
                key,
                label,
                art: <img className="choice-art" src={treeArt(tree, option)} alt="" />,
                pressed: label === variant,
                onSelect: () => onChoice(option),
              })),
            },
          ]}
        />
      )}
    </div>
  )
}
