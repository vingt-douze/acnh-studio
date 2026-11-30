import { randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const ID = '[0-9A-Za-z-]+'
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

async function write(path: string, body: Buffer): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  const temporary = `${path}.${randomUUID()}.tmp`
  await writeFile(temporary, body)
  await rename(temporary, path)
}

// Dev storage uses the same compare-and-write rule as IndexedDB. Async file operations must stay in one queue per island.
export function islandStore(dataDir: string) {
  const islandsDir = join(dataDir, 'islands')
  const pending = new Map<string, Promise<void>>()

  function storeFile(key: string): { path: string; png: boolean } | undefined {
    const [, kind, id] = new RegExp(`^(island|overlay):(${ID})$`).exec(key) ?? []
    if (kind) return { path: join(islandsDir, `${id}.${kind === 'island' ? 'json' : 'png'}`), png: kind === 'overlay' }
    if (key === 'currentIsland') return { path: join(dataDir, 'current-island.json'), png: false }
  }

  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const key = decodeURIComponent(req.url!.split('?')[0].replace(/^\//, ''))
    if (key === '' && req.method === 'GET') {
      const names = await readdir(islandsDir).catch(() => [])
      const keys = names.flatMap((name) => {
        const [, id, ext] = new RegExp(`^(${ID})\\.(json|png)$`).exec(name) ?? []
        return id ? [`${ext === 'json' ? 'island' : 'overlay'}:${id}`] : []
      })
      if (await readFile(join(dataDir, 'current-island.json')).then(() => true, () => false)) keys.push('currentIsland')
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(keys))
      return
    }
    const file = storeFile(key)
    if (!file) {
      res.statusCode = 404
      res.end()
      return
    }
    if (req.method === 'POST' && !key.startsWith('island:')) {
      res.statusCode = 405
      res.end()
      return
    }
    if (req.method === 'POST' && req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
      res.statusCode = 415
      res.end()
      return
    }
    const queueKey = key.replace(/^overlay:/, 'island:')
    const run = (pending.get(queueKey) ?? Promise.resolve()).catch(() => {}).then(async () => {
      if (req.method === 'GET') {
        try {
          const body = await readFile(file.path)
          res.setHeader('Content-Type', file.png ? 'image/png' : 'application/json')
          res.end(body)
        } catch {
          res.statusCode = 404
          res.end()
        }
        return
      }
      if (req.method === 'PUT' || req.method === 'POST') {
        const chunks: Buffer[] = []
        for await (const chunk of req) chunks.push(Buffer.from(chunk))
        const body = Buffer.concat(chunks)
        if (req.method === 'POST' && key.startsWith('island:')) {
          let change: { expected: number | null; value: { revision: number } | null; overlay?: string | null }
          let overlay: Buffer | null | undefined
          try {
            change = JSON.parse(body.toString())
            if (change.expected !== null && (!Number.isSafeInteger(change.expected) || change.expected < 0)) throw new Error()
            if (change.value !== null && change.value.revision !== (change.expected ?? 0) + 1) throw new Error()
            if (change.expected === null && change.value === null) throw new Error()
            if (change.overlay !== undefined && change.overlay !== null) {
              overlay = Buffer.from(change.overlay, 'base64')
              if (!overlay.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error()
            } else overlay = change.overlay
          } catch {
            res.statusCode = 400
            res.end()
            return
          }
          const current = await readFile(file.path).then((bytes) => JSON.parse(bytes.toString()) as { revision?: number }, (error) => {
            if (error.code !== 'ENOENT') throw error
            return undefined
          })
          if ((current ? current.revision : null) !== change.expected) {
            res.statusCode = 409
            res.end()
            return
          }
          const reference = file.path.replace(/\.json$/, '.png')
          if (!change.value || overlay === null) await rm(reference, { force: true })
          else if (overlay) await write(reference, overlay)
          if (change.value) await write(file.path, Buffer.from(JSON.stringify(change.value)))
          else await rm(file.path, { force: true })
        } else {
          let valid = !file.png || body.subarray(0, 8).equals(PNG_SIGNATURE)
          try {
            if (!file.png) JSON.parse(body.toString())
          } catch { valid = false }
          if (!valid) {
            res.statusCode = 400
            res.end()
            return
          }
          await write(file.path, body)
        }
        res.statusCode = 204
        res.end()
        return
      }
      if (req.method === 'DELETE') {
        await rm(file.path, { force: true })
        res.statusCode = 204
        res.end()
        return
      }
      res.statusCode = 405
      res.end()
    })
    pending.set(queueKey, run)
    try {
      await run
    } catch {
      res.statusCode = 500
      res.end()
    } finally {
      if (pending.get(queueKey) === run) pending.delete(queueKey)
    }
  }
}
