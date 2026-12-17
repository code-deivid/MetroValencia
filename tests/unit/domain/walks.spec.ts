import { describe, expect, it } from 'vitest'
import type { NetworkVariant, WalkTransfer } from '@/data/network'
import { mainRide, planJourneys, rideLegs, walkLegs, type Journey } from '@/domain/planner'
import { distance } from '@/domain/routeGeometry'
import { rideDirection } from '@/domain/signage'
import { walkMinutes, walkPath, walksFrom, walkStatus } from '@/domain/walks'
import { routeDrawing } from '@/map/route'
import { published, publishedNetwork, publishedTrack } from './published'

const walk = (id: string, from: string, to: string, extra: Partial<WalkTransfer> = {}) =>
  ({
    id,
    from,
    to,
    setting: 'underground',
    walkSeconds: 180,
    minTransferSeconds: 300,
    coordinates: [
      [0, 0],
      [0, 1],
    ],
    ...extra,
  }) as WalkTransfer

const variant = (line: string, stops: string[], direction: 0 | 1 = 0): NetworkVariant => ({
  id: `${line}${direction}`,
  line,
  stops,
  origin: stops[0]!,
  destination: stops.at(-1)!,
  headsigns: [],
  direction,
  role: 'full',
  trips: 10,
  legSeconds: stops.slice(1).map(() => 60),
})

/** Two lines with no station in common: A ─ B (line X) and C ─ D (line Y); E is a third one. */
const variants = [
  variant('X', ['A', 'B']),
  variant('X', ['B', 'A'], 1),
  variant('Y', ['C', 'D']),
  variant('Y', ['D', 'C'], 1),
  variant('Z', ['E', 'F']),
]

const shape = (j: Journey) =>
  j.legs.map((l) => `${l.kind === 'walk' ? '~' : mainRide(l).line}:${l.from}>${l.to}`)

function best(from: string, to: string, transfers?: WalkTransfer[]) {
  const r = planJourneys(from, to, { variants, transfers })
  if (r.status !== 'ok') throw new Error(r.status)
  return r.journeys[0]!
}

describe('walking connections in the planner', () => {
  it('joins two lines only when there is a registered connection', () => {
    expect(planJourneys('A', 'D', { variants })).toEqual({ status: 'none', reason: 'disconnected' })
    expect(shape(best('A', 'D', [walk('bc', 'B', 'C')]))).toEqual(['X:A>B', '~:B>C', 'Y:C>D'])
  })

  it('works both ways', () => {
    expect(shape(best('D', 'A', [walk('bc', 'B', 'C')]))).toEqual(['Y:D>C', '~:C>B', 'X:B>A'])
    expect(walksFrom('C', [walk('bc', 'B', 'C')])).toMatchObject([{ to: 'B' }])
  })

  it('counts trains, not walks, and keeps walking time apart', () => {
    const j = best('A', 'D', [walk('bc', 'B', 'C')])
    expect(j).toMatchObject({ transfers: 1, seconds: 120, walkSeconds: 180, stops: 2 })
  })

  it('may start, end or consist of a walk', () => {
    const transfers = [walk('bc', 'B', 'C')]
    expect(shape(best('B', 'D', transfers))).toEqual(['~:B>C', 'Y:C>D'])
    expect(shape(best('A', 'C', transfers))).toEqual(['X:A>B', '~:B>C'])
    const onFoot = best('B', 'C', transfers)
    expect(shape(onFoot)).toEqual(['~:B>C'])
    expect(onFoot).toMatchObject({ transfers: 0, seconds: 0, stops: 0 })
  })

  it('never chains two walks: no source describes that as a transfer', () => {
    const transfers = [walk('bc', 'B', 'C'), walk('ce', 'C', 'E')]
    expect(planJourneys('A', 'F', { variants, transfers }).status).toBe('none')
  })

  it('prefers staying inside the network, or at least offers it', () => {
    const both = [
      walk('street', 'B', 'C', { setting: 'street', minTransferSeconds: 660 }),
      walk('under', 'A', 'C'),
    ]
    const r = planJourneys('B', 'D', { variants, transfers: both })
    if (r.status !== 'ok') throw new Error(r.status)
    expect(r.journeys.map(shape)).toEqual([
      ['~:B>C', 'Y:C>D'],
      ['X:B>A', '~:A>C', 'Y:C>D'],
    ])
  })
})

describe.skipIf(!published)('official connections on the published network', () => {
  const net = publishedNetwork()
  const track = publishedTrack()
  const id = (name: string) => [...net.stations.values()].find((s) => s.name === name)!.id
  const name = (sid: string) => net.stations.get(sid)!.name
  const plan = (a: string, b: string) => {
    const r = planJourneys(id(a), id(b), net)
    if (r.status !== 'ok') throw new Error(`${a} → ${b}: ${r.status}`)
    return r.journeys
  }
  const steps = (j: Journey) =>
    j.legs.map((l) => `${l.kind === 'walk' ? 'a pie' : 'tren'} ${name(l.to)}`)
  const transfer = (tid: string) => net.transfers.find((t) => t.id === tid)!

  it('has the three transfers the operator recognises, and no planned one', () => {
    expect(net.transfers.map((t) => `${name(t.from)} – ${name(t.to)}`)).toEqual([
      'Xàtiva – Alacant',
      'Bailén – Alacant',
      'Pl. Espanya – Alacant',
    ])
    for (const t of net.transfers) {
      expect(t.sources[0]!.url).toMatch(/^https:\/\/(www\.metrovalencia\.es|comunica\.gva\.es)\//)
      expect(t.verifiedOn).toMatch(/^\d{4}-\d\d-\d\d$/)
      expect(t.minTransferSeconds).toBeGreaterThan(t.walkSeconds)
    }
  })

  it('Xàtiva–Alacant: three minutes, official; the others say they are estimates', () => {
    const t = transfer('xativa-alacant')
    expect(walkMinutes(t)).toBe(3)
    expect(t).toMatchObject({ walkBasis: 'official', setting: 'underground', leavesNetwork: false })
    expect(transfer('bailen-alacant').walkBasis).toBe('estimated')
    expect(transfer('plespanya-alacant').walkBasis).toBe('estimated')
  })

  it('keeps Xàtiva and Alacant as two stations with their own lines', () => {
    expect(id('Xàtiva')).not.toBe(id('Alacant'))
    expect(net.stations.get(id('Alacant'))!.lines).toEqual(['L10'])
    expect(net.stations.get(id('Xàtiva'))!.lines).not.toContain('L10')
  })

  it('plans the walk on its own, both ways', () => {
    expect(steps(plan('Xàtiva', 'Alacant')[0]!)).toEqual(['a pie Alacant'])
    expect(steps(plan('Alacant', 'Xàtiva')[0]!)).toEqual(['a pie Xàtiva'])
  })

  it.each([
    ['Colón', 'Natzaret', ['tren Xàtiva', 'a pie Alacant', 'tren Natzaret']],
    ['Natzaret', 'Colón', ['tren Alacant', 'a pie Xàtiva', 'tren Colón']],
    ['Aeroport', 'Quatre Carreres', ['tren Xàtiva', 'a pie Alacant', 'tren Quatre Carreres']],
    ['Natzaret', 'Bétera', ['tren Alacant', 'a pie Pl. Espanya', 'tren Bétera']],
    ['Bétera', 'Alacant', ['tren Pl. Espanya', 'a pie Alacant']],
  ])('%s → %s', (from, to, expected) => {
    expect(steps(plan(from, to)[0]!)).toEqual(expected)
  })

  it('Natzaret → Bétera also offers the way that does not leave the network', () => {
    expect(
      plan('Natzaret', 'Bétera').some((j) =>
        walkLegs(j).every((l) => l.transfer.id === 'xativa-alacant'),
      ),
    ).toBe(true)
  })

  it('after the walk, says the tram, its direction and the next stop', () => {
    const ride = rideLegs(plan('Colón', 'Natzaret')[0]!)[1]!
    const d = rideDirection(mainRide(ride), net)
    expect(d).toMatchObject({ line: 'L10', destination: { name: 'Natzaret' } })
    expect(d.nextStop.name).toBe('Russafa')
  })

  it('does not change itineraries that need no walk', () => {
    const without = { variants: net.variants }
    for (const [a, b] of [
      ['Colón', 'Benimaclet'],
      ['Paterna', 'Aeroport'],
      ['Mas del Rosari', 'Neptú'],
    ] as const)
      expect(plan(a, b)).toEqual(
        (planJourneys(id(a), id(b), without) as { journeys: Journey[] }).journeys,
      )
  })

  it('every station can reach every line: L10 is no longer apart', () => {
    for (const s of net.stations.keys()) {
      if (s === id('Natzaret')) continue
      expect(planJourneys(s, id('Natzaret'), net).status).toBe('ok')
      expect(planJourneys(id('Natzaret'), s, net).status).toBe('ok')
    }
  })

  it('draws the walk between the platforms of both rides, reversed with the journey', () => {
    const go = routeDrawing(plan('Colón', 'Natzaret')[0]!, track, net)!
    const back = routeDrawing(plan('Natzaret', 'Colón')[0]!, track, net)!
    for (const d of [go, back]) {
      expect(d.legs.map((l) => l.kind)).toEqual(['ride', 'walk', 'ride'])
      const [a, w, b] = d.legs.map((l) => l.coordinates)
      expect(w![0]).toEqual(a!.at(-1))
      expect(w!.at(-1)).toEqual(b![0])
      // Both ends of the walk are stations of their own.
      const changes = d.features.features.filter((f) => f.properties.kind === 'transfer')
      expect(changes).toHaveLength(2)
      expect(distance(w![0]!, w!.at(-1)!)).toBeGreaterThan(250)
    }
    expect(distance(go.legs[1]!.coordinates[0]!, back.legs[1]!.coordinates.at(-1)!)).toBeLessThan(
      60,
    )
    const t = transfer('xativa-alacant')
    expect(walkPath(t, t.to)).toEqual([...walkPath(t, t.from)].reverse())
  })

  it('marks origin and destination when the journey is only a walk', () => {
    const d = routeDrawing(plan('Xàtiva', 'Alacant')[0]!, track, net)!
    expect(d.features.features.map((f) => f.properties.kind)).toEqual([
      'walk',
      'walk-sign',
      'origin',
      'destination',
    ])
  })
})

describe('availability of a connection', () => {
  const availability = {
    hours: null,
    closures: [
      { from: '2026-03-14', to: '2026-03-19', start: '12:20', end: '14:30', reason: '' },
      { from: '2026-03-17', to: '2026-03-18', start: '22:00', end: '02:00', reason: '' },
    ],
    unconfirmed: [{ from: '2027-03-14', to: '2027-03-19', reason: '' }],
  }
  const status = (iso: string, a: WalkTransfer['availability'] = availability) =>
    walkStatus({ availability: a }, Date.parse(iso))

  it('is closed only within the announced hours', () => {
    expect(status('2026-03-14T12:19:00+01:00')).toBe('open')
    expect(status('2026-03-14T12:20:00+01:00')).toBe('closed')
    expect(status('2026-03-19T14:30:00+01:00')).toBe('open')
    expect(status('2026-03-20T13:00:00+01:00')).toBe('open')
  })

  it('a closure past midnight belongs to the night it started', () => {
    expect(status('2026-03-17T01:00:00+01:00')).toBe('open')
    expect(status('2026-03-17T23:00:00+01:00')).toBe('closed')
    expect(status('2026-03-19T01:59:00+01:00')).toBe('closed')
    expect(status('2026-03-19T02:00:00+01:00')).toBe('open')
  })

  it('never takes likely, unannounced closures for open', () => {
    expect(status('2027-03-15T13:00:00+01:00')).toBe('unconfirmed')
  })

  it('respects opening hours when the operator publishes them', () => {
    const limited = { hours: ['05:00', '01:00'] as [string, string], closures: [], unconfirmed: [] }
    expect(status('2026-12-17T03:00:00+01:00', limited)).toBe('closed')
    expect(status('2026-12-17T00:30:00+01:00', limited)).toBe('open')
  })
})
