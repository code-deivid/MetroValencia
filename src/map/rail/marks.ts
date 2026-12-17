import type { NetworkData, StationKind, StationStop } from '@/data/network'
import { item, must } from '@/domain/assert'
import { lanePoint, type LaneScaleAt, type PathLod } from './geometry'
import type { LaneSize } from './scale'

/**
 * Station symbols: where each one sits, shape included. Pure geometry, drawn by MarksLayer and
 * used for hit testing, so what answers a click is exactly what is seen.
 *
 * - One line: a white node ringed in the colour of the line.
 * - Several lines on the same track (`shared`): a slim capsule with a dot per line.
 * - An interchange: the same capsule, larger and with a heavy ink outline.
 *
 * Each dot sits on the lane of its line. When the platforms of a station are on separate tracks the
 * capsule stretches over the real distance between them; where that distance is too small to read,
 * the dots gather in a single even row, and spread apart again while zooming in.
 */

export type MarkKind = 'single' | 'shared' | 'interchange'

export interface StationMark {
  station: string
  kind: MarkKind
  /** Label priority, also used for the zoom from which the symbol shows. */
  rank: number
  /** Lines stopping on the same track, together. Most lines first. */
  groups: StationStop[][]
}

export interface MarkDot {
  line: string
  x: number
  y: number
}

/** A symbol in world units, relative to the origin of the geometry. */
export interface MarkShape {
  station: string
  kind: MarkKind
  dots: MarkDot[]
  /** Segments that make up the capsule; one of zero length for a single node. */
  spine: [MarkDot, MarkDot][]
}

/** Label and symbol priority: interchanges, then termini, then shared stations, then the rest. */
export function stationRank(kind: StationKind, terminus: boolean): number {
  if (kind === 'interchange') return 0
  if (terminus) return 1
  if (kind === 'shared' || kind === 'branch-point') return 2
  return 3
}

export function stationMarks(
  network: Pick<NetworkData, 'stationGeometry' | 'stations' | 'lines'>,
): StationMark[] {
  const termini = new Set(network.lines.flatMap((l) => l.destinations.flat()))
  return network.stationGeometry.features.map(({ properties: { station, groups } }) => {
    const kind = network.stations.get(station)?.kind ?? 'single'
    const several = groups.flat().length > 1
    return {
      station,
      // Being on several lines is not enough to be an interchange: that comes from the service data.
      kind: !several ? 'single' : kind === 'interchange' ? 'interchange' : 'shared',
      rank: stationRank(kind, termini.has(station)),
      groups,
    }
  })
}

export interface MarkSize {
  /** White interior (radius), outline and dots, in pixels. */
  inner: number
  stroke: number
  dot: number
}

export function markSize(kind: MarkKind, { spacing }: LaneSize): MarkSize {
  if (kind === 'interchange')
    return { inner: spacing * 0.78, stroke: Math.max(1.3, spacing * 0.27), dot: spacing * 0.41 }
  if (kind === 'shared')
    return { inner: spacing * 0.64, stroke: Math.max(0.9, spacing * 0.13), dot: spacing * 0.34 }
  return { inner: spacing * 0.5, stroke: Math.max(1.1, spacing * 0.32), dot: 0 }
}

const clamp01 = (t: number) => Math.min(1, Math.max(0, t))
const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Two tracks within this angle (its sine) count as parallel. */
const PARALLEL_SINE = 0.5

export function markShape(
  mark: StationMark,
  paths: Map<string, PathLod>,
  scale: LaneScaleAt,
  onAxis = false,
): MarkShape {
  const { spacingWorld } = scale
  const groups = mark.groups.map((stops) => {
    const axis = item(stops, 0)
    const { nx, ny } = lanePoint(must(paths.get(axis.path), axis.path), axis.at, scale)
    const dots = stops
      .map(({ line, path, at }) => {
        const p = lanePoint(must(paths.get(path), path), at, scale, onAxis)
        return { line, x: p.x, y: p.y }
      })
      .sort((a, b) => a.x * nx + a.y * ny - (b.x * nx + b.y * ny))
    return { nx, ny, dots }
  })
  const main = item(groups, 0)
  const joints: [MarkDot, MarkDot][] = []

  if (groups.length > 1) {
    // The closest pair of dots between each group and the previous ones joins the platforms.
    let nearest = Infinity
    let parallel = true
    for (let g = 1; g < groups.length; g++) {
      const own = item(groups, g)
      let pair: [MarkDot, MarkDot] = [item(main.dots, 0), item(own.dots, 0)]
      let d = Infinity
      for (const a of groups.slice(0, g).flatMap((x) => x.dots))
        for (const b of own.dots) {
          const ab = Math.hypot(a.x - b.x, a.y - b.y)
          if (ab < d) {
            d = ab
            pair = [a, b]
          }
        }
      joints.push(pair)
      nearest = Math.min(nearest, d / spacingWorld)
      parallel &&= Math.abs(main.nx * own.ny - main.ny * own.nx) < PARALLEL_SINE
    }
    // 0: one even row; 1: every dot on its own track. Never while the dots would overlap.
    const spread = parallel ? smoothstep(0.85, 1, nearest) : smoothstep(1.3, 2.3, nearest)
    if (spread < 1) {
      const all = groups.flatMap((g) => g.dots)
      const cx = all.reduce((s, p) => s + p.x, 0) / all.length
      const cy = all.reduce((s, p) => s + p.y, 0) / all.length
      const side = (g: (typeof groups)[number]) => {
        const p = item(g.dots, g.dots.length >> 1)
        return g === main ? 0 : (p.x - cx) * main.nx + (p.y - cy) * main.ny < 0 ? -1 : 1
      }
      const row = [...groups].sort((a, b) => side(a) - side(b)).flatMap((g) => g.dots)
      row.forEach((p, i) => {
        const along = (i - (row.length - 1) / 2) * spacingWorld
        p.x += (cx + main.nx * along - p.x) * (1 - spread)
        p.y += (cy + main.ny * along - p.y) * (1 - spread)
      })
    }
  }

  const spine: [MarkDot, MarkDot][] = groups.map((g) => [item(g.dots, 0), item(g.dots, -1)])
  return {
    station: mark.station,
    kind: mark.kind,
    dots: groups.flatMap((g) => g.dots),
    spine: [...spine, ...joints],
  }
}

/** Distance from a point to a segment. */
export function segmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  const t = len2 > 0 ? clamp01(((px - ax) * dx + (py - ay) * dy) / len2) : 0
  return Math.hypot(px - ax - dx * t, py - ay - dy * t)
}
