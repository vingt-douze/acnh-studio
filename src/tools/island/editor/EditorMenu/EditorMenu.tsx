import { useTranslation } from 'react-i18next'
import type { EditorChoices } from '@/tools/island/editor/Editor/useEditorChoices'
import type { Grid } from '@/tools/island/terrain/grid'
import { BrushPicker } from '@/tools/island/palettes/brush/BrushPicker'
import { BuildingPicker } from '@/tools/island/palettes/buildings/BuildingPicker'
import { BuildingSide } from '@/tools/island/palettes/buildings/BuildingSide'
import { CategoryPicker } from '@/tools/island/palettes/CategoryPicker/CategoryPicker'
import { CoastGallery } from '@/tools/island/palettes/coast/CoastGallery/CoastGallery'
import { CoastTemplateSide } from '@/tools/island/palettes/coast/CoastTemplateSide'
import { FloorPicker } from '@/tools/island/palettes/floor/FloorPicker'
import { InfraPicker } from '@/tools/island/palettes/infra/InfraPicker'
import { Palette } from '@/tools/island/palettes/Palette'
import { BubbleDrops } from '@/shared/BubbleDrops/BubbleDrops'
import { Tip } from '@/tools/island/ui/Tip'
import { ToolPicker } from '@/tools/island/palettes/ToolPicker/ToolPicker'
import { TreePicker } from '@/tools/island/palettes/trees/TreePicker'
import { TreeSide } from '@/tools/island/palettes/trees/TreeSide'
import './EditorMenu.css'

type Props = {
  opening: boolean
  choices: EditorChoices
  grid: Grid
  saveError: boolean
  onHome: () => void
}

export function EditorMenu({ opening, choices, grid, saveError, onHome }: Props) {
  const { t } = useTranslation()
  const {
    level, category, terrainCategory, toolCategory, floor, setBuildingTile, house, building, tree, choice, coastTemplate,
    coastFilter, setCoastFilter, canErase, infra, setInfra, tool, brush, setBrush, view: { free }, selectCategory, selectLevel,
    pickCoastTemplate, pickFloor, pickBuilding, pickHouse, pickTree, pickChoice, pickInfra, chooseTool,
  } = choices
  const tab =
    category === 'floor' || category === 'buildings' || category === 'infrastructure' || category === 'trees' ? category : 'terrain'
  const templates = category === 'coastTemplate'
  return (
    <aside className={`menu${tab === 'terrain' ? ' menu-terrain' : ''}`}>
      <div className="app-title">
        <h1 className="name-tag app-name">
          Island Studio<span className={`pro-badge${free ? '' : ' beta-badge'}`}>{t(free ? 'settings.proBadge' : 'settings.betaBadge')}</span>
        </h1>
        <button type="button" className="app-home" aria-label={t('hub.allApps')} onClick={onHome}>
          <span className="app-logo" aria-hidden="true" />
          <Tip label={t('hub.allApps')} />
        </button>
      </div>
      <CategoryPicker category={tab} onChange={(value) => selectCategory(value === 'terrain' ? terrainCategory : value)} />
      <div
        id="category-panel"
        className="category-panel"
        role="tabpanel"
        aria-labelledby={`category-tab-${tab}`}
      >
        {category !== 'buildings' && category !== 'infrastructure' && category !== 'trees' && (
          <section className="tool-section" aria-label={t('tools.drawing')}>
            <ToolPicker variant="paint" tool={tool} canErase={canErase} onChange={chooseTool} />
            <span className="tool-divider" aria-hidden="true" />
            {category === 'coastTemplate'
              ? <CoastTemplateSide selected={coastTemplate} onChange={pickCoastTemplate} />
              : <BrushPicker brush={brush} onChange={setBrush} />}
          </section>
        )}
        {tab === 'terrain' && (
          <>
            {free && <div className="sub-tabs" role="tablist" aria-label={t('tabs.terrain')}>
              {(['tools', 'templates'] as const).map((kind) => (
                <button key={kind} type="button" role="tab" className="sub-tab" aria-selected={templates === (kind === 'templates')}
                  onClick={() => selectCategory(kind === 'templates' ? 'coastTemplate' : toolCategory)}>{t(`coast.${kind}`)}</button>
              ))}
            </div>}
            {free && templates ? <CoastGallery selected={coastTemplate} filter={coastFilter} onFilter={setCoastFilter} onChange={pickCoastTemplate} /> : <div className={`terrain-tools${free ? ' terrain-tools-pro' : ''}`}>
              <Palette level={level} category={category} free={free} onChange={selectLevel} onCategory={selectCategory} />
            </div>}
          </>
        )}
        {category === 'floor' && (
          <section className="menu-section">
            <h2 className="menu-label">{t('common.type')}</h2>
            <FloorPicker floor={floor} onChange={pickFloor} />
          </section>
        )}
        {category === 'buildings' && (
          <>
            <section className="tool-section" aria-label={t('tools.building')}>
              <ToolPicker variant="place" tool={tool} onChange={chooseTool} />
              <span className="tool-divider" aria-hidden="true" />
              <BuildingSide building={building} onRotate={setBuildingTile} onHouseChange={pickHouse} />
            </section>
            <BuildingPicker building={building} house={house} buildings={grid.buildings} free={free} onChange={pickBuilding} />
          </>
        )}
        {category === 'trees' && (
          <>
            <section className="tool-section" aria-label={t('tools.planting')}>
              <ToolPicker variant="plant" tool={tool} onChange={chooseTool} />
              <span className="tool-divider" aria-hidden="true" />
              <TreeSide tree={tree} choice={choice} onChoice={pickChoice} />
            </section>
            <TreePicker tree={tree} choice={choice} onChange={pickTree} />
          </>
        )}
        {category === 'infrastructure' && (
          <InfraPicker
            options={infra}
            placed={infra.kind === 'bridge' ? grid.bridges.length : grid.inclines.length}
            tools={<ToolPicker variant="place" tool={tool} onChange={chooseTool} />}
            onChange={setInfra}
            onPick={pickInfra}
          />
        )}
      </div>
      {/* Saves are automatic, so only a failure is shown. */}
      {saveError && <span className="save-error">{t('notices.saveError')}</span>}
      {opening && <BubbleDrops />}
    </aside>
  )
}
