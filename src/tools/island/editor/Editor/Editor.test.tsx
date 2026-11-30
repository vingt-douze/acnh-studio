import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Editor } from './Editor'
import i18n, { loadLanguage } from '@/i18n/i18n'
import { createGrid } from '@/tools/island/terrain/grid'

beforeEach(async () => {
  vi.stubGlobal('window', { history: { state: {} }, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 })
  await loadLanguage('fr')
  await i18n.changeLanguage('fr')
})

afterEach(() => {
  vi.unstubAllGlobals()
  return i18n.changeLanguage('en')
})

function render(initialNotice?: string) {
  return renderToStaticMarkup(createElement(Editor, {
    island: { id: 'a', name: 'Bonbon', createdAt: 1, grid: createGrid(), revision: 2 },
    onOpen: () => {}, initialNotice,
  }))
}

it('announces discarded changes in the reloaded editor’s live region', () => {
  const message = 'L’île a changé dans un autre onglet. Les modifications non enregistrées ont été abandonnées.'
  const html = render(message)
  expect(html.match(/<div class="notice-area"[^>]*>.*?<\/div>/)?.[0]).toBe(`<div class="notice-area" role="status" aria-live="polite"><p class="notice">${message}</p></div>`)
})

it('keeps ordinary openings and automatic refreshes silent', () => {
  expect(render()).toContain('<div class="notice-area" role="status" aria-live="polite"></div>')
})

it('opens with the brush kept in the page history', () => {
  vi.stubGlobal('window', { ...window, history: { state: { islandPalette: { brushSize: 2, brushRounded: false } } } })
  expect(render()).toContain('<span class="brush-dimensions">2×2</span>')
})
