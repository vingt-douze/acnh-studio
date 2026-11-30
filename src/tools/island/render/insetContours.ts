// The 4 quarters of a cell, each between its centre and one side: north 1, east 2, south 4, west 8.
export type CellPart = { x: number; y: number; quarters: number }

// The quarters of each Shape: Full, NW, NE, SE, SW.
export const SHAPE_QUARTERS = [15, 9, 3, 6, 12]

const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]]
const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]]

// `inset`: one value, or one per edge from the quarters on its 2 sides (cell index × 4 + quarter, -1 out of the grid).
// A negative inset moves the edge out. Clockwise edges keep the filled region on their right, including around holes.
export function insetContour(
  width: number,
  height: number,
  cells: CellPart[],
  inset: number | ((inside: number, outside: number) => number),
): Path2D {
  const stride = width + 1
  const centres = stride * (height + 1)
  const ids = centres + width * height
  const masks = new Map<number, number>()
  for (const { x, y, quarters } of cells) {
    const i = y * width + x
    masks.set(i, (masks.get(i) ?? 0) | quarters)
  }
  const edges = new Map<number, number>()
  const add = (a: number, b: number, quarter: number) => {
    if (!edges.delete(b * ids + a)) edges.set(a * ids + b, quarter)
  }
  for (const [i, mask] of masks) {
    const x = i % width
    const y = (i - x) / width
    const corner = (c: number) => (y + CORNERS[c][1]) * stride + x + CORNERS[c][0]
    for (let q = 0; q < 4; q++) {
      if (!(mask & (1 << q))) continue
      add(corner(q), corner((q + 1) % 4), i * 4 + q)
      if (mask !== 15) {
        add(corner((q + 1) % 4), centres + i, i * 4 + q)
        add(centres + i, corner(q), i * 4 + q)
      }
    }
  }
  const insetOf = (a: number, b: number): number => {
    if (typeof inset === 'number') return inset
    const quarter = edges.get(a * ids + b)!
    const i = quarter >> 2
    const q = quarter & 3
    if (b >= centres) return inset(quarter, i * 4 + (q + 1) % 4)
    if (a >= centres) return inset(quarter, i * 4 + (q + 3) % 4)
    const nx = i % width + SIDES[q][0]
    const ny = Math.floor(i / width) + SIDES[q][1]
    return inset(quarter, nx < 0 || ny < 0 || nx >= width || ny >= height ? -1 : (ny * width + nx) * 4 + (q + 2) % 4)
  }
  const outgoing = new Map<number, Set<number>>()
  for (const key of edges.keys()) {
    const a = Math.floor(key / ids)
    if (!outgoing.has(a)) outgoing.set(a, new Set())
    outgoing.get(a)!.add(key % ids)
  }
  const point = (id: number) => id >= centres
    ? [(id - centres) % width + 0.5, Math.floor((id - centres) / width) + 0.5]
    : [id % stride, Math.floor(id / stride)]
  const path = new Path2D()
  while (outgoing.size) {
    const start = outgoing.keys().next().value!
    let a = start
    let b = outgoing.get(a)!.values().next().value!
    const loop: number[] = []
    const insets: number[] = []
    do {
      const p = point(a)
      const q = point(b)
      loop.push(a)
      insets.push(insetOf(a, b))
      const ends = outgoing.get(a)!
      ends.delete(b)
      if (!ends.size) outgoing.delete(a)
      if (b === start) break
      // At a point contact, take the rightmost turn to keep the two islands separate.
      let turn = -Infinity
      let next = 0
      for (const c of outgoing.get(b)!) {
        const r = point(c)
        const angle = Math.atan2(
          (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]),
          (q[0] - p[0]) * (r[0] - q[0]) + (q[1] - p[1]) * (r[1] - q[1]),
        )
        if (angle > turn) {
          turn = angle
          next = c
        }
      }
      a = b
      b = next
    } while (a !== start)

    const points: number[][] = []
    for (let j = 0; j < loop.length; j++) {
      const p = point(loop[(j + loop.length - 1) % loop.length])
      const q = point(loop[j])
      const r = point(loop[(j + 1) % loop.length])
      const before = insets[(j + loop.length - 1) % loop.length]
      const after = insets[j]
      const ux = (q[0] - p[0]) / Math.hypot(q[0] - p[0], q[1] - p[1])
      const uy = (q[1] - p[1]) / Math.hypot(q[0] - p[0], q[1] - p[1])
      const vx = (r[0] - q[0]) / Math.hypot(r[0] - q[0], r[1] - q[1])
      const vy = (r[1] - q[1]) / Math.hypot(r[0] - q[0], r[1] - q[1])
      const cross = ux * vy - uy * vx
      // A step between the 2 edges, where the inset changes along a straight edge, or a bevel at a sharp corner that the inset
      // opens (concave moved in, convex moved out), where the miter would reach far past the corner.
      const step = () => points.push([q[0] - uy * before, q[1] + ux * before], [q[0] - vy * after, q[1] + vx * after])
      if (Math.abs(cross) < 1e-9) {
        if (before !== after || ux * vx + uy * vy < 0) step()
        continue
      }
      const dx = (before * vx - after * ux) / cross
      const dy = (before * vy - after * uy) / cross
      const opens = cross < 0 ? Math.max(before, after) > 0 : Math.min(before, after) < 0
      if (opens && Math.hypot(dx, dy) > 1.5 * Math.max(Math.abs(before), Math.abs(after))) step()
      else points.push([q[0] + dx, q[1] + dy])
    }
    points.forEach(([x, y], j) => (j === 0 ? path.moveTo(x, y) : path.lineTo(x, y)))
    path.closePath()
  }
  return path
}
