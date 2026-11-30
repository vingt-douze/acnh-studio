import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { COAST_PIECE_DEFS } from '@/tools/island/terrain/coastCatalog'
import { CategoryPicker } from '@/tools/island/palettes/CategoryPicker/CategoryPicker'
import { CoastGallery } from './CoastGallery'
import { Palette } from '@/tools/island/palettes/Palette'

vi.mock('react-i18next', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-i18next')>()),
  useTranslation: () => ({ t: (key: string) => key }),
}))

describe('Pro coast navigation', () => {
  it('keeps coast tools within the first tab instead of adding a category', () => {
    const props = { category: 'terrain' as const, onChange: () => {} }
    const html = renderToStaticMarkup(createElement(CategoryPicker, props))
    expect(html).not.toContain('category-tab-coast')
    expect(html.match(/role="tab"/g)).toHaveLength(5)
  })

  it('keeps Island Designer focused on cliffs and water', () => {
    const html = renderToStaticMarkup(createElement(Palette, { level: 1, category: 'terrain', free: false, onChange: () => {}, onCategory: () => {} }))
    expect(html).toContain('terrain.water')
    expect(html).not.toContain('terrain.other')
    expect(html).not.toContain('terrain.rock')
  })

  it('groups every painting tool in the first palette in Pro mode', () => {
    const html = renderToStaticMarkup(createElement(Palette, { level: 1, category: 'terrain', free: true, onChange: () => {}, onCategory: () => {} }))
    for (const label of ['terrain.level', 'terrain.island', 'terrain.water', 'terrain.sand', 'terrain.rock', 'terrain.tallRock', 'terrain.rockSlope']) expect(html).toContain(label)
    expect(html).not.toContain('terrain.other')
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1)
  })

  it('offers every edited catalog piece, the airport as one wide tile', () => {
    const html = renderToStaticMarkup(createElement(CoastGallery, { selected: 'W_Peninsula_01', filter: 'all', onFilter: () => {}, onChange: () => {} }))
    for (const piece of COAST_PIECE_DEFS) {
      if (piece.name === 'S_Airport_R_00') expect(html).not.toContain(`data-piece="${piece.name}"`)
      else expect(html).toContain(`data-piece="${piece.name}"`)
    }
    expect(html).toContain('class="coast-template coast-template-wide" data-piece="S_Airport_L_00"')
    expect(html).toContain('data-piece="W_Peninsula_01" aria-pressed="true"')
    expect(html).not.toContain('title=')
  })

  it('filters the gallery by side with buttons', () => {
    const html = renderToStaticMarkup(createElement(CoastGallery, { selected: 'W_Peninsula_01', filter: 'corners', onFilter: () => {}, onChange: () => {} }))
    expect(html).toContain('role="group" aria-label="coast.filter"')
    expect(html).toContain('aria-pressed="true">coast.corners')
    expect(html).toContain('data-piece="NW_Rocks_00"')
    expect(html).not.toContain('data-piece="W_Peninsula_01"')
  })
})
