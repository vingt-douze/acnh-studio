import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { toBlob } from 'html-to-image'
import { IslandStudioIcon } from '@/hub/IslandStudioIcon/IslandStudioIcon'
import { type IslandFile, listIslands, parseIsland } from '@/tools/island/storage/islandApi'
import { drawGrid } from '@/tools/island/render/drawGrid'
import { loadBuildingArt } from '@/tools/island/render/buildingArt'
import fallbackIsland from './island.json'
import './Thumbnail.css'

export default function Thumbnail() {
  const artwork = useRef<HTMLDivElement>(null)
  const islandCanvas = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => { document.title = 'Thumbnail' }, [])

  useEffect(() => {
    let ignore = false
    void Promise.all([listIslands(), loadBuildingArt()]).then(([islands]) => {
      if (ignore) return
      const grid = islands.find((island) => island.name === 'Island Thumb')?.grid
        ?? parseIsland(fallbackIsland as IslandFile)
      const canvas = islandCanvas.current!
      const ctx = canvas.getContext('2d')!
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.save()
      ctx.scale(2, 2)
      // Frame the south-east coast; the rest of the island extends beyond the thumbnail.
      ctx.translate(-520, -500)
      drawGrid(ctx, grid, 10, { cells: false, acres: false }, 'map', undefined, false, false)
      ctx.restore()
      setReady(true)
    }).catch(() => { if (!ignore) setLoadError(true) })
    return () => { ignore = true }
  }, [])

  async function exportPng() {
    if (!artwork.current) return
    setExporting(true)
    setError(false)
    try {
      await document.fonts.ready
      const png = await toBlob(artwork.current, {
        width: 1200,
        height: 630,
        pixelRatio: 1,
        // Firefox copies the preview's resolved centering margin into the exported clone.
        style: { margin: '0' },
      })
      if (!png) throw new Error('PNG encoding failed')
      const url = URL.createObjectURL(png)
      const link = document.createElement('a')
      link.href = url
      link.download = 'og-image.png'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url))
    } catch {
      setError(true)
    } finally {
      setExporting(false)
    }
  }

  return (
    <main className="thumbnail-workshop">
      <header className="thumbnail-toolbar">
        <Link to="/">← ACNH Studio</Link>
        <h1>Thumbnail</h1>
        <span>1200 × 630 px</span>
        <button type="button" onClick={exportPng} disabled={!ready || exporting}>
          {!ready && !loadError ? 'Loading…' : exporting ? 'Exporting…' : 'Export PNG'}
        </button>
        {loadError && <p role="alert">Unable to load “Island Thumb”.</p>}
        {error && <p role="alert">Export failed. Try again.</p>}
      </header>
      <div className="thumbnail-preview">
        <div ref={artwork} className="thumbnail-artwork" role="img" aria-label="Island Studio">
          <svg className="thumbnail-scenery" viewBox="0 0 1200 630" aria-hidden="true">
            <defs>
              <path id="thumbnail-cloud" d="M40 110C-10 110-15 76 28 66C28 36 61 22 88 33C107-10 165-10 186 30C216 22 245 38 246 62C276 53 309 68 307 87C337 82 364 94 360 108C356 125 317 129 283 125C251 144 197 145 165 132C123 143 75 136 59 125C48 124 42 119 40 110Z" />
              <path id="thumbnail-wave" d="M-10 0Q-3-1 0-11Q3-1 10 0Z" />
            </defs>
            <g fill="#fffae4" fillOpacity="0.48">
              <use href="#thumbnail-cloud" transform="translate(672 36) scale(0.7)" />
              <use href="#thumbnail-cloud" transform="translate(900 -82) scale(1.2)" />
              <use href="#thumbnail-cloud" transform="translate(1080 304) scale(0.9)" />
              <use href="#thumbnail-cloud" transform="translate(450 498) scale(1.25)" />
            </g>
            <g fill="#55c7b0">
              {[
                { x: 635, y: 166, marks: 3 },
                { x: 635, y: 447, marks: 3 },
                { x: 235, y: 552, marks: 4 },
                { x: 250, y: 586, marks: 6 },
              ].map(({ x, y, marks }) => (
                <g key={y} transform={`translate(${x} ${y})`}>
                  {Array.from({ length: marks }, (_, i) => <use key={i} href="#thumbnail-wave" x={i * 32} />)}
                </g>
              ))}
            </g>
          </svg>
          <canvas ref={islandCanvas} className="thumbnail-island" width={1240} height={940} aria-hidden="true" />
          <div className="thumbnail-brand">
            <IslandStudioIcon seaColor="#66cbb8" />
            <span className="thumbnail-name">Island Studio</span>
          </div>
        </div>
      </div>
    </main>
  )
}
