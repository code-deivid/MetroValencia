import { describe, expect, it } from 'vitest'
import {
  distance,
  lengthOf,
  project,
  rideGeometry,
  slice,
  type Coord,
} from '@/domain/routeGeometry'
import { planJourneys, rideLegs } from '@/domain/planner'
import { published, publishedNetwork, publishedTrack } from './published'

describe('path helpers', () => {
  const path: Coord[] = [
    [0, 0],
    [0.01, 0],
    [0.02, 0],
  ]

  it('projects in order and slices between positions', () => {
    const a = project(path, [0.005, 0.0001])
    const b = project(path, [0.015, -0.0001], a)
    expect(a.index).toBe(0)
    expect(b.index).toBe(1)
    const cut = slice(path, a, b)
    expect(cut[0]![0]).toBeCloseTo(0.005)
    expect(cut.at(-1)![0]).toBeCloseTo(0.015)
    expect(lengthOf(cut)).toBeCloseTo(distance([0.005, 0], [0.015, 0]), 3)
  })

  it('never goes back along the path', () => {
    const a = project(path, [0.015, 0])
    const b = project(path, [0.005, 0], a)
    expect(b.index).toBe(1)
    expect(b.t).toBeGreaterThanOrEqual(a.t)
  })
})

describe.skipIf(!published)('ride geometry on the published track', () => {
  const net = publishedNetwork()
  const track = publishedTrack()
  const id = (name: string) => [...net.stations.values()].find((s) => s.name === name)!.id

  it('follows the track between the stations of every leg, in travel order', () => {
    for (const [a, b] of [
      ['Colón', 'Benimaclet'],
      ['Benimaclet', 'Colón'],
      ['Paterna', 'Aeroport'],
      ['Torrent', 'Marítim'],
    ] as const) {
      const r = planJourneys(id(a), id(b), net)
      if (r.status !== 'ok') throw new Error(r.status)
      for (const leg of rideLegs(r.journeys[0]!)) {
        const ride = leg.options[0]!
        const g = rideGeometry(track, ride)
        expect(g).not.toBeNull()
        const { coordinates, stations } = g!
        expect(stations.map((s) => s.id)).toEqual(ride.stops)
        // Starts and ends at its stations: the track anchor of a platform may lie up to ~160 m
        // from the GTFS stop point (Àngel Guimerà has platforms 119 m apart).
        expect(distance(coordinates[0]!, net.stations.get(leg.from)!.position)).toBeLessThan(200)
        expect(distance(coordinates.at(-1)!, net.stations.get(leg.to)!.position)).toBeLessThan(200)
        // Track, not a straight line: at least as long as the chord, and not a wild detour.
        const chord = distance(coordinates[0]!, coordinates.at(-1)!)
        const length = lengthOf(coordinates)
        expect(length).toBeGreaterThanOrEqual(chord * 0.999)
        expect(length).toBeLessThan(chord * 3 + 500)
      }
    }
  })

  it('reverses with the direction of travel', () => {
    const go = planJourneys(id('Colón'), id('Benimaclet'), net)
    const back = planJourneys(id('Benimaclet'), id('Colón'), net)
    if (go.status !== 'ok' || back.status !== 'ok') throw new Error('no route')
    const g = rideGeometry(track, rideLegs(go.journeys[0]!)[0]!.options[0]!)!.coordinates
    const h = rideGeometry(track, rideLegs(back.journeys[0]!)[0]!.options[0]!)!.coordinates
    expect(distance(g[0]!, h.at(-1)!)).toBeLessThan(60)
    expect(distance(g.at(-1)!, h[0]!)).toBeLessThan(60)
  })
})
