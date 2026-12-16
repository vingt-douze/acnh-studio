import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { EditorChoices } from '@/tools/island/editor/Editor/useEditorChoices'
import type { Grid } from '@/tools/island/terrain/grid'
import type { TextStyle } from '@/tools/island/terrain/texts'
import { BrushPicker } from '@/tools/island/palettes/brush/BrushPicker'
import { BuildingPicker } from '@/tools/island/palettes/buildings/BuildingPicker'
import { BuildingSide } from '@/tools/island/palettes/buildings/BuildingSide'
import { CategoryPicker } from '@/tools/island/palettes/CategoryPicker/CategoryPicker'
import { CoastGallery } from '@/tools/island/palettes/coast/CoastGallery/CoastGallery'
import { CoastTemplateSide } from '@/tools/island/palettes/coast/CoastTemplateSide'
import { FencePicker } from '@/tools/island/palettes/fences/FencePicker'
import { FenceSide } from '@/tools/island/palettes/fences/FenceSide'
import { FloorPicker } from '@/tools/island/palettes/floor/FloorPicker'
import { InfraPicker } from '@/tools/island/palettes/infra/InfraPicker'
import { Palette } from '@/tools/island/palettes/Palette'
import { BubbleDrops } from '@/shared/BubbleDrops/BubbleDrops'
import { Tip } from '@/tools/island/ui/Tip'
import { TextPicker } from '@/tools/island/palettes/texts/TextPicker'
import { TextSide } from '@/tools/island/palettes/texts/TextSide'
import { ToolPicker } from '@/tools/island/palettes/ToolPicker/ToolPicker'
import { TreePicker } from '@/tools/island/palettes/trees/TreePicker'
import { TreeSide } from '@/tools/island/palettes/trees/TreeSide'
import { isDecorTree } from '@/tools/island/terrain/trees'
import './EditorMenu.css'

type Props = {
  opening: boolean
  choices: EditorChoices
  grid: Grid
  saveError: boolean
  onHome: () => void
  onTextStyle: (style: Partial<TextStyle>) => void
}

export function EditorMenu({ opening, choices, grid, saveError, onHome, onTextStyle }: Props) {
  const { t } = useTranslation()
  // Only the phone layout folds the panel away.
  const [open, setOpen] = useState(true)
  const {
    level, category, terrainCategory, toolCategory, objectsCategory, textStyle, fence, floor, setBuildingTile, house, building, tree, choice, coastTemplate,
    coastFilter, setCoastFilter, canErase, infra, setInfra, tool, brush, setBrush, view: { free }, selectCategory, selectLevel,
    pickCoastTemplate, pickFloor, pickBuilding, pickHouse, pickTree, selectVegetation, selectDecor, pickChoice, pickFence, pickInfra, chooseTool,
  } = choices
  const tab =
    category === 'texts' || category === 'fences' ? 'trees'
      : category === 'floor' || category === 'buildings' || category === 'infrastructure' || category === 'trees' ? category
        : 'terrain'
  const templates = category === 'coastTemplate'
  const rock = category === 'trees' && isDecorTree(tree)
  const vegetation = category === 'trees' && !rock
  const objectTabs = (
    <div className="sub-tabs" role="tablist" aria-label={t('tabs.trees')}>
      {(['trees', 'decor'] as const).map((kind) => (
        <button key={kind} type="button" role="tab" className="sub-tab" aria-selected={vegetation === (kind === 'trees')}
          onClick={kind === 'trees' ? selectVegetation : selectDecor}>{t(kind === 'trees' ? 'objects.vegetation' : 'objects.decor')}</button>
      ))}
    </div>
  )
  return (
    // Like an iOS sheet, a tap anywhere on the folded panel unfolds it, except on the tools, which float apart on a
    // phone. The toggle covers the tab row, so a tap there off the tabs folds it again.
    <aside className={`menu${tab === 'terrain' ? ' menu-terrain' : ''}${open ? '' : ' folded'}`} data-map-panel
      onClick={(e) => {
        if (!(e.target as Element).closest('.tool-section')) setOpen(true)
      }}>
      <div className="app-title">
        <h1 className="name-tag app-name">
          Island Studio<span className={`pro-badge${free ? '' : ' beta-badge'}`}>{t(free ? 'settings.proBadge' : 'settings.betaBadge')}</span>
        </h1>
        <button type="button" className="app-home" aria-label={t('hub.allApps')} onClick={onHome}>
          <span className="app-logo" aria-hidden="true" />
          <Tip label={t('hub.allApps')} />
        </button>
      </div>
      {/* The phone layout shows the open tab's name here, not over the tab. */}
      <span className="name-tag menu-title" aria-hidden="true">{t(`tabs.${tab}`)}</span>
      <button type="button" className="menu-toggle" aria-label={t(open ? 'tools.hide' : 'tools.show')} aria-expanded={open} aria-controls="category-panel" onClick={(e) => {
        e.stopPropagation()
        setOpen(!open)
      }}>
        <span className="menu-toggle-circle">
          <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </button>
      <CategoryPicker category={tab} onChange={(value) => {
        setOpen(true)
        selectCategory(value === 'terrain' ? terrainCategory : value === 'trees' ? objectsCategory : value)
      }} />
      <div
        id="category-panel"
        className="category-panel"
        role="tabpanel"
        aria-labelledby={`category-tab-${tab}`}
      >
        {category !== 'buildings' && category !== 'infrastructure' && tab !== 'trees' && (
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
        {vegetation && (
          <>
            <section className="tool-section" aria-label={t('tools.planting')}>
              <ToolPicker variant="plant" tool={tool} onChange={chooseTool} />
              <span className="tool-divider" aria-hidden="true" />
              <TreeSide tree={tree} choice={choice} onChoice={pickChoice} />
            </section>
            {objectTabs}
            <TreePicker tree={tree} choice={choice} onChange={pickTree} />
          </>
        )}
        {(category === 'texts' || category === 'fences' || rock) && (
          <>
            {rock ? (
              <section className="tool-section" aria-label={t('tools.building')}>
                <ToolPicker variant="place" tool={tool} onChange={chooseTool} />
                <span className="tool-divider" aria-hidden="true" />
                <TreeSide tree={tree} choice={choice} onChoice={pickChoice} />
              </section>
            ) : category === 'texts' ? (
              <section className="tool-section" aria-label={t('tools.writing')}>
                <ToolPicker variant="write" tool={tool} onChange={chooseTool} />
                <span className="tool-divider" aria-hidden="true" />
                <TextSide style={textStyle} onChange={onTextStyle} />
              </section>
            ) : (
              <section className="tool-section" aria-label={t('tools.building')}>
                <ToolPicker variant="place" tool={tool} onChange={chooseTool} />
                <span className="tool-divider" aria-hidden="true" />
                <FenceSide fence={fence} onChange={pickFence} />
              </section>
            )}
            {objectTabs}
            <FencePicker material={category === 'fences' ? fence.material : undefined} onChange={(material) => {
              selectCategory('fences')
              pickFence({ material })
            }} />
            <TextPicker writing={category === 'texts' && tool === 'brush'} rock={rock} onPick={() => {
              selectCategory('texts')
              chooseTool('brush')
            }} onRock={() => {
              selectCategory('trees')
              pickTree('rock')
            }} />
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
