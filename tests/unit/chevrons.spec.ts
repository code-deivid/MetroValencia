import { describe, expect, it } from 'vitest'
import { chevronGeometry, routeCoreWidth, STRIDE } from '@/map/chevrons'
import { toMercator } from '@/map/mercator'
import { published, publishedNetwork, publishedTrack } from './domain/published'
import { planJourneys } from '@/domain/planner'
import { routeDrawing } from '@/map/route'

const col = (g: NonNullable<ReturnType<typeof chevronGeometry>>, i: number, k: number) =>
  g.vertices[i * STRIDE + k]!

describe('direction chevrons', () => {
  it('projects to the Web Mercator unit square', () => {
    expect(toMercator([0, 0])).toEqual([0.5, 0.5])
    const [x, y] = toMercator([-0.376, 39.47])
    expect(x).toBeCloseTo(0.49896, 4)
    expect(y).toBeLessThan(0.5)
  })

  it('builds a ribbon per leg whose distance grows in the direction of travel', () => {
    const legs = [
      {
        coordinates: [
          [-0.38, 39.47],
          [-0.37, 39.47],
          [-0.37, 39.48],
        ] as [number, number][],
        ink: '#ffffff',
      },
      {
        coordinates: [
          [-0.37, 39.48],
          [-0.36, 39.49],
        ] as [number, number][],
        ink: '#000000',
      },
    ]
    const g = chevronGeometry(legs)!
    expect(g.vertices.length).toBe((3 + 2) * 2 * STRIDE)
    // Two triangles per segment; legs are not joined to each other.
    expect(g.indices.length).toBe((2 + 1) * 6)
    const distances = Array.from({ length: 10 }, (_, i) => col(g, i, 5))
    for (let i = 2; i < distances.length; i++)
      expect(distances[i]).toBeGreaterThanOrEqual(distances[i - 2]!)
    // Distance runs on across the transfer, so the flow continues.
    expect(col(g, 6, 5)).toBeCloseTo(col(g, 4, 5), 9)
    // Each leg keeps its own colour.
    expect([col(g, 0, 6), col(g, 9, 6)]).toEqual([1, 0])
    // Both sides of the ribbon.
    expect([col(g, 0, 4), col(g, 1, 4)]).toEqual([1, -1])
  })

  it.skipIf(!published)('reverses when the itinerary is swapped', () => {
    const network = { ...publishedNetwork(), lanes: undefined } as never as ReturnType<
      typeof publishedNetwork
    >
    const track = publishedTrack()
    const id = (name: string) => [...network.stations.values()].find((s) => s.name === name)!.id
    const forward = planJourneys(id('Colón'), id('Benimaclet'), network)
    const back = planJourneys(id('Benimaclet'), id('Colón'), network)
    if (forward.status !== 'ok' || back.status !== 'ok') throw new Error('no route')
    const a = routeDrawing(forward.journeys[0]!, track, network)!
    const b = routeDrawing(back.journeys[0]!, track, network)!
    const startA = a.legs[0]!.coordinates[0]!
    const endB = b.legs.at(-1)!.coordinates.at(-1)!
    // Where one starts the other ends (within a platform).
    expect(Math.abs(startA[0] - endB[0]) + Math.abs(startA[1] - endB[1])).toBeLessThan(0.003)
    expect(a.legs.every((l) => /^#[0-9a-f]{6}$/i.test(l.ink))).toBe(true)
  })

  it('flags the vertices of a walk, so it is drawn as dashes instead of chevrons', () => {
    const path: [number, number][] = [
      [-0.38, 39.47],
      [-0.37, 39.47],
    ]
    const g = chevronGeometry([
      { coordinates: path, ink: '#ffffff' },
      { coordinates: path, ink: '#55565a', kind: 'walk' },
    ])!
    const flags = Array.from({ length: g.vertices.length / STRIDE }, (_, v) =>
      g.vertices.at(v * STRIDE + 9),
    )
    expect(flags).toEqual([0, 0, 0, 0, 1, 1, 1, 1])
  })

  it('ignores empty input and scales with the route line', () => {
    expect(chevronGeometry([])).toBeNull()
    expect(chevronGeometry([{ coordinates: [[0, 0]], ink: '#fff' }])).toBeNull()
    expect(routeCoreWidth(16)).toBeGreaterThan(routeCoreWidth(12))
    expect(routeCoreWidth(4)).toBe(routeCoreWidth(8))
  })
})
