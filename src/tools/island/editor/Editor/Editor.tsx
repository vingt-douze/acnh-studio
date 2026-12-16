import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import i18n from '@/i18n/i18n'
import { changeLanguage, getLanguagePreference, LanguageLoadError } from '@/i18n/language'
import { type CanvasHandle, IslandCanvas, type View } from '@/tools/island/canvas/IslandCanvas/IslandCanvas'
import { CoastGuideBar } from '@/tools/island/palettes/coast/CoastGuideBar/CoastGuideBar'
import { CoastGuidePicker, type GuideTarget } from '@/tools/island/palettes/coast/CoastGuidePicker/CoastGuidePicker'
import { EditorControls } from '@/tools/island/editor/EditorControls/EditorControls'
import { EditorMenu } from '@/tools/island/editor/EditorMenu/EditorMenu'
import { FLOORS } from '@/tools/island/palettes/floor/floorTypes'
import { Help } from '@/tools/island/windows/Help/Help'
import { HistoryButtons } from '@/tools/island/editor/HistoryButtons/HistoryButtons'
import { Notice, type NoticeMessage } from '@/tools/island/editor/Notice/Notice'
import { pieceRefusalMessage } from '@/tools/island/editor/refusalMessages'
import { Settings } from '@/tools/island/windows/Settings/Settings'
import { type StartChoice, StartWindow } from '@/tools/island/windows/StartWindow/StartWindow'
import { IslandNameWindow, type NameRequest } from '@/tools/island/windows/StartWindow/IslandNameWindow'
import { startIsland } from '@/tools/island/windows/StartWindow/startIslands'
import { IslandNameBubble } from '@/tools/island/editor/IslandNameBubble/IslandNameBubble'
import { IslandPicker } from '@/tools/island/windows/IslandPicker/IslandPicker'
import { type MinimapHandle, Minimap } from '@/tools/island/canvas/Minimap/Minimap'
import { ViewControls } from '@/tools/island/canvas/ViewControls/ViewControls'
import { ZoneTool } from '@/tools/island/canvas/ZoneTool/ZoneTool'
import type { GridLines } from '@/tools/island/render/drawGrid'
import { renderIsland } from '@/tools/island/render/exportImage'
import { type IslandInfo, type SavedIsland, createIsland, islandFile, listIslands, loadIsland } from '@/tools/island/storage/islandApi'
import type { OpenedIsland } from '@/tools/island/storage/openIsland'
import { embedSave } from '@/tools/island/storage/pngSave'
import { squareBrush, type ActiveTool, type Category } from '@/tools/island/terrain/brush'
import { BUILDING_SHORTCUTS, PLAYER_HOUSE_TILE, mirrorOf, stepHouseSize } from '@/tools/island/terrain/buildings'
import { applyGuideChoice, completeGuide, type GuideChoice } from '@/tools/island/terrain/coastGuide'
import type { PieceRefusal } from '@/tools/island/terrain/coastPieces'
import { stepVariant } from '@/tools/island/terrain/coastPieces'
import { templateFamily } from '@/tools/island/terrain/coastTemplates'
import type { Grid } from '@/tools/island/terrain/grid'
import { rotateInfra, stepBridgeSize } from '@/tools/island/terrain/infrastructure'
import { type Snapshot, createHistory, record, redo, restore, snapshot, undo } from '@/tools/island/terrain/history'
import { readPicture } from '@/tools/island/import/readPicture'
import { cropOverlay } from '@/tools/island/import/overlay'
import { FENCE_SHORTCUTS, fenceTurns, stepFenceMaterial } from '@/tools/island/terrain/fences'
import { type TextStyle, stepTextSize } from '@/tools/island/terrain/texts'
import { TREE_SHORTCUTS, isDecorTree, stepChoice } from '@/tools/island/terrain/trees'
import { type Imported, download, isJson, readImport } from './islandFiles'
import { useEditorChoices } from './useEditorChoices'
import { useIslandSession } from './useIslandSession'
import './Editor.css'

type Naming = NameRequest & ({ choice: StartChoice } | { imported: Imported })

// W is a pan key: water takes H.
const CATEGORY_KEYS: Record<string, Category> = { t: 'terrain', h: 'water', f: 'floor', i: 'infrastructure' }
const TOOL_KEYS: Record<string, ActiveTool> = { b: 'brush', e: 'eraser', v: 'cursor' }
const LINE_KEYS: Record<string, keyof GridLines> = { g: 'cells', p: 'acres' }
const NOTICE_MS = 3500
// The longest droplet of BubbleDrops: 70 ms of delay and 520 ms of life.
const PANELS_OPENING_MS = 600

type Props = {
  island: SavedIsland
  initialOverlay?: ImageBitmap
  initialView?: View
  // The first island since the editor loaded: its panels open as game bubbles with their droplets, all together. Not
  // on an island switch.
  opening?: boolean
  announce?: boolean
  initialNotice?: string
  onOpen: (opened: OpenedIsland, view?: View, announce?: boolean, notice?: string) => void
}

// One island per mount: IslandHost gives each island its own key, so every save below goes to the island it started on.
export function Editor({ island, initialOverlay, initialView, opening = false, announce, initialNotice, onOpen }: Props) {
  const { id, grid } = island
  // A ref, so that the saves already queued take a new name too.
  const info = useRef<IslandInfo>({ name: island.name, createdAt: island.createdAt, ...(island.welcome ? { welcome: true } : {}) })
  const [name, setName] = useState(island.name)
  const [welcome, setWelcome] = useState(island.welcome === true)
  const [naming, setNamingState] = useState<Naming | null>(null)
  const namingOpen = useRef(false)
  const [guidePick, setGuidePick] = useState<GuideTarget | null>(null)
  const { t } = useTranslation()
  const [languagePreference, setLanguagePreference] = useState(getLanguagePreference)
  const [languageLoading, setLanguageLoading] = useState(false)
  const history = useRef(createHistory())
  const beforeStroke = useRef<Snapshot | null>(null)
  const [canUndoRedo, setCanUndoRedo] = useState({ undo: false, redo: false })
  const [overlayImage, setOverlayImage] = useState<ImageBitmap | null>(initialOverlay ?? null)
  const canvas = useRef<CanvasHandle>(null)
  const minimap = useRef<MinimapHandle | null>(null)
  const shownView = useRef<Parameters<MinimapHandle['show']> | null>(null)
  const [dialog, setDialog] = useState<'help' | 'settings' | null>(null)
  const [notice, setNotice] = useState<NoticeMessage | null>(() => initialNotice ? { text: initialNotice, id: 1 } : null)
  const [zoneView, setZoneView] = useState<View | null>(null)
  // Ends after the droplets, so a panel shown later, such as the minimap, opens without them.
  const [panelsOpening, setPanelsOpening] = useState(opening)

  useEffect(() => {
    if (!panelsOpening) return
    const timer = setTimeout(() => setPanelsOpening(false), PANELS_OPENING_MS)
    return () => clearTimeout(timer)
  }, [panelsOpening])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  const choices = useEditorChoices()
  const {
    level, category, floor, buildingTile, setBuildingTile, house, building, tree, choice, selectedCoastTemplate,
    canErase, infra, setInfra, tool, resumeTool, brush, setBrush, view, setView, toggleLines, toggleMode, selectCategory,
    changeFree, selectLevel, pickCoastTemplate, pickFloor, pickBuilding, pickHouse, pickTree, pickChoice, pickInfra, chooseTool,
    handleSelection, textStyle, pickTextStyle, fence, pickFence,
  } = choices
  const { lines, mode, margins, free, wheelZoomModifier } = view

  const {
    revision, status, switching, saveQueue, obsolete, leaving, refreshPending,
    save, requestRefresh, reset, leave, stepIsland, renameOne, duplicate, deleteOne, cancelCreation, track,
  } = useIslandSession({ island, info, setName, beforeStroke, namingOpen, canvas, showNotice, onOpen })

  // The next action hides the message of the previous one.
  function handleStrokeStart() {
    setNotice(null)
    if (grid) beforeStroke.current = snapshot(grid)
  }

  function changeTextStyle(style: Partial<TextStyle>) {
    pickTextStyle(style)
    canvas.current?.styleSelection(style)
  }

  // A new id restarts the timer and the animation, even for the same text twice.
  function showNotice(text: string) {
    setNotice((current) => ({ text, id: (current?.id ?? 0) + 1 }))
  }

  function handleStrokeEnd() {
    if (!grid || !beforeStroke.current) return
    const changed = record(history.current, grid, beforeStroke.current)
    beforeStroke.current = null
    if (!changed) {
      if (refreshPending.current) requestRefresh()
      return
    }
    syncHistory()
    save(grid)
  }

  function handleStrokeCancel() {
    if (!grid || !beforeStroke.current) return
    restore(grid, beforeStroke.current)
    beforeStroke.current = null
    if (refreshPending.current) requestRefresh()
  }

  function syncHistory() {
    const { undo, redo } = history.current
    setCanUndoRedo({ undo: undo.length > 0, redo: redo.length > 0 })
  }

  function applyHistory(action: typeof undo) {
    if (!grid || beforeStroke.current || leaving.current || obsolete.current || !action(history.current, grid)) return
    syncHistory()
    save(grid)
  }

  // The file is read first, then the name window asks where it goes. An exported image loads
  // its save when readable, an export of Happy Island Designer its map, or its pixels once the map is lost. Any other image is read as
  // a screenshot of the game.
  async function importFile(file: File) {
    setDialog(null)
    if (!grid || beforeStroke.current) return
    const imported = await readImport(file, t, showNotice)
    if (!imported || leaving.current || obsolete.current) return
    const defaultName = t('islands.defaultName')
    setNaming(welcome
      ? { back: false, name: imported.name ?? name, imported }
      : { back: false, name: imported.name ?? defaultName, current: name, imported })
  }

  // Only the screenshot shown over the island changes: the island stays as it is.
  async function importOverlay(file: File) {
    setDialog(null)
    const picture = await readPicture(file)
    if (!picture) return showNotice(t('notices.unreadableImage'))
    const png = await cropOverlay(picture)
    if (!png) return showNotice(t('notices.noMap'))
    setOverlayImage(await createImageBitmap(png))
    setView((current) => ({ ...current, overlay: true }))
    await save(grid, png)
    if (!obsolete.current) showNotice(t('notices.overlayReplaced'))
  }

  // One step of the history. The screenshot of the last import goes, or the new island's picture replaces it.
  async function replaceIsland(grid: Grid, { grid: loaded, notice, overlay }: Imported, chosen: string) {
    setOverlayImage(overlay ? await createImageBitmap(overlay) : null)
    setView((current) => ({ ...current, overlay: false }))
    const before = snapshot(grid)
    restore(grid, snapshot(loaded))
    nameIsland(chosen)
    if (record(history.current, grid, before)) syncHistory()
    save(grid, overlay ?? null)
    showNotice(notice)
  }

  function importAsNew({ grid: loaded, overlay }: Imported, chosen: string) {
    void leave(async () => {
      return createIsland(chosen, loaded, overlay)
    }, undefined, true)
  }

  function confirmName(chosen: string, asNew: boolean) {
    if (!naming || leaving.current || obsolete.current) return
    setNaming(null)
    if ('choice' in naming) return start(naming.choice, chosen)
    if (asNew) return importAsNew(naming.imported, chosen)
    track(replaceIsland(grid, naming.imported, chosen))
  }

  function setNaming(request: Naming | null) {
    namingOpen.current = request !== null
    setNamingState(request)
    if (!request && refreshPending.current) requestRefresh()
  }

  async function exportFile() {
    setDialog(null)
    if (!grid) return
    const png = await renderIsland(grid, lines, mode, margins)
    if (!png) return showNotice(t('notices.exportError'))
    download(await embedSave(png, JSON.stringify(islandFile(grid, info.current))), 'png', t)
  }

  function exportJson() {
    setDialog(null)
    if (!grid) return
    download(new Blob([JSON.stringify(islandFile(grid, info.current))], { type: 'application/json' }), 'json', t)
  }

  function startImport(file: File, overlay = false) {
    if (leaving.current || obsolete.current) return
    track(overlay ? importOverlay(file) : importFile(file))
  }

  // The start of a new island, outside the history: ⌘Z never brings back the empty sea.
  function start(choice: StartChoice, chosen: string) {
    const loaded = startIsland('basic')
    if (choice === 'guide') loaded.coastGuide = {}
    restore(grid, snapshot(loaded))
    if (choice !== 'guide') changeFree(true)
    nameIsland(chosen)
    save(grid)
  }

  function nameIsland(chosen: string) {
    info.current = { name: chosen, createdAt: info.current.createdAt }
    setName(chosen)
    setWelcome(false)
  }

  function changeGuide(change: () => PieceRefusal | undefined) {
    const before = snapshot(grid)
    const refusal = change()
    if (refusal) return showNotice(pieceRefusalMessage(refusal))
    if (!record(history.current, grid, before)) return
    syncHistory()
    save(grid)
  }

  function pickGuide(choice: GuideChoice) {
    changeGuide(() => applyGuideChoice(grid, choice))
  }

  function finishGuide() {
    changeGuide(() => {
      delete grid.coastGuide
      delete grid.guideDrawn
      return undefined
    })
  }

  function toggleOverlay() {
    if (overlayImage) setView((current) => ({ ...current, overlay: !current.overlay }))
  }

  // C is the zone tool, a dev tool: keep it out of the help.
  // Digits and the keys to the right of P use e.code so their positions work on AZERTY too.
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (leaving.current || obsolete.current || dialog || welcome || naming || guidePick || (e.target instanceof Element && e.target.closest('dialog, input, select, textarea, [contenteditable="true"]'))) return
      const key = e.key.toLowerCase()
      if (e.altKey && !(e.metaKey || e.ctrlKey || e.shiftKey) && (key === 'arrowup' || key === 'arrowdown')) {
        e.preventDefault()
        if (!e.repeat) stepIsland(key === 'arrowup' ? -1 : 1)
        return
      }
      if (!(e.metaKey || e.ctrlKey)) {
        if (e.altKey) return
        if (canvas.current?.holdPanKey(e.code)) {
          e.preventDefault()
          return
        }
        if (key === 'delete' || key === 'backspace') {
          if (!e.repeat && canvas.current?.deleteSelection()) e.preventDefault()
          return
        }
        const stepsHouse = category === 'buildings' && buildingTile === PLAYER_HOUSE_TILE
        const stepsTree = category === 'trees' && (tree === 'fruit' || tree === 'flowers' || tree === 'crops')
        if (!e.shiftKey && (category !== 'buildings' && category !== 'trees' || stepsHouse || stepsTree) && (e.code === 'BracketLeft' || e.code === 'BracketRight')) {
          e.preventDefault()
          if (e.repeat) return
          const step = e.code === 'BracketLeft' ? -1 : 1
          if (stepsHouse) {
            pickHouse(stepHouseSize(house, step))
            return
          }
          if (category === 'texts') {
            changeTextStyle({ size: stepTextSize(textStyle.size, step) })
            return
          }
          if (category === 'fences') {
            const material = stepFenceMaterial(fence.material, step)
            if (material) pickFence({ material })
            return
          }
          const next = category === 'trees' && stepChoice(tree, choice, step)
          if (next) {
            pickChoice(next)
            return
          }
          if (category === 'infrastructure') {
            setInfra((current) => stepBridgeSize(current, step))
            return
          }
          if (category === 'coastTemplate') {
            const { pieces } = templateFamily(selectedCoastTemplate)
            const index = Math.max(0, pieces.indexOf(selectedCoastTemplate))
            pickCoastTemplate(pieces[stepVariant(index, step, pieces.length)].name)
            return
          }
          setBrush((current) => {
            const size = current.size + step
            return size < 1 ? current : squareBrush(size, current.rounded)
          })
          return
        }
        if (key === 'escape' && zoneView) {
          setZoneView(null)
          return
        }
        if (key === 'c' && !e.repeat) setZoneView(zoneView ? null : (canvas.current?.viewport() ?? null))
        if (key === 'escape') {
          if (tool !== 'cursor') chooseTool('cursor')
          else {
            resumeTool.current = null
            canvas.current?.clearSelection()
          }
          return
        }
        if (key === '?') setDialog('help')
        if (key === 't') selectLevel(level)
        else if (CATEGORY_KEYS[key]) selectCategory(CATEGORY_KEYS[key])
        const placing = category === 'buildings' || category === 'infrastructure' || category === 'trees' || category === 'texts' || category === 'fences' || !canErase
        if (TOOL_KEYS[key] && !(placing && key === 'e')) chooseTool(TOOL_KEYS[key])
        if (category === 'infrastructure' && key === 'r' && !e.repeat) setInfra(rotateInfra)
        if (category === 'buildings' && key === 'r' && !e.repeat) setBuildingTile(mirrorOf)
        if (category === 'fences' && key === 'r' && !e.repeat && fenceTurns(fence.material)) pickFence({ axis: fence.axis === 'h' ? 'v' : 'h' })
        if (LINE_KEYS[key]) toggleLines(LINE_KEYS[key])
        if (key === 'm') toggleMode()
        if (key === 'o') toggleOverlay()
        if (key === '-') canvas.current?.zoomOut()
        if (key === '+' || key === '=') canvas.current?.zoomIn()
        if (e.code === 'Digit0' || e.code === 'Numpad0') canvas.current?.fit()
        const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)
        if (!digit || e.shiftKey) return
        const n = Number(digit[1])
        if (category === 'floor') pickFloor(FLOORS[n - 1].floor)
        else if (category === 'infrastructure') pickInfra(n - 1)
        else if (category === 'buildings') {
          if (n <= BUILDING_SHORTCUTS.length) pickBuilding(BUILDING_SHORTCUTS[n - 1])
        }
        else if (category === 'trees' && !isDecorTree(tree)) {
          if (n <= TREE_SHORTCUTS.length) pickTree(TREE_SHORTCUTS[n - 1])
        }
        // The text and the rock have no digit: the digits of the Décor sub-tab go to the fences.
        else if (category === 'texts' || category === 'fences' || category === 'trees') {
          if (n > FENCE_SHORTCUTS.length) return
          selectCategory('fences')
          pickFence({ material: FENCE_SHORTCUTS[n - 1] })
        }
        else if (n <= 3) selectLevel(n)
        return
      }
      if (key === ',' && !e.altKey && !e.shiftKey) {
        e.preventDefault()
        if (!e.repeat) setDialog('settings')
        return
      }
      const action = key === 'z' ? (e.shiftKey ? redo : undo) : key === 'y' ? redo : null
      if (!action) return
      e.preventDefault()
      applyHistory(action)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  })

  return (
    // Chrome focuses a clicked button, and a later shortcut key then shows its focus ring.
    // Keyboard clicks and dialog buttons keep their focus so dialogs can return it when they close.
    <main
      className={switching || obsolete.current ? 'switching' : panelsOpening ? 'opening' : undefined}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault()
      }}
      onDrop={(e) => {
        const file = e.dataTransfer.files[0]
        if (!file || (!file.type.startsWith('image/') && !isJson(file))) return
        e.preventDefault()
        startImport(file)
      }}
      onClick={(e) => {
        if (obsolete.current) requestRefresh()
        if (e.detail === 0) return
        const button = (e.target as Element).closest('button')
        if (button && !button.matches('[aria-haspopup="dialog"], dialog button')) button.blur()
      }}
    >
      <IslandCanvas
        ref={canvas}
        initialView={initialView}
        grid={grid}
        level={level}
        category={category}
        floor={floor}
        building={building}
        tree={tree}
        variety={choice}
        textStyle={textStyle}
        fence={fence}
        coastTemplate={selectedCoastTemplate}
        infra={infra}
        tool={tool}
        brush={brush}
        lines={lines}
        mode={mode}
        overlay={view.overlay && overlayImage ? overlayImage : undefined}
        margins={margins}
        free={free}
        wheelZoomModifier={wheelZoomModifier}
        onStrokeStart={handleStrokeStart}
        onStrokeEnd={handleStrokeEnd}
        onStrokeCancel={handleStrokeCancel}
        onSelectionChange={handleSelection}
        onRefuse={showNotice}
        onGuidePick={setGuidePick}
        onViewChange={(...shown) => {
          shownView.current = shown
          minimap.current?.show(...shown)
        }}
      />
      {zoneView && <ZoneTool grid={grid} viewport={zoneView} onCopy={showNotice} />}
      <EditorMenu opening={panelsOpening} choices={choices} grid={grid} saveError={status === 'error'} onHome={() => void leave(async () => 'hub')} onTextStyle={changeTextStyle} />
      <HistoryButtons
        opening={panelsOpening}
        canUndo={canUndoRedo.undo}
        canRedo={canUndoRedo.redo}
        onUndo={() => applyHistory(undo)}
        onRedo={() => applyHistory(redo)}
      />
      <ViewControls
        opening={panelsOpening}
        islands={<>
          <IslandPicker
            current={{ id, name, grid, revision }}
            onList={async () => {
              await saveQueue.current
              return listIslands()
            }}
            onOpen={(target) => void leave(async () => {
              const island = await loadIsland(target)
              if (!island) throw new Error('Island not found')
              return island
            })}
            onCreate={() => void leave(() => createIsland(t('islands.defaultName')))}
            onRename={renameOne}
            onDuplicate={duplicate}
            onDelete={deleteOne}
          />
          {announce && <IslandNameBubble name={name || t('islands.defaultName')} />}
        </>}
        minimap={view.minimap && (
          <Minimap
            ref={(handle) => {
              minimap.current = handle
              if (handle && shownView.current) handle.show(...shownView.current)
            }}
            grid={grid}
            revision={revision}
            onMove={(x, y) => canvas.current?.centerOn(x, y)}
          />
        )}
        lines={lines}
        onToggleLines={toggleLines}
        mode={mode}
        onToggleMode={toggleMode}
        overlay={overlayImage ? view.overlay : undefined}
        onToggleOverlay={toggleOverlay}
        onZoomIn={() => canvas.current?.zoomIn()}
        onZoomOut={() => canvas.current?.zoomOut()}
        onFit={() => canvas.current?.fit()}
      />
      {grid.coastGuide && <CoastGuideBar guide={grid.coastGuide} drawn={grid.guideDrawn} onComplete={() => changeGuide(() => completeGuide(grid))} onFinish={finishGuide} />}
      {guidePick && grid.coastGuide && (
        <CoastGuidePicker key={guidePick.slot} guide={grid.coastGuide} target={guidePick} onPick={pickGuide} onClose={() => setGuidePick(null)} />
      )}
      <Notice message={notice} />
      <EditorControls opening={panelsOpening} onSettings={() => setDialog('settings')} onHelp={() => setDialog('help')} />
      <Help open={dialog === 'help'} wheelZoomModifier={wheelZoomModifier} free={free} onClose={() => setDialog(null)} />
      <Settings
        open={dialog === 'settings'}
        languagePreference={languagePreference}
        languageLoading={languageLoading}
        onChangeLanguage={(language) => {
          setLanguageLoading(true)
          void changeLanguage(language)
            .then(() => setLanguagePreference(getLanguagePreference()))
            .catch((error: unknown) => {
              setLanguagePreference(getLanguagePreference())
              showNotice(i18n.t(error instanceof LanguageLoadError ? 'settings.languageLoadError' : 'settings.languageError'))
            })
            .finally(() => setLanguageLoading(false))
        }}
        margins={margins}
        minimap={view.minimap}
        free={free}
        hasOverlay={overlayImage !== null}
        wheelZoomModifier={wheelZoomModifier}
        onChangeMargins={(margins) => setView((current) => ({ ...current, margins }))}
        onChangeMinimap={(minimap) => setView((current) => ({ ...current, minimap }))}
        onChangeFree={changeFree}
        onChangeWheelZoomModifier={(wheelZoomModifier) => setView((current) => ({ ...current, wheelZoomModifier }))}
        onImport={(file) => startImport(file)}
        onImportOverlay={(file) => startImport(file, true)}
        onExport={() => void exportFile()}
        onExportJson={exportJson}
        onReset={reset}
        onClose={() => setDialog(null)}
      />
      <StartWindow open={welcome} free={free} busy={switching} onStart={(choice) => setNaming({ back: true, name, choice })} onImport={(file) => startImport(file)} onCancel={() => void cancelCreation()} />
      <IslandNameWindow request={naming} onConfirm={confirmName} onCancel={() => setNaming(null)} />
    </main>
  )
}
