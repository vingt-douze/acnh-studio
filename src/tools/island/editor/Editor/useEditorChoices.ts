import { useEffect, useRef, useState } from 'react'
import { FLOORS } from '@/tools/island/palettes/floor/floorTypes'
import type { WheelZoomModifier } from '@/tools/island/canvas/IslandCanvas/IslandCanvas'
import type { GridLines, RenderMode } from '@/tools/island/render/drawGrid'
import { BRUSHES, type ActiveTool, type Category, squareBrush } from '@/tools/island/terrain/brush'
import { BUILDING_TYPES, PLAYER_HOUSE_TILE, type BuildingType, type PlayerHouseType, isPlayerHouse } from '@/tools/island/terrain/buildings'
import { COAST_PIECE_DEFS } from '@/tools/island/terrain/coastCatalog'
import { COAST_FILTERS, type CoastFilter } from '@/tools/island/terrain/coastTemplates'
import { type FenceChoice, isFenceAxis, isFenceMaterial } from '@/tools/island/terrain/fences'
import { Floor } from '@/tools/island/terrain/grid'
import { BRIDGE_TYPES, DEFAULT_INFRA, INCLINE_TYPES, type InfraOptions, pickInfraType } from '@/tools/island/terrain/infrastructure'
import { type TextStyle, isTextSize } from '@/tools/island/terrain/texts'
import { type TreeChoice, type TreeType, isCrop, isDecorTree, isFlowerColor, isFruit, isTreeType } from '@/tools/island/terrain/trees'

type ViewOptions = { lines: GridLines; mode: RenderMode; overlay: boolean; margins: boolean; minimap: boolean; free: boolean; wheelZoomModifier: WheelZoomModifier }

const SAVED_CATEGORIES: readonly Category[] = ['water', 'rock', 'tallRock', 'rockSlope', 'sand', 'coastTemplate', 'floor', 'buildings', 'infrastructure', 'trees', 'texts', 'fences']
const TOOL_CATEGORIES: readonly Category[] = ['terrain', 'water', 'rock', 'tallRock', 'rockSlope', 'sand']
const FREE_CATEGORIES: readonly Category[] = ['rock', 'tallRock', 'rockSlope', 'sand', 'coastTemplate']

function isFreeCategory(category: Category): boolean {
  return FREE_CATEGORIES.includes(category)
}

function hasType<T extends string>(types: Record<T, unknown>, value: unknown): value is T {
  return typeof value === 'string' && Object.hasOwn(types, value)
}

export type EditorChoices = ReturnType<typeof useEditorChoices>

// Kept in the history of the page.
export function useEditorChoices() {
  const [level, setLevel] = useState(() => {
    const saved: unknown = window.history.state?.islandPalette?.level
    return [0, 1, 2, 3].find((level) => level === saved) ?? 1
  })
  const [category, setCategory] = useState<Category>(() => {
    const saved: unknown = window.history.state?.islandCategory
    return SAVED_CATEGORIES.find((c) => c === saved) ?? 'terrain'
  })
  const [terrainCategory, setTerrainCategory] = useState<Category>(() => {
    const saved: unknown = window.history.state?.islandPalette?.terrainCategory
    return saved === 'coastTemplate' ? saved : (TOOL_CATEGORIES.find((c) => c === saved) ?? 'terrain')
  })
  const [toolCategory, setToolCategory] = useState<Category>(() => {
    const saved: unknown = window.history.state?.islandPalette?.toolCategory
    return TOOL_CATEGORIES.find((c) => c === saved) ?? 'terrain'
  })
  const [objectsCategory, setObjectsCategory] = useState<Category>(() => {
    const saved: unknown = window.history.state?.islandPalette?.objectsCategory
    return saved === 'texts' || saved === 'fences' ? saved : 'trees'
  })
  // `trees`: the rock.
  const [decorCategory, setDecorCategory] = useState<Category>(() => {
    const saved: unknown = window.history.state?.islandPalette?.decorCategory
    return saved === 'fences' || saved === 'trees' ? saved : 'texts'
  })
  const [fence, setFence] = useState<FenceChoice>(() => {
    const { fenceMaterial, fenceAxis } = window.history.state?.islandPalette ?? {}
    return { material: isFenceMaterial(fenceMaterial) ? fenceMaterial : 'corral', axis: isFenceAxis(fenceAxis) ? fenceAxis : 'h' }
  })
  const [textStyle, setTextStyle] = useState<TextStyle>(() => {
    const saved: unknown = window.history.state?.islandPalette?.textSize
    return { size: isTextSize(saved) ? saved : 'medium' }
  })
  const [floor, setFloor] = useState<Floor>(() => {
    const saved: unknown = window.history.state?.islandPalette?.floor
    return FLOORS.find(({ floor }) => floor === saved)?.floor ?? Floor.Stone
  })
  const [buildingTile, setBuildingTile] = useState<BuildingType>(() => {
    const saved: unknown = window.history.state?.islandPalette?.building
    if (isPlayerHouse(saved)) return PLAYER_HOUSE_TILE
    return hasType(BUILDING_TYPES, saved) ? saved : 'nookShop'
  })
  const [house, setHouse] = useState<PlayerHouseType>(() => {
    const { building, house } = window.history.state?.islandPalette ?? {}
    if (isPlayerHouse(building)) return building
    return isPlayerHouse(house) ? house : PLAYER_HOUSE_TILE
  })
  const building = buildingTile === PLAYER_HOUSE_TILE ? house : buildingTile
  const [tree, setTree] = useState<TreeType>(() => {
    const saved: unknown = window.history.state?.islandPalette?.tree
    return isTreeType(saved) ? saved : 'hardwood'
  })
  // The rock is a tree of the Décor sub-tab: the Végétation sub-tab takes back the last plant.
  const [plant, setPlant] = useState<TreeType>(() => {
    const { tree, plant } = window.history.state?.islandPalette ?? {}
    return [plant, tree].find((type) => isTreeType(type) && !isDecorTree(type)) ?? 'hardwood'
  })
  const [choice, setChoice] = useState<TreeChoice>(() => {
    const { fruit, color, crop } = window.history.state?.islandPalette ?? {}
    return {
      fruit: isFruit(fruit) ? fruit : 'apple',
      color: isFlowerColor(color) ? color : 'pink',
      crop: isCrop(crop) ? crop : 'carrot',
    }
  })
  const [coastTemplate, setCoastTemplate] = useState(() => {
    const saved: unknown = window.history.state?.islandPalette?.coastTemplate
    if (saved === 'S_Airport_R_00') return 'S_Airport_L_00'
    return COAST_PIECE_DEFS.find((p) => p.name === saved)?.name ?? 'W_Peninsula_00'
  })
  const selectedCoastTemplate = COAST_PIECE_DEFS.find((p) => p.name === coastTemplate)!
  const [coastFilter, setCoastFilter] = useState<CoastFilter>(() => {
    const saved: unknown = window.history.state?.islandPalette?.coastFilter
    return COAST_FILTERS.find((f) => f === saved) ?? 'all'
  })
  // The coast templates have no eraser: a mouth is deleted like a building, by its selection.
  const canErase = category !== 'coastTemplate'
  const [infra, setInfra] = useState<InfraOptions>(() => {
    const state = window.history.state
    const bridge: unknown = state?.islandPalette?.bridge
    const incline: unknown = state?.islandPalette?.incline
    return {
      ...DEFAULT_INFRA,
      kind: state?.islandInfraKind === 'incline' ? 'incline' : DEFAULT_INFRA.kind,
      bridge: hasType(BRIDGE_TYPES, bridge) ? bridge : DEFAULT_INFRA.bridge,
      incline: hasType(INCLINE_TYPES, incline) ? incline : DEFAULT_INFRA.incline,
    }
  })
  const [tool, setTool] = useState<ActiveTool>(() => {
    const saved: unknown = window.history.state?.islandTool
    if (saved === 'eraser' && !canErase) return 'brush'
    return saved === 'eraser' || saved === 'cursor' ? saved : 'brush'
  })
  // The tool to take back when the selection made with it ends: clicking an object switches to the cursor while it is selected.
  const resumeTool = useRef<ActiveTool | null>(null)
  const [brush, setBrush] = useState(() => {
    const { brushSize, brushRounded } = window.history.state?.islandPalette ?? {}
    return Number.isInteger(brushSize) && brushSize >= 1 ? squareBrush(brushSize, brushRounded === true) : BRUSHES['3x3']
  })
  const [view, setView] = useState<ViewOptions>(() => {
    const saved = window.history.state?.islandView
    return {
      lines: { cells: saved?.lines?.cells !== false, acres: saved?.lines?.acres !== false },
      mode: saved?.mode === 'map' ? 'map' : 'plan',
      overlay: saved?.overlay === true,
      margins: saved?.margins !== false,
      minimap: saved?.minimap !== false,
      free: saved?.free === true,
      wheelZoomModifier: saved?.wheelZoomModifier === 'option' ? 'option' : 'command',
    }
  })

  useEffect(() => {
    window.history.replaceState({
      ...window.history.state,
      islandView: view,
      islandInfraKind: infra.kind,
      islandPalette: { level, floor, building, house, tree, plant, ...choice, coastTemplate, coastFilter, terrainCategory, toolCategory, objectsCategory, decorCategory, textSize: textStyle.size, fenceMaterial: fence.material, fenceAxis: fence.axis, bridge: infra.bridge, incline: infra.incline, brushSize: brush.size, brushRounded: brush.rounded },
      islandTool: tool,
    }, '')
  }, [view, level, floor, building, house, tree, plant, choice, coastTemplate, coastFilter, terrainCategory, toolCategory, objectsCategory, decorCategory, textStyle, fence, infra.kind, infra.bridge, infra.incline, tool, brush.size, brush.rounded])

  function toggleLines(name: keyof GridLines) {
    setView((current) => ({ ...current, lines: { ...current.lines, [name]: !current.lines[name] } }))
  }

  function toggleMode() {
    setView((current) => ({ ...current, mode: current.mode === 'map' ? 'plan' : 'map' }))
  }

  // A new tab starts with its main tool, not the cursor.
  function selectCategory(value: Category) {
    if (value === 'coastTemplate' && tool === 'eraser') chooseTool('brush')
    else armTool()
    if (TOOL_CATEGORIES.includes(value)) setToolCategory(value)
    if (TOOL_CATEGORIES.includes(value) || value === 'coastTemplate') setTerrainCategory(value)
    if (value === 'trees' || value === 'texts' || value === 'fences') setObjectsCategory(value)
    if (value === 'texts' || value === 'fences') setDecorCategory(value)
    setCategory(value)
    const state = window.history.state
    if (state?.islandCategory !== value) {
      window.history.replaceState({ ...state, islandCategory: value }, '')
    }
  }

  // Outside Pro mode, a hidden choice falls back to the nearest one shown.
  function changeFree(value: boolean) {
    setView((current) => ({ ...current, free: value }))
    if (value) return
    if (isFreeCategory(category)) selectCategory('terrain')
    if (isFreeCategory(terrainCategory)) setTerrainCategory('terrain')
    if (isFreeCategory(toolCategory)) setToolCategory('terrain')
    if (level === 0) setLevel(1)
    if (BUILDING_TYPES[building].section === 'fixed') setBuildingTile('nookShop')
  }

  function selectLevel(value: number) {
    setLevel(value)
    selectCategory('terrain')
  }

  function pickCoastTemplate(name: string) {
    setCoastTemplate(name)
    selectCategory('coastTemplate')
  }

  function pickFloor(value: Floor) {
    armTool()
    setFloor(value)
  }

  function pickBuilding(value: BuildingType) {
    armTool()
    setBuildingTile(value)
  }

  function pickHouse(value: PlayerHouseType) {
    armTool()
    setHouse(value)
  }

  function pickTree(value: TreeType) {
    armTool()
    setTree(value)
    if (isDecorTree(value)) setDecorCategory('trees')
    else setPlant(value)
  }

  function selectVegetation() {
    selectCategory('trees')
    setTree(plant)
  }

  function selectDecor() {
    selectCategory(decorCategory)
    if (decorCategory === 'trees') setTree('rock')
  }

  function pickChoice(value: TreeChoice) {
    armTool()
    setChoice(value)
  }

  function pickTextStyle(value: Partial<TextStyle>) {
    setTextStyle((current) => ({ ...current, ...value }))
  }

  function pickFence(value: Partial<FenceChoice>) {
    armTool()
    setFence((current) => ({ ...current, ...value }))
  }

  function pickInfra(index: number) {
    armTool()
    setInfra((current) => pickInfraType(current, index))
  }

  function chooseTool(value: ActiveTool) {
    resumeTool.current = null
    setTool(value)
  }

  // A pick in the palette (click or digit) leaves the cursor for the brush, or the build tool.
  function armTool() {
    chooseTool(tool === 'cursor' ? 'brush' : tool)
  }

  function handleSelection(selected: boolean) {
    if (selected) {
      if (tool === 'cursor') return
      resumeTool.current = tool
      setTool('cursor')
    } else if (resumeTool.current) {
      setTool(resumeTool.current)
      resumeTool.current = null
    }
  }

  return {
    level, category, terrainCategory, toolCategory, objectsCategory, decorCategory, textStyle, fence, floor, buildingTile, setBuildingTile, house, building, tree, choice,
    coastTemplate, selectedCoastTemplate, coastFilter, setCoastFilter, canErase, infra, setInfra, tool, resumeTool, brush, setBrush,
    view, setView, toggleLines, toggleMode, selectCategory, changeFree, selectLevel, pickCoastTemplate, pickFloor, pickBuilding,
    pickHouse, pickTree, selectVegetation, selectDecor, pickChoice, pickTextStyle, pickFence, pickInfra, chooseTool, handleSelection,
  }
}
