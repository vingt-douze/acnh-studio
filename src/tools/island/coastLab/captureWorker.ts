import { importScreenshot } from '@/tools/island/import/importScreenshot'
import { findFrame } from '@/tools/island/import/picture'
import { ACRE_SIZE } from '@/tools/island/terrain/grid'
import { islandAcres } from './islandAcres'

// `null` once every screenshot is read.
export type CaptureMessage = { name: string; number: string; acre: [number, number]; image: ImageBitmap }

// Each screenshot takes about a second to import, so a worker reads them away from the page.
const files = import.meta.glob<string>('@/tools/island/import/captures/*.jpg', { query: '?url', import: 'default', eager: true })

const sent = new Set<string>()
for (const [path, url] of Object.entries(files)) {
  const bitmap = await createImageBitmap(await (await fetch(url)).blob())
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0)
  const picture = ctx.getImageData(0, 0, bitmap.width, bitmap.height)
  const frame = findFrame(picture)
  const result = importScreenshot(picture)
  if (!frame || !('grid' in result)) continue
  const number = path.split('/').pop()!.replace(/\.jpg$/, '')
  for (const [name, acre] of islandAcres(result.grid, result.coast)) {
    if (sent.has(name)) continue
    sent.add(name)
    const size = ACRE_SIZE * frame.pitch
    const image = await createImageBitmap(bitmap, frame.x + acre[0] * frame.pitch, frame.y + acre[1] * frame.pitch, size, size)
    self.postMessage({ name, number, acre, image } satisfies CaptureMessage, { transfer: [image] })
  }
}
self.postMessage(null)
