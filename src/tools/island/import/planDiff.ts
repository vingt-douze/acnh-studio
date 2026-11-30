import { Cover, Floor, type Grid, GRID_HEIGHT, GRID_WIDTH, Water } from '@/tools/island/terrain/grid'
import { fromAxis } from '@/tools/island/terrain/infrastructure'
import { acreName } from '@/tools/island/terrain/zone'

export type DiffLine =
  | { layer: string; x: [number, number]; y: [number, number]; acres: string; cells: number; plan: string; import: string; underIcon: number }
  | { layer: string; object: string; acres: string; plan: string; import: string }

const CORNERS = ['', ' NW', ' NE', ' SE', ' SW']
const corner = (value: number) => (value === Cover.Full ? '' : CORNERS[value])

// Undefined: the layer does not compare there.
const LAYERS: [string, (grid: Grid, i: number) => string | undefined][] = [
  [
    'coast',
    (g, i) => {
      const parts: string[] = []
      if (g.island[i] !== Cover.None) parts.push(`island${corner(g.island[i])}`)
      if (g.rocks[i] !== Cover.None) parts.push(`rocks${corner(g.rocks[i])}`)
      if (g.beach[i] !== Cover.None) parts.push(`beach${corner(g.beach[i])}`)
      return parts.join(' + ') || 'sea'
    },
  ],
  // The level under the water too: a difference there is a waterfall at another place.
  ['level', (g, i) => (g.island[i] === Cover.None ? undefined : `${g.levels[i]}${CORNERS[g.shapes[i]]}`)],
  ['water', (g, i) => (g.island[i] === Cover.None ? undefined : g.water[i] === Water.Dry ? 'dry' : `water${corner(g.water[i])}`)],
  // The map has one colour for every path: the type does not compare.
  ['path', (g, i) => (g.island[i] === Cover.None ? undefined : g.floors[i] === Floor.None ? 'none' : `path${CORNERS[g.floorShapes[i]]}`)],
]

function acres(x0: number, y0: number, x1: number, y1: number): string {
  const first = acreName(x0, y0)
  const last = acreName(x1, y1)
  return first === last ? first : `${first} to ${last}`
}

// "1 ×12, 2 NW ×3": each value with its count of cells, the most common first.
function tally(values: string[]): string {
  const counts = new Map<string, number>()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([v, n]) => `${v} ×${n}`)
    .join(', ')
}

function layerLines(name: string, valueOf: (grid: Grid, i: number) => string | undefined, plan: Grid, imported: Grid, hidden: Uint8Array): DiffLine[] {
  const size = GRID_WIDTH * GRID_HEIGHT
  const a = Array.from({ length: size }, (_, i) => valueOf(plan, i))
  const b = Array.from({ length: size }, (_, i) => valueOf(imported, i))
  const differs = (i: number) => a[i] !== undefined && b[i] !== undefined && a[i] !== b[i]
  const seen = new Uint8Array(size)
  const lines: DiffLine[] = []
  for (let start = 0; start < size; start++) {
    if (seen[start] || !differs(start)) continue
    const zone = [start]
    seen[start] = 1
    let [x0, y0, x1, y1] = [GRID_WIDTH, GRID_HEIGHT, 0, 0]
    for (let k = 0; k < zone.length; k++) {
      const x = zone[k] % GRID_WIDTH
      const y = (zone[k] - x) / GRID_WIDTH
      ;[x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)]
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const j = (y + dy) * GRID_WIDTH + x + dx
          if (x + dx < 0 || y + dy < 0 || x + dx >= GRID_WIDTH || y + dy >= GRID_HEIGHT || seen[j] || !differs(j)) continue
          seen[j] = 1
          zone.push(j)
        }
      }
    }
    lines.push({
      layer: name,
      x: [x0, x1],
      y: [y0, y1],
      acres: acres(x0, y0, x1, y1),
      cells: zone.length,
      plan: tally(zone.map((i) => a[i]!)),
      import: tally(zone.map((i) => b[i]!)),
      underIcon: zone.filter((i) => hidden[i]).length,
    })
  }
  return lines
}

type Thing = { kind: string; x: number; y: number; text: string }

function things(grid: Grid): [string, Thing[]][] {
  return [
    ['buildings', grid.buildings.map(({ type, x, y }) => ({ kind: type, x, y, text: `x ${x}, y ${y}` }))],
    // The map has one colour for every bridge and every incline: the type does not compare.
    [
      'bridges',
      grid.bridges.map(({ axis, length, u, v }) => {
        const [x, y] = fromAxis(axis, u, v)
        return { kind: 'bridge', x, y, text: `${axis} ${length}, u ${u}, v ${v}` }
      }),
    ],
    ['inclines', grid.inclines.map(({ side, x, y }) => ({ kind: 'incline', x, y, text: `${side}, x ${x}, y ${y}` }))],
    [
      'mouths',
      grid.mouths.map(({ side, acre }) => ({ kind: 'mouth', x: side === 'E' ? GRID_WIDTH - 1 : side === 'W' ? 0 : acre * 16, y: side === 'S' ? GRID_HEIGHT - 1 : acre * 16, text: `${side}${acre}` })),
    ],
    [
      'coast pieces',
      grid.coastPieces.map(({ kind, side, acre, variant }) => ({ kind, x: side === 'E' ? GRID_WIDTH - 1 : side === 'W' ? 0 : acre * 16, y: side === 'N' ? 0 : acre * 16, text: `${side}${acre}, shape ${variant}` })),
    ],
  ]
}

const PAIR_REACH = 8

function objectLines(plan: Grid, imported: Grid): DiffLine[] {
  const lines: DiffLine[] = []
  const theirs = new Map(things(imported))
  for (const [name, mine] of things(plan)) {
    const left = [...theirs.get(name)!]
    const take = (t: Thing, reach: number) => {
      let best = -1
      let bestDistance = reach
      left.forEach((o, k) => {
        const d = Math.abs(o.x - t.x) + Math.abs(o.y - t.y)
        if (o.kind === t.kind && d <= bestDistance && (reach > 0 || o.text === t.text)) [best, bestDistance] = [k, d]
      })
      return best < 0 ? undefined : left.splice(best, 1)[0]
    }
    const unpaired = mine.filter((t) => !take(t, 0))
    for (const t of unpaired) {
      const other = take(t, PAIR_REACH)
      lines.push({ layer: name, object: t.kind, acres: acreName(t.x, t.y), plan: t.text, import: other?.text ?? 'missing' })
    }
    for (const o of left) lines.push({ layer: name, object: o.kind, acres: acreName(o.x, o.y), plan: 'missing', import: o.text })
  }
  return lines
}

/** `hidden`: the cells an icon or the pin hides on the screenshot. */
export function planDiff(plan: Grid, imported: Grid, hidden: Uint8Array): DiffLine[] {
  return [...LAYERS.flatMap(([name, valueOf]) => layerLines(name, valueOf, plan, imported, hidden)), ...objectLines(plan, imported)]
}

export function diffReport(lines: DiffLine[]): string {
  const summary: Record<string, { lines: number; cells?: number }> = {}
  for (const line of lines) {
    const s = (summary[line.layer] ??= { lines: 0 })
    s.lines++
    if ('cells' in line) s.cells = (s.cells ?? 0) + line.cells
  }
  return `[\n${[{ summary }, ...lines].map((l) => JSON.stringify(l)).join(',\n')}\n]\n`
}
