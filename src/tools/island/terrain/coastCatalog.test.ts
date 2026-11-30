import { describe, expect, it } from 'vitest'
import { COAST_LAYOUTS, COAST_PIECE_DEFS, COAST_SLOTS } from './coastCatalog'

describe('coast catalog', () => {
  it('holds the 78 coast pieces and the 36 coast layouts of the game', () => {
    expect(COAST_PIECE_DEFS).toHaveLength(78)
    expect(COAST_LAYOUTS).toHaveLength(36)
    expect(Object.keys(COAST_SLOTS)).toHaveLength(22)
  })

  it('gives every piece 16 × 16 cells of covers, tall rock and slope', () => {
    for (const piece of COAST_PIECE_DEFS) {
      expect(Object.keys(piece)).toEqual(['name', 'category', 'covers', 'tall', 'slopes'])
      for (const line of piece.covers) expect(line).toMatch(/^[0-5]{48}$/)
      for (const line of [...piece.tall, ...piece.slopes]) expect(line).toMatch(/^[0-5]{16}$/)
      expect([piece.covers, piece.tall, piece.slopes].map((rows) => rows.length)).toEqual([16, 16, 16])
    }
  })

  it('has at least one piece for every category a layout uses', () => {
    const categories = new Set(COAST_PIECE_DEFS.map((p) => p.category))
    for (const layout of COAST_LAYOUTS) for (const category of Object.values(layout.slots)) expect(categories).toContain(category)
  })
})
