import { describe, expect, it } from 'vitest'
import { COAST_LAYOUTS } from './coastCatalog'
import { applyGuideChoice, basicIsland, compatibleLayouts, completeGuide, GUIDE_SLOTS, seaGrid, slotChoices } from './coastGuide'
import { ACRE_SIZE, Cover } from './grid'

const names = (choice: { pieces: object }) => Object.values(choice.pieces).map((p: { name: string }) => p.name)

describe('new island grids', () => {
  it('lays only sea', () => {
    expect(seaGrid().island.every((c) => c === Cover.None)).toBe(true)
  })

  it('lays a band of sand around grass', () => {
    const grid = basicIsland()
    const at = (x: number, y: number) => [grid.island[y * grid.width + x], grid.beach[y * grid.width + x]]
    expect(at(0, 40)).toEqual([Cover.None, Cover.None])
    expect(at(8, 40)).toEqual([Cover.None, Cover.Full])
    expect(at(20, 40)).toEqual([Cover.Full, Cover.None])
    expect(at(13, 13)).not.toEqual([Cover.Full, Cover.None])
  })
})

describe('coast guide', () => {
  it('offers the airport only where a layout lays it', () => {
    const airport = (slot: Parameters<typeof slotChoices>[1]) => slotChoices({}, slot).filter((c) => names(c).includes('S_Airport_L_00'))
    expect(airport('W1')).toHaveLength(0)
    expect(airport('S0')).toHaveLength(1)
    expect(airport('S1')).toHaveLength(2)
  })

  it('keeps the layouts of the chosen acres', () => {
    const grid = basicIsland()
    grid.coastGuide = {}
    const [choice] = slotChoices({}, 'S1').filter((c) => names(c).includes('S_Airport_L_00') && c.pieces.S1?.name === 'S_Airport_L_00')
    expect(applyGuideChoice(grid, choice)).toBeUndefined()
    expect(grid.coastGuide).toEqual({ S1: 'S_Airport_L_00', S2: 'S_Airport_R_00' })
    const layouts = compatibleLayouts(grid.coastGuide)
    expect(layouts.length).toBeGreaterThan(0)
    expect(layouts.length).toBeLessThan(COAST_LAYOUTS.length)
  })

  it('resets the acres a second airport breaks', () => {
    const grid = basicIsland()
    grid.coastGuide = {}
    applyGuideChoice(grid, slotChoices({}, 'S0').find((c) => names(c).includes('S_Airport_L_00'))!)
    const moved = slotChoices(grid.coastGuide, 'S3').find((c) => c.pieces.S3?.name === 'S_Airport_L_00')!
    expect(moved.resets).toEqual(['S0', 'S1'])
    expect(applyGuideChoice(grid, moved)).toBeUndefined()
    expect(grid.coastGuide).toEqual({ S3: 'S_Airport_L_00', S4: 'S_Airport_R_00' })
  })

  it('completes the island with one layout', () => {
    const grid = basicIsland()
    grid.coastGuide = {}
    expect(completeGuide(grid, () => 0.5)).toBeUndefined()
    expect(GUIDE_SLOTS.every((slot) => grid.coastGuide![slot])).toBe(true)
    expect(compatibleLayouts(grid.coastGuide)).not.toHaveLength(0)
    expect(grid.mouths.length).toBeGreaterThan(0)
  })

  it('replaces a river mouth', () => {
    const grid = basicIsland()
    grid.coastGuide = {}
    completeGuide(grid, () => 0)
    const river = GUIDE_SLOTS.find((slot) => grid.coastGuide![slot]!.includes('River'))!
    const other = slotChoices(grid.coastGuide, river).find((c) => !names(c).some((n) => n.includes('River')))!
    expect(applyGuideChoice(grid, other)).toBeUndefined()
    const rivers = Object.values(grid.coastGuide!).filter((name) => name.includes('River'))
    expect(grid.mouths).toHaveLength(rivers.length)
    expect(grid.mouths.length).toBeLessThan(2)
  })

  it('draws again only the acres of the last draw', () => {
    const grid = basicIsland()
    grid.coastGuide = {}
    const hand = slotChoices(grid.coastGuide, 'W0')[0]
    applyGuideChoice(grid, hand)
    completeGuide(grid, () => 0)
    expect(grid.guideDrawn).not.toContain('W0')
    expect(grid.guideDrawn).toHaveLength(GUIDE_SLOTS.length - Object.keys(hand.pieces).length)
    completeGuide(grid, () => 0.99)
    expect(grid.coastGuide!.W0).toBe(names(hand)[0])
    const picked = slotChoices(grid.coastGuide!, 'N2').find((c) => c.resets.length === 0)!
    applyGuideChoice(grid, picked)
    expect(grid.guideDrawn).not.toContain('N2')
  })

  it('lays rocks on the north row of the basic island', () => {
    const grid = basicIsland()
    expect(grid.rocks.slice(0, ACRE_SIZE * grid.width).some((c) => c !== Cover.None)).toBe(true)
  })
})
