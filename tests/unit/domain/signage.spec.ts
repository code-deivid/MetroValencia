import { describe, expect, it } from 'vitest'
import { mainRide, planJourneys, rideLegs } from '@/domain/planner'
import { FORMER_NAMES, formerName, rideDirection } from '@/domain/signage'
import { contrast } from '@/map/style/color'
import type { NetworkLine, NetworkStation, NetworkVariant } from '@/data/network'
import { published, publishedNetwork } from './published'

/** One line A–B–C–D–E whose trains to the east end at E, D or (once) C. */
function toy(trips: { e: number; d: number; c: number }) {
  const variant = (id: string, stops: string, n: number, role = 'partial') =>
    ({
      id,
      line: 'X',
      stops: [...stops],
      origin: stops[0],
      destination: stops.at(-1),
      headsigns: [],
      direction: stops[0]! < stops.at(-1)! ? 0 : 1,
      role,
      trips: n,
      legSeconds: [...stops].slice(1).map(() => 60),
    }) as unknown as NetworkVariant
  return {
    variants: [
      variant('XE', 'ABCDE', trips.e, 'full'),
      variant('XD', 'ABCD', trips.d),
      variant('XC', 'ABC', trips.c),
      variant('XA', 'EDCBA', 100, 'full'),
    ],
    lines: [{ id: 'X', destinations: [['A'], ['E']] } as unknown as NetworkLine],
    stations: new Map(
      [...'ABCDE'].map((id) => [id, { id, name: `Estación ${id}` } as NetworkStation]),
    ),
  }
}

function direction(from: string, to: string, network: Parameters<typeof rideDirection>[1]) {
  const plan = planJourneys(from, to, network)
  if (plan.status !== 'ok') throw new Error('no route')
  return rideLegs(plan.journeys[0]!).map((leg) => rideDirection(mainRide(leg), network))
}

describe('direction of a ride', () => {
  it('names the destination of the trains that make it, and the others apart', () => {
    const [d] = direction('A', 'C', toy({ e: 80, d: 20, c: 1 }))
    expect(d!.destination).toMatchObject({ station: 'E', name: 'Estación E', partial: false })
    // D is a regular alternative; one train in a hundred to C is noise on a platform.
    expect(d!.alternatives.map((a) => [a.station, a.partial])).toEqual([['D', true]])
    expect(d!.terminal).toBeNull()
    expect(d!.nextStop.station).toBe('B')
    expect(d!.alight.station).toBe('C')
  })

  it('only counts trains that reach the station where the user gets off', () => {
    const [d] = direction('A', 'E', toy({ e: 10, d: 90, c: 0 }))
    expect(d!.destination.station).toBe('E')
    expect(d!.alternatives).toEqual([])
  })

  it('says so when the main destination falls short of the terminal', () => {
    const [d] = direction('A', 'C', toy({ e: 10, d: 90, c: 0 }))
    expect(d!.destination).toMatchObject({ station: 'D', partial: true })
    expect(d!.terminal).toEqual({ station: 'E', name: 'Estación E' })
    expect(d!.alternatives.map((a) => a.station)).toEqual(['E'])
  })
})

describe('former names', () => {
  it('are keyed by station, because some old names belong to another station today', () => {
    // Today's Cabanyal was «La Marina»; today's Grau - La Marina was «Marina Reial…».
    expect(formerName('S99', 'Cabanyal')).toBe('La Marina')
    // Still on the platform sign the user photographed: worth showing next to the official name.
    expect(formerName('S123', 'Marítim')).toBe('Marítim-Serrería')
    expect(formerName('S130', 'Estadi Ciutat de València')).toBe('Estadi del Llevant')
    expect(formerName('S999', 'La Marina')).toBeNull()
  })

  it('leaves out old names that are still recognisable', () => {
    expect(formerName('S93', 'Tarongers - Ernest Lluch')).toBeNull()
    expect(formerName('S120', 'Aragó')).toBeNull()
  })

  it.skipIf(!published)('match stations that exist, and none keeps its old name', () => {
    const { stations } = publishedNetwork()
    for (const [id, former] of Object.entries(FORMER_NAMES)) {
      expect(stations.has(id)).toBe(true)
      expect(stations.get(id)!.name).not.toBe(former.name)
    }
  })
})

describe.skipIf(!published)('real network', () => {
  const network = publishedNetwork()
  const id = (name: string) => [...network.stations.values()].find((s) => s.name === name)!.id
  const ride = (from: string, to: string) => direction(id(from), id(to), network)

  it('Estadi Ciutat de València → Benimaclet: tram 6 towards Marítim, next stop Orriols', () => {
    const [d, ...rest] = ride('Estadi Ciutat de València', 'Benimaclet')
    expect(rest).toEqual([])
    expect(d).toMatchObject({
      line: 'L6',
      destination: { name: 'Marítim', partial: false },
      nextStop: { name: 'Orriols' },
      alight: { name: 'Benimaclet' },
    })
    // The partial service is an alternative of its own, never glued to the destination.
    expect(d!.alternatives.map((a) => a.name)).toContain('Tarongers - Ernest Lluch')
    expect(d!.alternatives.every((a) => a.partial)).toBe(true)
  })

  it('reverses direction, next stop and alighting when swapped', () => {
    const [d] = ride('Benimaclet', 'Estadi Ciutat de València')
    expect(d).toMatchObject({
      line: 'L6',
      destination: { name: 'Tossal del Rei' },
      alight: { name: 'Estadi Ciutat de València' },
    })
    expect(d!.nextStop.name).not.toBe('Orriols')
  })

  it('gives every ride of a trip with a transfer its own direction', () => {
    const legs = ride('Paterna', 'Aeroport')
    expect(legs.map((l) => l.line)).toEqual(['L2', 'L3'])
    expect(legs[1]!.destination.name).toBe('Aeroport')
    expect(legs[0]!.alight).toEqual({ station: id('Àngel Guimerà'), name: 'Àngel Guimerà' })
  })

  it('keeps the destination on the sign readable on every line colour', () => {
    // Large bold text: WCAG AA asks for 3:1.
    const low = network.lines.filter((l) => contrast(l.color, l.textColor) < 3).map((l) => l.id)
    expect(low).toEqual([])
  })
})
