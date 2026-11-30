import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import '@/i18n/i18n'
import { StartWindow } from './StartWindow'

it('includes all three island previews in the first render', () => {
  const html = renderToStaticMarkup(createElement(StartWindow, {
    open: true, free: false, onStart: () => {}, onImport: () => {}, onCancel: () => {},
  }))

  expect(html.match(/<canvas\b/g) ?? []).toHaveLength(3)
  expect(html).not.toContain('start-art-empty')
})

it('offers cancellation below the creation choices', () => {
  const html = renderToStaticMarkup(createElement(StartWindow, {
    open: true, free: false, onStart: () => {}, onImport: () => {}, onCancel: () => {},
  }))

  expect(html).toContain('class="start-button start-cancel">Cancel</button>')
})

it('disables all creation choices and cancellation while leaving', () => {
  const html = renderToStaticMarkup(createElement(StartWindow, {
    open: true, free: false, busy: true, onStart: () => {}, onImport: () => {}, onCancel: () => {},
  }))

  expect(html.match(/<button[^>]*disabled=""/g) ?? []).toHaveLength(4)
})
