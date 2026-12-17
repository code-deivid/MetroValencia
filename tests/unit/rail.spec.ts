import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { NetworkData } from '@/data/network'
import { toMercator } from '@/map/mercator'
import {
  MAX_DEVIATION_METERS,
  MAX_LOD,
  METERS_PER_WORLD,
  MIN_LOD,
  RailGeometry,
  laneOffset,
  smooth,
  smoothTrack,
} from '@/map/rail/geometry'
import { markShape, segmentDistance, stationMarks } from '@/map/rail/marks'
import { LANE_STRIDE, laneMesh } from '@/map/rail/LanesLayer'
import { RailScene } from '@/map/rail/scene'
import { published, publishedNetwork } from './domain/published'
import { sampleNetwork } from './fixtures/network'

function drawnNetwork(): NetworkData {
  const read = (f: string) => JSON.parse(readFileSync(join(published!, 'geometry', f), 'utf8'))
  return {
    ...publishedNetwork(),
    lanes: read('render-lanes.geojson'),
    stationGeometry: read('render-stations.geojson'),
  } as unknown as NetworkData
}

describe('smoothing', () => {
  it('keeps the ends in place and never overshoots', () => {
    const step = Float64Array.from({ length: 60 }, (_, i) => (i < 30 ? 0 : 1))
    const out = smooth(step, 5)
    expect(out[0]).toBe(0)
    expect(out[59]).toBe(1)
    for (let i = 1; i < out.length; i++) {
      // A lane change becomes a gradual, monotonic slide.
      expect(out[i]!).toBeGreaterThanOrEqual(out[i - 1]! - 1e-12)
      expect(out[i]! - out[i - 1]!).toBeLessThan(0.12)
    }
  })

  it('keeps the ends of an itinerary exactly where they are', () => {
    const track: [number, number][] = [
      [-0.38, 39.47],
      [-0.375, 39.471],
      [-0.37, 39.47],
    ]
    const out = smoothTrack(track)
    expect(out[0]![0]).toBeCloseTo(-0.38, 8)
    expect(out.at(-1)![1]).toBeCloseTo(39.47, 8)
    expect(out.length).toBeGreaterThan(track.length)
  })
})

describe('station symbols', () => {
  it('puts one dot per line, evenly spaced on its lane', () => {
    const network = sampleNetwork()
    const scene = new RailScene()
    scene.setNetwork(network)
    const view = scene.view(15)!
    const [shape] = scene.shapes(view)
    expect(shape!.kind).toBe('interchange')
    expect(shape!.dots.map((d) => d.line)).toEqual(['L1', 'L4'])
    const [a, b] = shape!.dots
    expect(Math.hypot(a!.x - b!.x, a!.y - b!.y)).toBeCloseTo(view.scale.spacingWorld, 10)
  })

  it('does not call a shared station an interchange', () => {
    const network = sampleNetwork()
    network.stations.get('S3')!.kind = 'shared'
    expect(stationMarks(network)[0]!.kind).toBe('shared')
  })
})

describe('hit testing', () => {
  const scene = new RailScene()
  scene.setNetwork(sampleNetwork())

  it('finds the station on its symbol and a little around it, not far away', () => {
    expect(scene.stationAt(toMercator([-0.37, 39.47]), 15, 0)).toBe('S3')
    const px = 1 / (512 * 2 ** 15)
    const [x, y] = toMercator([-0.37, 39.47])
    expect(scene.stationAt([x + 24 * px, y], 15, 2)).toBeNull()
    expect(scene.stationAt([x + 18 * px, y], 15, 11)).toBe('S3')
  })

  it('tells parallel lines apart by the lane they are drawn on', () => {
    const { spacingWorld } = scene.view(16)!.scale
    const [x, y] = toMercator([-0.376, 39.47])
    // Both run east on the same track: L1 half a lane to the left (north), L4 to the right.
    expect(scene.lineAt([x, y - spacingWorld / 2], 16, 1)).toBe('L1')
    expect(scene.lineAt([x, y + spacingWorld / 2], 16, 1)).toBe('L4')
    expect(scene.lineAt([x, y + spacingWorld * 6], 16, 8)).toBeNull()
  })
})

describe.skipIf(!published)('published network', () => {
  const network = drawnNetwork()
  const geometry = new RailGeometry(network)

  it('never drifts from the real track at street level', () => {
    const [ox, oy] = geometry.origin
    let worst = 0
    for (const path of geometry.paths) {
      const raw = path.coordinates.map(toMercator).map(([x, y]) => [x - ox, y - oy] as const)
      const lod = geometry.at(MAX_LOD).get(path.id)!
      let k = 1
      for (let i = 0; i < lod.x.length; i++) {
        let best = Infinity
        let at = k
        // The path advances with the track: only look around the last match.
        for (let j = Math.max(1, k - 40); j < Math.min(raw.length, k + 400); j++) {
          const [a, b] = [raw[j - 1]!, raw[j]!]
          const d = segmentDistance(lod.x[i]!, lod.y[i]!, a[0], a[1], b[0], b[1])
          if (d < best) {
            best = d
            at = j
          }
        }
        k = at
        worst = Math.max(worst, best * METERS_PER_WORLD)
      }
    }
    expect(worst).toBeLessThanOrEqual(MAX_DEVIATION_METERS)
  })

  it.each([MIN_LOD, 11, 13, MAX_LOD])('has no steps sideways at level %i', (level) => {
    const scene = new RailScene()
    scene.setNetwork(network)
    const { scale, paths } = scene.view(level)!
    for (const p of paths.values()) {
      for (let i = 1; i < p.x.length; i++) {
        const along = Math.hypot(p.x[i]! - p.x[i - 1]!, p.y[i]! - p.y[i - 1]!) / scale.spacingWorld
        const side = Math.abs(
          laneOffset(p, scale, (v) => v[i]!) - laneOffset(p, scale, (v) => v[i - 1]!),
        )
        // A lane change never moves sideways faster than it moves forward.
        expect(side).toBeLessThanOrEqual(along + 0.05)
      }
    }
  })

  it('builds one unbroken ribbon per path', () => {
    const paths = geometry.at(13)
    const mesh = laneMesh(paths.values())
    const points = [...paths.values()].reduce((n, p) => n + p.x.length, 0)
    // Two vertices per point, plus a pair per end for the round caps.
    expect(mesh.vertices.length / LANE_STRIDE).toBe(2 * (points + 2 * paths.size))
    expect(mesh.indices.length).toBe(6 * (points + paths.size))
    expect([...mesh.vertices].every(Number.isFinite)).toBe(true)
  })

  it('shows every line of an interchange, far away in one row and close up on each platform', () => {
    const scene = new RailScene()
    scene.setNetwork(network)
    const empalme = [...network.stations.values()].find((s) => s.name === 'Empalme')!
    const mark = scene.marks.find((m) => m.station === empalme.id)!
    expect(mark.kind).toBe('interchange')
    const gaps = (zoom: number) => {
      const { scale, paths } = scene.view(zoom)!
      const { dots } = markShape(mark, paths, scale)
      expect(dots.map((d) => d.line).sort()).toEqual(['L1', 'L2', 'L4'])
      const distances = dots.flatMap((a, i) =>
        dots.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y) / scale.spacingWorld),
      )
      return distances.sort((a, b) => a - b)
    }
    const far = gaps(11)
    expect(far[0]).toBeCloseTo(1, 1)
    expect(far[1]).toBeCloseTo(1, 1)
    expect(far[2]).toBeCloseTo(2, 1)
    expect(gaps(18).at(-1)!).toBeGreaterThan(3)
  })
})
