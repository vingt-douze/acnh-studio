import type { CSSProperties, KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { ParseKeysWithoutVariables } from 'i18next'
import objectsIcon from '@/tools/island/assets/icons/objects.svg'
import buildingsIcon from '@/tools/island/assets/icons/buildings.svg'
import bridgesIcon from '@/tools/island/assets/icons/bridges.svg'
import remodileIcon from '@/tools/island/assets/icons/remodile.svg'
import floorsIcon from '@/tools/island/assets/icons/floors.svg'
import { Tip } from '@/tools/island/ui/Tip'
import './CategoryPicker.css'

export type CategoryTab = 'terrain' | 'floor' | 'buildings' | 'infrastructure' | 'trees'

const TABS: {
  id: string
  label: ParseKeysWithoutVariables
  icon: string
  category: CategoryTab
  shortcut?: string
}[] = [
  { id: 'terrain', label: 'tabs.terrain', icon: remodileIcon, category: 'terrain', shortcut: 'T' },
  { id: 'floor', label: 'tabs.floor', icon: floorsIcon, category: 'floor', shortcut: 'F' },
  { id: 'buildings', label: 'tabs.buildings', icon: buildingsIcon, category: 'buildings' },
  { id: 'infrastructure', label: 'tabs.infrastructure', icon: bridgesIcon, category: 'infrastructure', shortcut: 'I' },
  { id: 'trees', label: 'tabs.trees', icon: objectsIcon, category: 'trees' },
]

type Props = {
  category: CategoryTab
  onChange: (category: CategoryTab) => void
}

export function CategoryPicker({ category: active, onChange }: Props) {
  const { t } = useTranslation()
  function handleKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const tabs = Array.from(
      e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)'),
    )
    const index = tabs.indexOf(e.target as HTMLButtonElement)
    const next = e.key === 'Home'
      ? 0
      : e.key === 'End'
        ? tabs.length - 1
        : (index + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
    tabs[next].focus()
    tabs[next].click()
  }

  return (
    <div className="category-tabs" role="tablist" aria-label={t('tabs.categories')} onKeyDown={handleKeyDown}>
      {TABS.map((tab) => (
        <button
          key={tab.id}
          id={`category-tab-${tab.id}`}
          type="button"
          role="tab"
          className="category-tab"
          aria-label={t(tab.label)}
          aria-selected={active === tab.category}
          aria-controls={tab.category ? 'category-panel' : undefined}
          tabIndex={active === tab.category ? 0 : -1}
          disabled={!tab.category}
          onClick={() => {
            if (tab.category && active !== tab.category) onChange(tab.category)
          }}
        >
          {active === tab.category && (
            <span className="category-label" aria-hidden="true">{t(tab.label)}</span>
          )}
          <span
            className="category-icon"
            style={{ '--category-icon': `url("${tab.icon}")` } as CSSProperties}
            aria-hidden="true"
          />
          {active !== tab.category && (
            <Tip label={tab.category ? t(tab.label) : t('common.comingSoon', { name: t(tab.label) })} shortcut={tab.shortcut} />
          )}
        </button>
      ))}
    </div>
  )
}
