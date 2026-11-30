import { describe, expect, it } from 'vitest'
import { Water } from './grid'
import {
  DEFAULT_INFRA,
  type Point,
  bridgeCells,
  bridgeContains,
  bridgeShape,
  fromAxis,
  inclineShape,
  rotateInfra,
  stepBridgeSize,
  toAxis,
} from './infrastructure'

function bounds(corners: Point[]) {
  const xs = corners.map(([x]) => x)
  const ys = corners.map(([, y]) => y)
  return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) }
}

describe('bridge geometry', () => {
  it('turns the axis frames back and forth', () => {
    for (const axis of ['ns', 'ew', 'nwse', 'nesw'] as const) {
      expect(fromAxis(axis, ...toAxis(axis, 3.5, 7.25))).toEqual([3.5, 7.25])
    }
  })

  it('spans the water plus one row of land at each end, 4 cells wide', () => {
    for (const length of [3, 4, 5] as const) {
      expect(bounds(bridgeShape({ axis: 'ns', length, u: 7, v: 5 }).corners)).toEqual({ x: 5, y: 7, width: 4, height: length + 2 })
      expect(bounds(bridgeShape({ axis: 'ew', length, u: 7, v: 5 }).corners)).toEqual({ x: 7, y: 5, width: length + 2, height: 4 })
    }
  })

  it('needs land at both ends and water between them', () => {
    const cells = bridgeCells({ axis: 'ns', length: 3, u: 7, v: 5 })
    expect(cells).toHaveLength(20)
    const rowWater = (y: number) => [...new Set(cells.filter((c) => c.y === y).map((c) => c.water))]
    expect([7, 8, 9, 10, 11].map(rowWater)).toEqual([[Water.Dry], [Water.Full], [Water.Full], [Water.Full], [Water.Dry]])
  })

  it('needs a row of bank triangles facing each other on each side of a diagonal river', () => {
    const cells = bridgeCells({ axis: 'nwse', length: 3, u: 9, v: -3 })
    const near = cells.filter((c) => c.water === Water.SE)
    const far = cells.filter((c) => c.water === Water.NW)
    // Banks 5 apart in x + y: 2.5√2 cells.
    expect(near.every((c) => c.x + c.y === 9)).toBe(true)
    expect(far.every((c) => c.x + c.y === 14)).toBe(true)
    expect([near.length, far.length]).toEqual([4, 3])
    expect(cells.filter((c) => c.water === Water.Full).every((c) => c.x + c.y > 9 && c.x + c.y < 14)).toBe(true)
  })

  it('finds the point on the bridge', () => {
    const bridge = { type: 'stone', axis: 'ns', length: 3, u: 7, v: 5 } as const
    expect(bridgeContains(bridge, 6, 9)).toBe(true)
    expect(bridgeContains(bridge, 4.5, 9)).toBe(false)
  })
})

describe('inclineShape', () => {
  it('is 2×4 cells, its top row on the side it climbs to', () => {
    const north = inclineShape({ side: 'n', x: 10, y: 20 })
    expect(bounds(north.corners)).toEqual({ x: 10, y: 20, width: 2, height: 4 })
    expect(north.dividers).toEqual([[[10, 21], [12, 21]]])
    expect(bounds(inclineShape({ side: 'e', x: 10, y: 20 }).corners)).toMatchObject({ width: 4, height: 2 })
  })

  it('points its arrow up the slope', () => {
    const [[, footY], [, topY]] = inclineShape({ side: 'n', x: 0, y: 0 }).arrow!
    expect(topY).toBeLessThan(footY)
  })
})

describe('options', () => {
  it('turns bridges through 4 axes and inclines through 4 sides', () => {
    let bridge = DEFAULT_INFRA
    const axes = []
    for (let i = 0; i < 4; i++) {
      bridge = rotateInfra(bridge)
      axes.push(bridge.axis)
    }
    expect(axes).toEqual(['nesw', 'ew', 'nwse', 'ns'])
    expect(rotateInfra({ ...DEFAULT_INFRA, kind: 'incline' }).side).toBe('e')
  })

  it('steps the bridge size from Auto to 5 and stops at both ends', () => {
    expect(stepBridgeSize(DEFAULT_INFRA, -1).size).toBe('auto')
    expect(stepBridgeSize(DEFAULT_INFRA, 1).size).toBe(3)
    expect(stepBridgeSize({ ...DEFAULT_INFRA, size: 5 }, 1).size).toBe(5)
  })
})
