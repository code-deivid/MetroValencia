import { describe, expect, it } from 'vitest'
import layoutFile from '../../../data/manual/schematic.json'
import {
  buildSchematic,
  nameRows,
  roundedPath,
  schematicStops,
  type SchematicLayout,
} from '@/domain/schematic'
import { publishedNetwork } from './published'

const layout = layoutFile as unknown as SchematicLayout
const network = publishedNetwork()
const plan = buildSchematic(layout, network)
const full = network.variants.filter((v) => v.role === 'full')

describe('schematic layout against the published network', () => {
  it('holds every station once, and nothing else', () => {
    const ids = new Set(Object.keys(layout.nodes).map((n) => n.split('/')[0]))
    expect([...ids].sort()).toEqual([...network.stations.keys()].sort())
    expect(Object.keys(layout.labels).sort()).toEqual([...ids].sort())
    expect(plan.marks).toHaveLength(143)
  })

  it('draws the ten lines with exactly the stations they serve', () => {
    const drawn = schematicStops(layout)
    expect([...drawn.keys()].sort()).toEqual(network.lines.map((l) => l.id).sort())
    for (const { id } of network.lines) {
      const served = new Set(full.filter((v) => v.line === id).flatMap((v) => v.stops))
      expect({ id, stops: [...drawn.get(id)!].sort() }).toEqual({ id, stops: [...served].sort() })
    }
  })

  it('has track for every train, own line or not', () => {
    // Building the plan already throws when two stops of a full course are not neighbours.
    for (const { line, stops } of network.variants)
      expect(plan.path(line, stops)).toMatch(/^M.*L[\d. -]+$/)
  })

  it('draws cross-track trains on the track they borrow, never skipping a stop', () => {
    const crossing = network.variants.filter((v) => v.role === 'cross-track')
    expect(crossing.length).toBeGreaterThan(0)
    for (const { line, stops } of crossing) {
      const drawn = plan.route(line, stops)
      expect([...drawn.stops.keys()]).toEqual(expect.arrayContaining(stops))
      expect(drawn.borrowed).not.toContain(line)
    }
    // L5 to Machado runs on the L3/L9 track beyond Alameda.
    const machado = crossing.find((v) => v.line === 'L5' && v.stops.at(-1) === 'S66')!
    expect(plan.route('L5', machado.stops).borrowed.length).toBeGreaterThan(0)
  })

  it('keeps regular trains on their own track', () => {
    for (const { line, stops } of full) expect(plan.route(line, stops).borrowed).toEqual([])
  })

  it('shows one dot per line at every station', () => {
    for (const mark of plan.marks) {
      const dots = mark.groups.flat().map((d) => d.line)
      expect(dots.sort()).toEqual([...network.stations.get(mark.station)!.lines].sort())
    }
  })

  it('draws the registered walking connections, and no other', () => {
    const ids = network.transfers.map((t) => t.id).sort()
    expect(Object.keys(layout.walks).sort()).toEqual(ids)
    for (const { id, from, to } of network.transfers) {
      const { path } = layout.walks[id]!
      expect([path[0], path.at(-1)].sort()).toEqual([from, to].sort())
    }
  })

  it('only turns at 45° or 90°', () => {
    const bent: string[] = []
    for (const { lanes, path } of layout.corridors)
      path.slice(1).forEach((to, i) => {
        const at = (p: typeof to) => (typeof p === 'string' ? layout.nodes[p]! : p)
        const [a, b] = [at(path[i]!), at(to)]
        const [dx, dy] = [Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])]
        if (!(dx < 0.01 || dy < 0.01 || Math.abs(dx - dy) < 0.01))
          bent.push(`${lanes.join()} ${path[i]}–${to}`)
      })
    expect(bent).toEqual([])
  })

  it('keeps stations apart', () => {
    const close: string[] = []
    const nodes = Object.entries(layout.nodes)
    nodes.forEach(([a, [ax, ay]], i) => {
      for (const [b, [bx, by]] of nodes.slice(i + 1))
        if (Math.hypot(ax - bx, ay - by) <= 25) close.push(`${a} ${b}`)
    })
    expect(close).toEqual([])
  })
})

describe('drawing helpers', () => {
  it('rounds corners and drops points on a straight line', () => {
    expect(
      roundedPath([
        [0, 0],
        [50, 0],
        [100, 0],
        [100, 100],
      ]),
    ).toBe('M0 0L80 0Q100 0 100 20L100 100')
  })

  it('never starts a row with a hyphen', () => {
    expect(nameRows('Ll. Llarga - Terramelar', 2)).toEqual(['Ll. Llarga -', 'Terramelar'])
    expect(nameRows('Alacant', 2)).toEqual(['Alacant'])
  })
})
