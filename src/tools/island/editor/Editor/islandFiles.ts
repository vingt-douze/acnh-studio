import type { TFunction } from 'i18next'
import { importHappyIsland, importHappyPicture, readHappyIsland } from '@/tools/island/import/happyIsland'
import { importScreenshot } from '@/tools/island/import/importScreenshot'
import { cropOverlay } from '@/tools/island/import/overlay'
import { readPicture } from '@/tools/island/import/readPicture'
import { type IslandFile, islandInfo, parseIsland } from '@/tools/island/storage/islandApi'
import { readSave } from '@/tools/island/storage/pngSave'
import type { Grid } from '@/tools/island/terrain/grid'
import { shortcutKeys } from '@/tools/island/ui/shortcutKeys'

// `name`: the one saved in an export of Island Studio.
export type Imported = { grid: Grid; notice: string; overlay?: Blob; name?: string }

export async function readImport(file: File, t: TFunction, showNotice: (text: string) => void): Promise<Imported | undefined> {
  if (isJson(file)) {
    const imported = readExport(await file.text(), t)
    if (!imported) showNotice(t('notices.unreadableSave'))
    return imported
  }
  try {
    const saved = await readSave(file)
    const imported = saved === undefined ? undefined : readExport(saved, t)
    if (imported) return imported
  } catch {
    // A damaged compressed save still leaves the PNG pixels available for import.
  }
  const picture = await readPicture(file)
  const happyIsland = picture && readHappyIsland(picture)
  if (happyIsland) {
    const result = importHappyIsland(happyIsland)
    if ('grid' in result) return { grid: result.grid, notice: t('notices.happyIsland', { undo: shortcutKeys('⌘Z') }), overlay: await cropOverlay(picture) }
  }
  const happyPicture = picture ? importHappyPicture(picture) : undefined
  if (picture && happyPicture && 'grid' in happyPicture) {
    return { grid: happyPicture.grid, notice: t('notices.happyPicture', { undo: shortcutKeys('⌘Z') }), overlay: await cropOverlay(picture) }
  }
  const result = picture ? importScreenshot(picture) : undefined
  if (!picture || !result) return void showNotice(t('notices.unreadableImage'))
  if ('error' in result) return void showNotice(t('notices.fullScreenshot'))
  return { grid: result.grid, notice: t('notices.imported', { undo: shortcutKeys('⌘Z') }), overlay: await cropOverlay(picture) }
}

function readExport(text: string, t: TFunction): Imported | undefined {
  try {
    const file = JSON.parse(text) as IslandFile
    return { grid: parseIsland(file), notice: t('notices.loaded', { undo: shortcutKeys('⌘Z') }), name: islandInfo(file).name.trim() || undefined }
  } catch {
    return undefined
  }
}

export function download(file: Blob, extension: string, t: TFunction) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = `${t('notices.exportFilename', { date: new Date().toLocaleDateString('sv-SE') })}.${extension}`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url))
}

export function isJson(file: File) {
  return file.type === 'application/json' || file.name.toLowerCase().endsWith('.json')
}
