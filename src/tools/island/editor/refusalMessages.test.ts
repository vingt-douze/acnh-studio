import { beforeEach, describe, expect, it } from 'vitest'
import i18n, { loadLanguage } from '@/i18n/i18n'
import { buildingRefusalMessage, infraRefusalMessage } from './refusalMessages'

beforeEach(async () => {
  await loadLanguage('fr')
  await i18n.changeLanguage('fr')
})


describe('refusal messages', () => {
  it('uses the active language outside React', async () => {
    await i18n.changeLanguage('en')
    expect(infraRefusalMessage('limit', 'bridge')).toBe('Limit reached: the game allows up to 10 bridges.')
  })
  it('gives the limit of the whole group', () => {
    expect(buildingRefusalMessage('limit', 'playerTent')).toBe('Limite atteinte : le jeu permet 8 maisons de joueur au maximum.')
    expect(buildingRefusalMessage('limit', 'villagerHouse')).toBe('Limite atteinte : le jeu permet 10 maisons d’habitant au maximum.')
    expect(infraRefusalMessage('limit', 'incline')).toBe('Limite atteinte : le jeu permet 10 rampes au maximum.')
  })

  it('names the obstacle', () => {
    expect(buildingRefusalMessage('notFlat', 'museum')).toMatch(/falaise/)
    expect(infraRefusalMessage('noAccess', 'bridge')).toMatch(/2 rangées/)
  })
})
