import type { LaneProperties, NetworkData } from '@/data/network'
import { item } from '@/domain/assert'
import { toMercator } from '../mercator'

/**
 * Display geometry of the railway lines.
 *
 * The published tracks (OSM) are never modified: this module derives, for each zoom level, a smooth
 * centreline from them, together with the lane each line takes along the way. Two things make the
 * lines look continuous:
 *
 * - A line is ONE path from end to end, not a chain of pieces: there are no joints to hide.
 * - The lane is a smooth function of the distance travelled, so changing lanes is a gentle curve
 *   instead of a staircase of constant offsets.
 *
 * The smoothing is small (a few metres at street level, a few pixels in the overview) and bounded:
 * see MAX_DEVIATION_METERS and tests/unit/rail.spec.ts.
 */

/** Smoothing of the track at street zoom: enough to turn OSM's straight chords into curves (m). */
const TRACK_SIGMA_METERS = 6
/** In the overview the track is smoothed in pixels: bends tighter than the lane bundle fold over. */
const TRACK_SIGMA_PX = 3.5
/** Length over which a line slides from one lane to another. */
const LANE_SIGMA_METERS = 42
const LANE_SIGMA_PX = 9
/** Tunnel mouths fade in instead of starting with a cut. */
const TUNNEL_SIGMA_METERS = 12
/** Furthest the drawn centreline may be from the real track at street zoom (m). */
export const MAX_DEVIATION_METERS = 8

export const MIN_LOD = 8
/** From here the smoothing is fixed in metres: closer zooms share the same geometry. */
export const MAX_LOD = 16

const EARTH = 40_075_016.7
const RAD = Math.PI / 180

/** Metres per Mercator world unit ([0, 1]) at the latitude of Valencia. */
export const METERS_PER_WORLD = EARTH * Math.cos(39.47 * RAD)

export const metersPerPixel = (zoom: number) => METERS_PER_WORLD / (512 * 2 ** zoom)

export interface RailPath extends LaneProperties {
  coordinates: [number, number][]
}

interface Beside {
  shift: Float64Array
  gap: Float64Array
}

/** One path at one level of detail. Positions are Mercator units relative to the scene's origin. */
export interface PathLod {
  id: string
  line: string
  /** Distance along the published path at each vertex (m). */
  at: Float64Array
  x: Float64Array
  y: Float64Array
  /** Unit normal, to the right of the direction of the path. */
  nx: Float64Array
  ny: Float64Array
  /** Lane taken, in lane widths to the right. */
  lane: Float64Array
  /**
   * Tracks of other lines on each side: the extra shift that keeps both apart when they do not fit
   * side by side, and the real gap between them (m, per lane needed).
   */
  beside: [Beside, Beside]
  /** 0 on the surface, 1 underground. */
  tunnel: Float64Array
}

/** Same distance as the data pipeline (scripts/lib/geo.ts): `at` values are measured with it. */
function meters(a: [number, number], b: [number, number]): number {
  const x = (b[0] - a[0]) * RAD * Math.cos(((a[1] + b[1]) / 2) * RAD)
  return Math.hypot(x, (b[1] - a[1]) * RAD) * 6_371_008.8
}

/** The point of a published path at a distance from its start (m). */
export function pathPoint(coordinates: [number, number][], at: number): [number, number] {
  let left = at
  for (let i = 1; i < coordinates.length; i++) {
    const a = item(coordinates, i - 1)
    const b = item(coordinates, i)
    const length = meters(a, b)
    if (left <= length) {
      const t = length > 0 ? Math.max(0, left / length) : 0
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    }
    left -= length
  }
  return item(coordinates, -1)
}

/**
 * Gaussian-like smoothing (three moving averages). The window shrinks towards the ends, so the
 * first and last values stay exactly where they are.
 */
export function smooth(values: Float64Array, sigma: number): Float64Array {
  const radius = Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2)
  if (radius < 1) return values.slice()
  const n = values.length
  let current = values.slice()
  const sum = new Float64Array(n + 1)
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < n; i++) sum[i + 1] = item(sum, i) + item(current, i)
    const next = new Float64Array(n)
    for (let i = 0; i < n; i++) {
      const r = Math.min(radius, i, n - 1 - i)
      next[i] = (item(sum, i + r + 1) - item(sum, i - r)) / (2 * r + 1)
    }
    current = next
  }
  return current
}

/** Neighbouring tracks on one side (-1: the line moves left; 1: right), sampled along the path. */
function besideSamples(path: RailPath, side: number, n: number, step: number): Beside {
  const index = (d: number) => Math.min(n - 1, Math.max(0, Math.round(d / step)))
  const shift = new Float64Array(n)
  const gap = new Float64Array(n).fill(-1)
  for (const run of path.beside.filter((b) => Math.sign(b.shift) === side)) {
    const last = index(item(run.gap, -1)[0])
    for (let i = index(item(run.gap, 0)[0]), k = 0; i <= last; i++) {
      const d = i * step
      while (k < run.gap.length - 2 && item(run.gap, k + 1)[0] < d) k++
      const [d0, g0] = item(run.gap, k)
      const [d1, g1] = run.gap[k + 1] ?? [d0, g0]
      const t = d1 > d0 ? Math.min(1, Math.max(0, (d - d0) / (d1 - d0))) : 0
      shift[i] = run.shift
      gap[i] = (g0 + (g1 - g0) * t) / run.need
    }
  }
  // Outside the runs the gap keeps the nearest value: the shift fades out there, not the gap.
  let held = -1
  for (let i = 0; i < n; i++) {
    if (item(gap, i) >= 0) held = item(gap, i)
    else if (held >= 0) gap[i] = held
  }
  for (let i = n - 1; i >= 0; i--) {
    if (item(gap, i) >= 0) held = item(gap, i)
    else gap[i] = Math.max(0, held)
  }
  return { shift, gap }
}

function pathLod(path: RailPath, origin: [number, number], lod: number): PathLod {
  const px = metersPerPixel(lod)
  const trackSigma = Math.max(TRACK_SIGMA_METERS, lod >= MAX_LOD ? 0 : TRACK_SIGMA_PX * px)
  const laneSigma = Math.max(LANE_SIGMA_METERS, lod >= MAX_LOD ? 0 : LANE_SIGMA_PX * px)

  // 1. Even samples along the published track.
  const raw = path.coordinates
  const points = raw.map(toMercator)
  const dist = [0]
  for (let i = 1; i < raw.length; i++)
    dist.push(item(dist, i - 1) + meters(item(raw, i - 1), item(raw, i)))
  const total = item(dist, -1)
  const n = Math.max(8, Math.ceil(total / (trackSigma / 3))) + 1
  const step = total / (n - 1)
  const x = new Float64Array(n)
  const y = new Float64Array(n)
  for (let i = 0, k = 0; i < n; i++) {
    const d = i * step
    while (k < raw.length - 2 && item(dist, k + 1) < d) k++
    const span = item(dist, k + 1) - item(dist, k)
    const t = span > 0 ? Math.min(1, (d - item(dist, k)) / span) : 0
    const a = item(points, k)
    const b = item(points, k + 1)
    x[i] = a[0] + (b[0] - a[0]) * t - origin[0]
    y[i] = a[1] + (b[1] - a[1]) * t - origin[1]
  }

  // 2. Lane and tunnel as functions of the distance.
  const index = (d: number) => Math.min(n - 1, Math.max(0, Math.round(d / step)))
  const lane = new Float64Array(n)
  path.lanes.forEach(([from, value], i) => {
    lane.fill(value, index(from), i + 1 < path.lanes.length ? index(item(path.lanes, i + 1)[0]) : n)
  })
  const tunnel = new Float64Array(n)
  for (const [from, to] of path.tunnels) tunnel.fill(1, index(from), index(to) + 1)

  // 3. Smooth everything; the lane more slowly than the track.
  const sx = smooth(x, trackSigma / step)
  const sy = smooth(y, trackSigma / step)
  const sl = smooth(lane, laneSigma / step)
  const sb = [-1, 1].map((side) => {
    const { shift, gap } = besideSamples(path, side, n, step)
    return { shift: smooth(shift, laneSigma / step), gap: smooth(gap, laneSigma / step) }
  }) as [Beside, Beside]
  const st = smooth(tunnel, Math.max(TUNNEL_SIGMA_METERS, px) / step)

  // 4. Keep the drawn part, dropping the vertices a straight run does not need.
  const keep: number[] = []
  const first = index(path.draw[0])
  const end = Math.max(first + 1, index(path.draw[1]))
  const heading = (i: number) => {
    const a = Math.max(0, i - 1)
    const b = Math.min(n - 1, i + 1)
    return Math.atan2(item(sy, b) - item(sy, a), item(sx, b) - item(sx, a))
  }
  const longest = Math.max(1, Math.round((60 * px) / step))
  let lastHeading = 0
  for (let i = first; i <= end; i++) {
    const h = heading(i)
    const p = keep[keep.length - 1]
    const turned = Math.abs(Math.atan2(Math.sin(h - lastHeading), Math.cos(h - lastHeading)))
    if (
      p === undefined ||
      i === end ||
      i - p >= longest ||
      turned > 0.022 ||
      Math.abs(item(sl, i) - item(sl, p)) > 0.03 ||
      sb.some(({ shift }) => Math.abs(item(shift, i) - item(shift, p)) > 0.03) ||
      Math.abs(item(st, i) - item(st, p)) > 0.2
    ) {
      keep.push(i)
      lastHeading = h
    }
  }
  const pick = (values: Float64Array) => Float64Array.from(keep, (i) => item(values, i))
  return {
    id: path.id,
    line: path.line,
    at: Float64Array.from(keep, (i) => i * step),
    x: pick(sx),
    y: pick(sy),
    // Right of the direction of travel, with y growing to the south.
    nx: Float64Array.from(keep, (i) => -Math.sin(heading(i))),
    ny: Float64Array.from(keep, (i) => Math.cos(heading(i))),
    lane: pick(sl),
    beside: [
      { shift: pick(sb[0].shift), gap: pick(sb[0].gap) },
      { shift: pick(sb[1].shift), gap: pick(sb[1].gap) },
    ],
    tunnel: pick(st),
  }
}

/** Distance between lanes at a zoom, in world units and in metres. */
export interface LaneScaleAt {
  spacingWorld: number
  spacingMeters: number
}

/** Lanes to the right of the track at a position of a path, neighbouring tracks included. */
export function laneOffset(
  path: PathLod,
  { spacingMeters }: LaneScaleAt,
  at: (values: Float64Array) => number,
): number {
  return path.beside.reduce(
    (offset, { shift, gap }) =>
      offset + at(shift) * Math.min(1, Math.max(0, 1 - at(gap) / spacingMeters)),
    at(path.lane),
  )
}

export interface LanePoint {
  x: number
  y: number
  nx: number
  ny: number
}

/** Where a line runs at a distance along its path: on its lane, or on the track axis. */
export function lanePoint(
  path: PathLod,
  at: number,
  scale: LaneScaleAt,
  onAxis = false,
): LanePoint {
  let lo = 0
  let hi = path.at.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (item(path.at, mid) <= at) lo = mid
    else hi = mid
  }
  const a0 = item(path.at, lo)
  const a1 = item(path.at, hi)
  const t = a1 > a0 ? Math.min(1, Math.max(0, (at - a0) / (a1 - a0))) : 0
  const mix = (v: Float64Array) => item(v, lo) + (item(v, hi) - item(v, lo)) * t
  const nx = mix(path.nx)
  const ny = mix(path.ny)
  const len = Math.hypot(nx, ny) || 1
  const offset = onAxis ? 0 : laneOffset(path, scale, mix) * scale.spacingWorld
  return {
    x: mix(path.x) + (nx / len) * offset,
    y: mix(path.y) + (ny / len) * offset,
    nx: nx / len,
    ny: ny / len,
  }
}

/** All the paths of a network, at every level of detail (computed the first time each is drawn). */
export class RailGeometry {
  readonly origin: [number, number]
  readonly paths: RailPath[]
  private readonly cache = new Map<number, Map<string, PathLod>>()

  constructor(network: Pick<NetworkData, 'lanes'>) {
    this.paths = network.lanes.features.map((f) => ({
      ...f.properties,
      coordinates: f.geometry.coordinates as [number, number][],
    }))
    const first = this.paths[0]?.coordinates[0]
    this.origin = first ? toMercator(first) : [0.5, 0.5]
  }

  static level(zoom: number): number {
    return Math.min(MAX_LOD, Math.max(MIN_LOD, Math.round(zoom)))
  }

  at(level: number): Map<string, PathLod> {
    const cached = this.cache.get(level)
    if (cached) return cached
    const lods = new Map(this.paths.map((p) => [p.id, pathLod(p, this.origin, level)]))
    this.cache.set(level, lods)
    return lods
  }
}

/** Smooths a single track (an itinerary's ride) exactly like the network under it. */
export function smoothTrack(coordinates: [number, number][]): [number, number][] {
  const total = coordinates.reduce(
    (sum, c, i) => (i ? sum + meters(item(coordinates, i - 1), c) : 0),
    0,
  )
  if (coordinates.length < 2 || total < 1) return coordinates
  const lod = pathLod(
    {
      id: '',
      line: '',
      length: total,
      draw: [0, total],
      lanes: [[0, 0]],
      beside: [],
      tunnels: [],
      coordinates,
    },
    [0, 0],
    MAX_LOD,
  )
  const out: [number, number][] = []
  for (let i = 0; i < lod.x.length; i++) {
    const lon = item(lod.x, i) * 360 - 180
    const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * item(lod.y, i)))) / RAD
    out.push([lon, lat])
  }
  return out
}
