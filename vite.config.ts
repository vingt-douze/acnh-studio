import { watch } from 'node:fs'
import { copyFile, readFile, rename, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { islandStore } from './scripts/islandStore.ts'

const DATA_DIR = fileURLToPath(new URL('./data', import.meta.url))
const PIECES_FILE = fileURLToPath(new URL('./data/coast-pieces.json', import.meta.url))
// The layers the coast workshop paints, 16 rows each: 3 covers per cell, then the tall rock and the slope of each cell.
const isPieceLayers = (value: unknown): value is { covers: string[]; tall: string[]; slopes: string[] } => {
  const rows = (list: unknown, pattern: RegExp) => Array.isArray(list) && list.length === 16 && list.every((row) => typeof row === 'string' && pattern.test(row))
  const layers = value as Record<string, unknown> | null
  return !!layers && rows(layers.covers, /^[0-5]{48}$/) && rows(layers.tall, /^[0-5]{16}$/) && rows(layers.slopes, /^[0-5]{16}$/)
}
// Dev-only API: the islands are saved to data/. The published app keeps them in IndexedDB (src/tools/island/storage/store.ts).
function islandStorage(): Plugin {
  return {
    name: 'island-storage',
    configureServer(server) {
      // data/ is not watched, but Vite keeps the pieces it read: a change from the workshop, an agent or git must reach the next load.
      const graph = server.environments.client.moduleGraph
      const dropPieces = () => graph.getModulesByFile(PIECES_FILE)?.forEach((mod) => graph.invalidateModule(mod))
      watch(dirname(PIECES_FILE), (_, name) => name === basename(PIECES_FILE) && dropPieces()).unref()
      server.middlewares.use('/api/store', islandStore(DATA_DIR))
      // The coast workshop (/island/lab) saves one piece per request. One write at a time: each reads the file again.
      let writes = Promise.resolve()
      server.middlewares.use('/api/coast-pieces', async (req, res) => {
        const name = decodeURIComponent(req.url?.slice(1) ?? '')
        if (req.method !== 'PUT') {
          res.statusCode = 405
          res.end()
          return
        }
        const chunks: Buffer[] = []
        for await (const chunk of req) chunks.push(chunk)
        let layers: unknown
        try {
          layers = JSON.parse(Buffer.concat(chunks).toString())
        } catch {
          layers = undefined
        }
        if (!isPieceLayers(layers)) {
          res.statusCode = 400
          res.end()
          return
        }
        const { covers, tall, slopes } = layers
        const write = writes.then(async () => {
          const pieces: { name: string }[] = JSON.parse(await readFile(PIECES_FILE, 'utf8'))
          const piece = pieces.find((p) => p.name === name)
          if (!piece) return 404
          Object.assign(piece, { covers, tall, slopes })
          await writeFile(PIECES_FILE + '.tmp', JSON.stringify(pieces, null, 2) + '\n')
          await rename(PIECES_FILE + '.tmp', PIECES_FILE)
          dropPieces()
          return 204
        })
        writes = write.then(() => {}, () => {})
        res.statusCode = await write.catch(() => 500)
        res.end()
      })
    },
  }
}

// Vercel serves 404.html with a 404 status: an unknown URL still shows the hub.
function notFoundPage(): Plugin {
  return {
    name: 'not-found-page',
    apply: 'build',
    writeBundle: ({ dir = 'dist' }) => copyFile(join(dir, 'index.html'), join(dir, '404.html')),
  }
}

export default defineConfig(({ isPreview }) => ({
  plugins: [react(), !process.env.VITEST && islandStorage(), notFoundPage()],
  appType: isPreview ? 'mpa' : 'spa',
  resolve: { tsconfigPaths: true },
  server: { watch: { ignored: ['**/data/**'] } },
  build: {
    rolldownOptions: {
      input: [
        fileURLToPath(new URL('./index.html', import.meta.url)),
        fileURLToPath(new URL('./island.html', import.meta.url)),
      ],
    },
    // The licenses of the bundled packages, published at /licenses.txt.
    license: { fileName: 'licenses.txt' },
  },
  // Image imports compete for CPU and exceed their timeouts with more workers.
  test: { maxWorkers: 2 },
}))
