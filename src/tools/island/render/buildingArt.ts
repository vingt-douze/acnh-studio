import ableSistersUrl from '@/tools/island/assets/buildings/able-sisters.svg'
import ableSistersMapUrl from '@/tools/island/assets/buildings/able-sisters-map.svg'
import airportUrl from '@/tools/island/assets/buildings/airport.svg'
import airportMapUrl from '@/tools/island/assets/buildings/airport-map.svg'
import campsiteUrl from '@/tools/island/assets/buildings/campsite.svg'
import campsiteMapUrl from '@/tools/island/assets/buildings/campsite-map.svg'
import nookShopUrl from '@/tools/island/assets/buildings/nook-shop.svg'
import nookShopMapUrl from '@/tools/island/assets/buildings/nook-shop-map.svg'
import hotelUrl from '@/tools/island/assets/buildings/hotel.svg'
import hotelMapUrl from '@/tools/island/assets/buildings/hotel-map.svg'
import museumUrl from '@/tools/island/assets/buildings/museum.svg'
import museumMapUrl from '@/tools/island/assets/buildings/museum-map.svg'
import playerHouseUrl from '@/tools/island/assets/buildings/player-house.svg'
import playerHouseMapUrl from '@/tools/island/assets/buildings/player-house-map.svg'
import playerHouseSmallUrl from '@/tools/island/assets/buildings/player-house-small.svg'
import playerHouseTinyUrl from '@/tools/island/assets/buildings/player-house-tiny.svg'
import playerTentUrl from '@/tools/island/assets/buildings/player-tent.svg'
import playerTentMapUrl from '@/tools/island/assets/buildings/player-tent-map.svg'
import residentServicesUrl from '@/tools/island/assets/buildings/resident-services.svg'
import residentServicesMapUrl from '@/tools/island/assets/buildings/resident-services-map.svg'
import villagerHouseUrl from '@/tools/island/assets/buildings/villager-house.svg'
import villagerHouseMapUrl from '@/tools/island/assets/buildings/villager-house-map.svg'
import { type BuildingType, buildingSurfaceParts } from '@/tools/island/terrain/buildings'
import { Floor, type Grid } from '@/tools/island/terrain/grid'

// As wide as `inner`, else the footprint, and overflowing upwards when taller.
export const BUILDING_ART: Partial<Record<BuildingType, string>> = {
  museum: museumUrl,
  nookShop: nookShopUrl,
  villagerHouse: villagerHouseUrl,
  airport: airportUrl,
  ableSisters: ableSistersUrl,
  campsite: campsiteUrl,
  playerTent: playerTentUrl,
  playerHouseTiny: playerHouseTinyUrl,
  playerHouseSmall: playerHouseSmallUrl,
  playerHouse: playerHouseUrl,
  residentServices: residentServicesUrl,
  // Symmetric, so one drawing for both sides of the pier.
  hotelPierEast: hotelUrl,
  hotelPierWest: hotelUrl,
}

const PLAYER_HOUSE_MAP_ART = { url: playerHouseMapUrl, width: 5.75 }
// On the game map the icon centre is 5.5 rows above the walkway, over the front of the hotel.
const HOTEL_MAP_ART = { url: hotelMapUrl, width: 7.25, offsetY: 0.5 }
const BUILDING_MAP_ART: Partial<Record<BuildingType, { url: string; width: number; offsetY?: number }>> = {
  ableSisters: { url: ableSistersMapUrl, width: 7.25 },
  airport: { url: airportMapUrl, width: 7.25 },
  campsite: { url: campsiteMapUrl, width: 7.5 },
  hotelPierEast: HOTEL_MAP_ART,
  hotelPierWest: HOTEL_MAP_ART,
  museum: { url: museumMapUrl, width: 7.25 },
  nookShop: { url: nookShopMapUrl, width: 7.25 },
  playerTent: { url: playerTentMapUrl, width: 4.5 },
  playerHouseTiny: PLAYER_HOUSE_MAP_ART,
  playerHouseSmall: PLAYER_HOUSE_MAP_ART,
  playerHouse: PLAYER_HOUSE_MAP_ART,
  // Measured on the game map: the icon centre is 3.6 rows below the top of the plaza.
  residentServices: { url: residentServicesMapUrl, width: 7.25, offsetY: 0.6 },
  villagerHouse: { url: villagerHouseMapUrl, width: 4.5 },
}

// Floor behind the SVG, with one border around all surface parts. The airport deck keeps the plain fill of the pier: same wood in game.
export const BUILDING_FLOOR: Partial<Record<BuildingType, { fill: string; border: string }>> = {
  residentServices: { fill: '#e5a984', border: '#c58b68' },
}

// The map icon stays centred on `inner`.
export const BUILDING_ART_BOX: Partial<Record<BuildingType, { x: number; y: number; width: number; height: number }>> = {
  // Only the building, at the back right of its deck.
  airport: { x: 4, y: 3, width: 5.5, height: 3.5 },
}

// Paths under a building are hidden, not removed: moving the building shows them again. The front row stays visible.
export function visibleFloors(grid: Grid, out: Grid['floors']): Grid['floors'] {
  out.set(grid.floors)
  for (const { type, x, y } of grid.buildings) {
    for (const p of buildingSurfaceParts(type)) {
      const x0 = Math.max(0, x + p.x)
      const x1 = Math.min(grid.width, x + p.x + p.width)
      if (x0 >= x1) continue
      for (let cy = y + p.y; cy < y + p.y + p.height; cy++) out.fill(Floor.None, cy * grid.width + x0, cy * grid.width + x1)
    }
  }
  return out
}

const images = new Map<string, HTMLImageElement>()

function loadImage(url: string): HTMLImageElement {
  let image = images.get(url)
  if (!image) {
    image = new Image()
    image.src = url
    images.set(url, image)
  }
  return image
}

function loadedImage(url: string | undefined): HTMLImageElement | undefined {
  if (!url) return undefined
  const image = loadImage(url)
  return image.complete && image.naturalWidth > 0 ? image : undefined
}

export function buildingImage(type: BuildingType): HTMLImageElement | undefined {
  return loadedImage(BUILDING_ART[type])
}

export function buildingMapImage(type: BuildingType): { image: HTMLImageElement; width: number; offsetY: number } | undefined {
  const art = BUILDING_MAP_ART[type]
  if (!art) return undefined
  const image = loadedImage(art.url)
  if (image) return { image, width: art.width, offsetY: art.offsetY ?? 0 }
}

export function loadBuildingArt(): Promise<void> {
  const urls = new Set([...Object.values(BUILDING_ART), ...Object.values(BUILDING_MAP_ART).map(({ url }) => url)])
  return Promise.all(
    Array.from(urls, (url) => loadImage(url).decode().catch(() => {})),
  ).then(() => {})
}
