import { describe, expect, it } from 'vitest'
import { planJourneys, serviceComponents, type Journey } from '@/domain/planner'
import { linesAt, lineDestinations, stationServices } from '@/domain/service'
import type { NetworkVariant } from '@/data/network'
import { published, publishedNetwork } from './published'

function variant(
  id: string,
  line: string,
  stops: string[],
  trips = 10,
  direction: 0 | 1 = 0,
): NetworkVariant {
  return {
    id,
    line,
    stops,
    origin: stops[0]!,
    destination: stops.at(-1)!,
    headsigns: [],
    direction,
    role: 'full',
    trips,
    legSeconds: stops.slice(1).map(() => 60),
  }
}

/**
 *   A ─ B ─ C ─ D        line X (and back)
 *           │
 *           C ─ E ─ F    line Y (and back), shares station C
 *   G ─ H                line Z, isolated
 */
const toy = {
  variants: [
    variant('X0', 'X', ['A', 'B', 'C', 'D']),
    variant('X1', 'X', ['D', 'C', 'B', 'A'], 10, 1),
    variant('Y0', 'Y', ['C', 'E', 'F']),
    variant('Y1', 'Y', ['F', 'E', 'C'], 10, 1),
    // A rare Y service that starts earlier, at B (like L5 trains running to Machado).
    variant('W0', 'Y', ['B', 'C', 'E'], 1),
    variant('Z0', 'Z', ['G', 'H']),
  ],
}

const lines = (j: Journey) => j.legs.map((l) => l.options.map((o) => o.line).join('/'))

describe('planJourneys (service graph)', () => {
  it('finds a direct ride and its time on board from the GTFS run times', () => {
    const r = planJourneys('A', 'D', toy)
    expect(r.status).toBe('ok')
    if (r.status !== 'ok') return
    expect(r.journeys[0]!.transfers).toBe(0)
    expect(r.journeys[0]!.seconds).toBe(180)
    expect(r.journeys[0]!.legs[0]!.options[0]!.stops).toEqual(['A', 'B', 'C', 'D'])
  })

  it('respects the direction of each variant', () => {
    const r = planJourneys('D', 'A', toy)
    expect(r.status === 'ok' && r.journeys[0]!.legs[0]!.options[0]!.variant).toBe('X1')
  })

  it('changes line only at a shared station', () => {
    const r = planJourneys('A', 'F', toy)
    expect(r.status).toBe('ok')
    if (r.status !== 'ok') return
    const best = r.journeys[0]!
    expect(best.transfers).toBe(1)
    expect(best.legs.map((l) => [l.from, l.to])).toEqual([
      ['A', 'C'],
      ['C', 'F'],
    ])
    expect(lines(best)).toEqual(['X', 'Y'])
  })

  it('marks occasional services and prefers regular ones', () => {
    const r = planJourneys('B', 'E', toy)
    expect(r.status).toBe('ok')
    if (r.status !== 'ok') return
    // A few Y trains run B–C–E directly: the regular X + Y comes first, the direct ride after.
    expect(r.journeys[0]!.occasional).toBe(false)
    expect(lines(r.journeys[0]!)).toEqual(['X', 'Y'])
    expect(r.journeys.some((j) => j.occasional && j.transfers === 0)).toBe(true)
  })

  it('handles the same station, unknown stations and unreachable pairs', () => {
    expect(planJourneys('A', 'A', toy)).toEqual({ status: 'same' })
    expect(planJourneys('A', 'Q', toy)).toEqual({ status: 'unknown' })
    expect(planJourneys('A', 'H', toy)).toEqual({ status: 'none', reason: 'disconnected' })
    expect(serviceComponents(toy).get('G')).not.toBe(serviceComponents(toy).get('A'))
  })
})

describe.skipIf(!published)('planJourneys on the published network', () => {
  const net = publishedNetwork()
  const id = (name: string) => [...net.stations.values()].find((s) => s.name === name)!.id
  const name = (sid: string) => net.stations.get(sid)!.name
  const plan = (a: string, b: string) => planJourneys(id(a), id(b), net)
  const best = (a: string, b: string) => {
    const r = plan(a, b)
    if (r.status !== 'ok') throw new Error(`${a} → ${b}: ${r.status}`)
    return r.journeys[0]!
  }

  it('Colón → Benimaclet: direct, on the trunk shared by L3 and L9', () => {
    const j = best('Colón', 'Benimaclet')
    expect(j.transfers).toBe(0)
    expect(j.legs[0]!.options.filter((o) => !o.occasional).map((o) => o.line)).toEqual(
      expect.arrayContaining(['L3', 'L9']),
    )
  })

  it('Benimaclet → Colón: the same trunk in the opposite direction', () => {
    const there = best('Colón', 'Benimaclet').legs[0]!.options[0]!
    const back = best('Benimaclet', 'Colón').legs[0]!.options[0]!
    expect(back.stops).toEqual([...there.stops].reverse())
    expect(back.variant).not.toBe(there.variant)
  })

  it('Paterna → Aeroport: L2, change at Àngel Guimerà, then L3 or L5', () => {
    const j = best('Paterna', 'Aeroport')
    expect(j.transfers).toBe(1)
    expect(name(j.legs[0]!.to)).toBe('Àngel Guimerà')
    expect(j.legs[1]!.options.map((o) => o.line)).toEqual(expect.arrayContaining(['L3', 'L5']))
  })

  it('Torrent → Marítim and Llíria → Rafelbunyol are found from the data', () => {
    expect(best('Torrent', 'Marítim').legs.length).toBeGreaterThanOrEqual(1)
    const j = best('Llíria', 'Rafelbunyol')
    expect(j.legs[0]!.options[0]!.line).toBe('L2')
    expect(j.legs.at(-1)!.options.map((o) => o.line)).toContain('L3')
  })

  it('Bétera → Alacant: no itinerary, because L10 shares no station with other lines', () => {
    expect(plan('Bétera', 'Alacant')).toEqual({ status: 'none', reason: 'disconnected' })
  })

  it('offers one change per sequence of lines, not one per station of a shared trunk', () => {
    const r = plan('Mas del Rosari', 'Neptú')
    expect(r.status).toBe('ok')
    if (r.status !== 'ok') return
    const signatures = r.journeys.map((j) => lines(j).join('>'))
    expect(new Set(signatures).size).toBe(signatures.length)
    expect(r.journeys.length).toBeLessThanOrEqual(4)
  })

  it('every leg is a real ride: consecutive calls of one GTFS variant', () => {
    const byId = new Map(net.variants.map((v) => [v.id, v]))
    for (const [a, b] of [
      ['Paterna', 'Aeroport'],
      ['Mas del Rosari', 'Neptú'],
      ['Llíria', 'Rafelbunyol'],
    ] as const) {
      const r = plan(a, b)
      if (r.status !== 'ok') throw new Error(r.status)
      for (const j of r.journeys)
        for (const leg of j.legs)
          for (const o of leg.options) {
            const stops = byId.get(o.variant)!.stops
            const i = stops.indexOf(leg.from)
            expect(stops.slice(i, i + o.stops.length)).toEqual(o.stops)
            expect(o.stops.at(-1)).toBe(leg.to)
          }
    }
  })

  it('plans any pair of the 143 stations quickly', () => {
    const ids = [...net.stations.keys()]
    const t0 = performance.now()
    let n = 0
    for (let i = 0; i < ids.length; i += 7)
      for (let k = 3; k < ids.length; k += 11) {
        planJourneys(ids[i]!, ids[k]!, net)
        n++
      }
    expect((performance.now() - t0) / n).toBeLessThan(50)
  })

  it('station services list the lines and destinations of the trains calling there', () => {
    const colon = stationServices(id('Colón'), net)
    expect(colon.map((s) => s.line)).toEqual(expect.arrayContaining(['L3', 'L5', 'L7', 'L9']))
    for (const s of colon) expect(s.directions.length).toBeGreaterThan(0)
    expect(linesAt(id('Alacant'), net)).toEqual(['L10'])
    expect(lineDestinations('L3', net).map((d) => name(d.station))).toEqual(
      expect.arrayContaining(['Rafelbunyol', 'Aeroport']),
    )
  })
})
