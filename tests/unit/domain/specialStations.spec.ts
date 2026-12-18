import { describe, expect, it } from 'vitest'
import type { NetworkStation } from '@/data/network'
import layoutFile from '../../../data/manual/schematic.json'
import { SPECIAL_STATIONS } from '@/data/specialStations'
import { buildSchematic, type Point, type SchematicLayout } from '@/domain/schematic'
import { areasAt, areasOf } from '@/domain/fareZones'
import { planJourneys } from '@/domain/planner'
import { published, publishedNetwork } from './published'

const layout = layoutFile as unknown as SchematicLayout
const metres = (a: [number, number], b: [number, number]) =>
  Math.hypot((a[0] - b[0]) * 85950, (a[1] - b[1]) * 110540)

describe.runIf(published)('stations with a special service only', () => {
  const gtfs = publishedNetwork()
  const network = {
    ...gtfs,
    stations: new Map<string, NetworkStation>([
      ...gtfs.stations,
      ...SPECIAL_STATIONS.map((s) => [s.id, { ...s, kind: 'single' as const }] as const),
    ]),
  }
  const plan = buildSchematic(layout, network)
  const fira = SPECIAL_STATIONS.find((s) => s.id === 'X-fira-valencia')!

  it('keep the 143 GTFS stations as they are and add Fira València apart', () => {
    expect(gtfs.stations.size).toBe(143)
    expect(SPECIAL_STATIONS.map((s) => s.id)).toEqual(['X-fira-valencia'])
    for (const s of SPECIAL_STATIONS) expect(gtfs.stations.has(s.id)).toBe(false)
    expect(fira.name).toBe('Fira València')
    expect(fira.lines).toEqual(['L4'])
  })

  it('have no times and are never in an ordinary itinerary', () => {
    expect(fira.special.schedule).toBeNull()
    expect(network.variants.some((v) => v.stops.includes(fira.id))).toBe(false)
    expect(planJourneys(fira.id, 'S71', network)).toEqual({ status: 'unknown' })
  })

  it('cite their sources: the operator for the service and the zone, OSM for the place', () => {
    expect(fira.zone).toBe('AB')
    expect(fira.special.sources.map((s) => s.publisher)).toEqual(
      expect.arrayContaining([expect.stringMatching(/Generalitat/), 'FGV', 'OpenStreetMap']),
    )
    for (const s of fira.special.sources) expect(s.title.length).toBeGreaterThan(10)
  })

  it('leave their line past the station it says, on the track mapped in OSM, up to the stop', () => {
    const from = gtfs.stations.get(fira.special.branchFrom)!
    expect(from.name).toBe('Vicent Andrés Estellés')
    expect(from.lines).toContain('L4')
    const track = fira.special.track
    expect(track.length).toBeGreaterThan(50)
    // The junction is a few dozen metres past V. A. Estellés; the track ends on the stop.
    expect(metres(track[0]!, from.position)).toBeLessThan(150)
    expect(metres(track.at(-1)!, fira.position)).toBeLessThan(5)
  })

  it('are drawn in the plan apart from the GTFS lines, on 45° and 90° turns', () => {
    const drawn = plan.specials.find((s) => s.station === fira.id)!
    expect(drawn.line).toBe('L4')
    expect(plan.marks.some((m) => m.station === fira.id)).toBe(false)
    expect(plan.stationAt.get(fira.id)).toEqual(drawn.at)
    const path = layout.specials![fira.id]!.path
    path.slice(1).forEach((b, i) => {
      const a = path[i]!
      const [dx, dy] = [Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])]
      expect(dx < 0.01 || dy < 0.01 || Math.abs(dx - dy) < 0.01).toBe(true)
    })
    // It leaves the L4 trunk between À Punt and V. A. Estellés, the side of the real junction.
    const [x, y] = path[0]!
    const [apunt, estelles] = [layout.nodes.S110!, layout.nodes.S102!]
    expect(x).toBe(apunt[0])
    expect(y).toBeGreaterThan(apunt[1])
    expect(y).toBeLessThan(estelles[1])
  })

  it('keep clear of every other station and sit in the areas of their own zone', () => {
    const at = plan.specials.find((s) => s.station === fira.id)!.at
    const close = Object.entries(layout.nodes)
      .filter(([, p]) => Math.hypot(p[0] - at[0], p[1] - at[1]) <= 25)
      .map(([id]) => id)
    expect(close).toEqual([])
    expect(areasAt(at, plan.zones).sort()).toEqual([...areasOf(fira.zone!)].sort())
    // At least 12 from any zone edge, like every station.
    const near = (q: Point) => areasAt(q, plan.zones).join()
    for (const [dx, dy] of [
      [12, 0],
      [-12, 0],
      [0, 12],
      [0, -12],
    ])
      expect(near([at[0] + dx!, at[1] + dy!])).toBe(near(at))
  })
})
