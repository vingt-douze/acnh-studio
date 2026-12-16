import bambooUrl from '@/tools/island/assets/trees/bamboo.svg'
import bushUrl from '@/tools/island/assets/trees/bush.svg'
import cedarUrl from '@/tools/island/assets/trees/cedar.svg'
import carrotUrl from '@/tools/island/assets/trees/crops/carrot.svg'
import potatoUrl from '@/tools/island/assets/trees/crops/potato.svg'
import pumpkinUrl from '@/tools/island/assets/trees/crops/pumpkin.svg'
import sugarcaneUrl from '@/tools/island/assets/trees/crops/sugarcane.svg'
import tomatoUrl from '@/tools/island/assets/trees/crops/tomato.svg'
import wheatUrl from '@/tools/island/assets/trees/crops/wheat.svg'
import blackUrl from '@/tools/island/assets/trees/flowers/black.svg'
import orangeFlowersUrl from '@/tools/island/assets/trees/flowers/orange.svg'
import pinkUrl from '@/tools/island/assets/trees/flowers/pink.svg'
import redUrl from '@/tools/island/assets/trees/flowers/red.svg'
import whiteUrl from '@/tools/island/assets/trees/flowers/white.svg'
import yellowUrl from '@/tools/island/assets/trees/flowers/yellow.svg'
import appleUrl from '@/tools/island/assets/trees/fruit/apple.svg'
import cherryUrl from '@/tools/island/assets/trees/fruit/cherry.svg'
import orangeUrl from '@/tools/island/assets/trees/fruit/orange.svg'
import peachUrl from '@/tools/island/assets/trees/fruit/peach.svg'
import pearUrl from '@/tools/island/assets/trees/fruit/pear.svg'
import hardwoodUrl from '@/tools/island/assets/trees/hardwood.svg'
import palmUrl from '@/tools/island/assets/trees/palm.svg'
import rockUrl from '@/tools/island/assets/trees/rock.svg'
import weedsUrl from '@/tools/island/assets/trees/weeds.svg'
import type { Crop, FlowerColor, Fruit, TreeType, TreeVariety } from '@/tools/island/terrain/trees'

// Trees 3.6 cells wide, crowns 2.4 to 3.2 cells.
// The bush 1.4 cells wide, the weeds, crops, flowers and the rock 1.2.
const TREE_ART: Record<Exclude<TreeType, 'fruit' | 'flowers' | 'crops'>, string> = {
  hardwood: hardwoodUrl,
  cedar: cedarUrl,
  palm: palmUrl,
  bamboo: bambooUrl,
  bush: bushUrl,
  weeds: weedsUrl,
  rock: rockUrl,
}
const FRUIT_ART: Record<Fruit, string> = {
  apple: appleUrl,
  pear: pearUrl,
  orange: orangeUrl,
  cherry: cherryUrl,
  peach: peachUrl,
}
const FLOWER_ART: Record<FlowerColor, string> = {
  red: redUrl,
  yellow: yellowUrl,
  white: whiteUrl,
  orange: orangeFlowersUrl,
  pink: pinkUrl,
  black: blackUrl,
}
const CROP_ART: Record<Crop, string> = {
  carrot: carrotUrl,
  potato: potatoUrl,
  pumpkin: pumpkinUrl,
  sugarcane: sugarcaneUrl,
  tomato: tomatoUrl,
  wheat: wheatUrl,
}

export function treeArt(type: TreeType, { fruit = 'apple', color = 'pink', crop = 'carrot' }: TreeVariety = {}): string {
  if (type === 'fruit') return FRUIT_ART[fruit]
  if (type === 'flowers') return FLOWER_ART[color]
  if (type === 'crops') return CROP_ART[crop]
  return TREE_ART[type]
}

// `foot`: the shadow centre in the drawing, drawn at `footInCell` of its cell.
type ArtSize = { width: number; height: number; foot: number; footInCell: number }
const TREE_SIZE: ArtSize = { width: 3.6, height: 4.32, foot: 168 / 180, footInCell: 0.7 }
const PLANT_SIZE: ArtSize = { width: 1.2, height: 1, foot: 44 / 50, footInCell: 0.85 }
const ART_SIZE: Record<TreeType, ArtSize> = {
  hardwood: TREE_SIZE,
  cedar: TREE_SIZE,
  palm: TREE_SIZE,
  fruit: TREE_SIZE,
  bamboo: TREE_SIZE,
  bush: { width: 1.4, height: 1.2, foot: 53 / 60, footInCell: 0.85 },
  weeds: PLANT_SIZE,
  crops: PLANT_SIZE,
  flowers: PLANT_SIZE,
  rock: { width: 1.2, height: 1.04, foot: 45 / 52, footInCell: 0.85 },
}
// Drawn while the SVG loads.
const TREE_COLORS: Record<TreeType, string> = {
  hardwood: '#519d55',
  cedar: '#307a4f',
  palm: '#3ba946',
  fruit: '#519d55',
  bamboo: '#6ca53b',
  bush: '#519d55',
  weeds: '#6fa84d',
  crops: '#7a4e2c',
  flowers: '#f29ac0',
  rock: '#a3a6ad',
}

const images = new Map<string, HTMLImageElement>()

function treeImage(url: string): HTMLImageElement | undefined {
  let image = images.get(url)
  if (!image) {
    image = new Image()
    image.src = url
    images.set(url, image)
  }
  return image.complete && image.naturalWidth > 0 ? image : undefined
}

export function loadTreeArt(): Promise<void> {
  const urls = [...Object.values(TREE_ART), ...Object.values(FRUIT_ART), ...Object.values(FLOWER_ART), ...Object.values(CROP_ART)]
  return Promise.all(
    urls.map((url) => {
      treeImage(url)
      return images.get(url)?.decode().catch(() => {})
    }),
  ).then(() => {})
}

export function drawTree(
  ctx: CanvasRenderingContext2D,
  type: TreeType,
  x: number,
  y: number,
  s: number,
  alpha: number,
  variety?: TreeVariety,
): void {
  ctx.save()
  ctx.globalAlpha = alpha
  const image = treeImage(treeArt(type, variety))
  if (image) {
    const { width, height, foot, footInCell } = ART_SIZE[type]
    ctx.drawImage(image, (x + 0.5 - width / 2) * s, (y + footInCell - foot * height) * s, width * s, height * s)
  } else {
    ctx.fillStyle = TREE_COLORS[type]
    ctx.beginPath()
    ctx.arc((x + 0.5) * s, (y + 0.5) * s, 0.45 * s, 0, 2 * Math.PI)
    ctx.fill()
  }
  ctx.restore()
}
