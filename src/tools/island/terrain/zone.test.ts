import { beforeEach, describe, expect, it } from 'vitest'
import i18n, { loadLanguage } from '@/i18n/i18n'
import { acreName, clampCell, zoneText } from './zone'

beforeEach(async () => {
  await loadLanguage('fr')
  await i18n.changeLanguage('fr')
})

describe('zone', () => {
  it('names acres as the game does', () => {
    expect(acreName(0, 0)).toBe('A1')
    expect(acreName(37, 60)).toBe('D3')
    expect(acreName(111, 95)).toBe('F7')
  })

  it('keeps cells on the grid', () => {
    expect(clampCell(-3, 120)).toEqual([0, 95])
  })

  it('describes one cell', () => {
    expect(zoneText([37, 60], [37, 60])).toBe('Case x 37, y 60 (parcelle D3)')
  })

  it('describes a zone in any drag direction', () => {
    expect(zoneText([44, 63], [30, 50])).toBe('Zone x 30 à 44, y 50 à 63, 15 × 14 cases (parcelles D2 à D3)')
    expect(zoneText([16, 16], [17, 18])).toBe('Zone x 16 à 17, y 16 à 18, 2 × 3 cases (parcelle B2)')
  })
})
