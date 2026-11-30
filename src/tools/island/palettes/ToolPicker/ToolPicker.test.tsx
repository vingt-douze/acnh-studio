import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ToolPicker } from './ToolPicker'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

describe('ToolPicker', () => {
  it('disables the eraser of the coast templates that have none', () => {
    const html = renderToStaticMarkup(createElement(ToolPicker, { variant: 'paint', tool: 'eraser', canErase: false, onChange: () => {} }))
    expect(html).toContain('aria-label="tools.brush" aria-pressed="true"')
    expect(html).toContain('aria-label="tools.eraser" aria-pressed="false" disabled=""')
  })

  it('keeps the ordinary eraser for painting cells', () => {
    const html = renderToStaticMarkup(createElement(ToolPicker, { variant: 'paint', tool: 'eraser', onChange: () => {} }))
    expect(html).toContain('aria-label="tools.eraser" aria-pressed="true"')
  })
})
