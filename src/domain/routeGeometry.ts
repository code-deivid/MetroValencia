import type { TrackGeometry } from '@/data/network'
import { item } from './assert'

/**
 * Track geometry of an itinerary: each ride is cut out of the OSM track path of the variant that
 * makes it (geometry/variant-paths.json), between the track anchors of its boarding and alighting
 * stations. The track is only drawn here, never used to decide the route (planner.ts).
 */

export type Coord = [number, number]

const pathCache = new WeakMap<TrackGeometry, Map<string, Coord[]>>()

/** The whole track path of a variant, in travel order. */
export function variantTrack(track: TrackGeometry, variantId: string): Coord[] {
  let cache = pathCache.get(track)
  if (!cache) pathCache.set(track, (cache = new Map()))
  const cached = cache.get(variantId)
  if (cached) return cached
  const out: Coord[] = []
  for (const ref of track.paths[variantId] ?? []) {
    const reversed = ref.startsWith('-')
    const coords = track.segments.get(reversed ? ref.slice(1) : ref)
    if (!coords) continue
    const ordered = reversed ? [...coords].reverse() : coords
    for (const c of ordered) {
      const last = out.at(-1)
      if (!last || last[0] !== c[0] || last[1] !== c[1]) out.push(c)
    }
  }
  cache.set(variantId, out)
  return out
}

/** Local metres per degree at a latitude (equirectangular; error < 0.1 % across the network). */
function scale(lat: number): [number, number] {
  return [111_320 * Math.cos((lat * Math.PI) / 180), 110_574]
}

export function distance(a: Coord, b: Coord): number {
  const [kx, ky] = scale((a[1] + b[1]) / 2)
  return Math.hypot((a[0] - b[0]) * kx, (a[1] - b[1]) * ky)
}

/** Position along a path: segment index and fraction within it. */
interface Along {
  index: number
  t: number
}

/** Closest point of the path to `p`, searching from `from` onwards (stations come in order). */
export function project(path: Coord[], p: Coord, from: Along = { index: 0, t: 0 }): Along {
  const [kx, ky] = scale(p[1])
  let best = { index: from.index, t: from.t, d: Infinity }
  for (let i = from.index; i < path.length - 1; i++) {
    const a = item(path, i)
    const b = item(path, i + 1)
    const dx = (b[0] - a[0]) * kx
    const dy = (b[1] - a[1]) * ky
    const len2 = dx * dx + dy * dy
    let t = len2 ? ((p[0] - a[0]) * kx * dx + (p[1] - a[1]) * ky * dy) / len2 : 0
    t = Math.max(i === from.index ? from.t : 0, Math.min(1, t))
    const x = a[0] + (b[0] - a[0]) * t
    const y = a[1] + (b[1] - a[1]) * t
    const d = Math.hypot((x - p[0]) * kx, (y - p[1]) * ky)
    if (d < best.d) best = { index: i, t, d }
  }
  return { index: best.index, t: best.t }
}

export function pointAt(path: Coord[], { index, t }: Along): Coord {
  const a = item(path, index)
  const b = path[index + 1] ?? a
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}

/** The part of the path between two positions, endpoints included. */
export function slice(path: Coord[], start: Along, end: Along): Coord[] {
  const out: Coord[] = [pointAt(path, start)]
  for (let i = start.index + 1; i <= end.index; i++) out.push(item(path, i))
  out.push(pointAt(path, end))
  return out.filter(
    (c, i) => i === 0 || c[0] !== item(out, i - 1)[0] || c[1] !== item(out, i - 1)[1],
  )
}

/** The point halfway along a path, measured on the ground. */
export function midpoint(path: Coord[]): Coord {
  let left = lengthOf(path) / 2
  for (let i = 1; i < path.length; i++) {
    const a = item(path, i - 1)
    const b = item(path, i)
    const d = distance(a, b)
    if (d > 0 && d >= left) return pointAt(path, { index: i - 1, t: left / d })
    left -= d
  }
  return item(path, -1)
}

export function lengthOf(coords: Coord[]): number {
  let total = 0
  for (let i = 1; i < coords.length; i++) total += distance(item(coords, i - 1), item(coords, i))
  return total
}

export function anchorOf(track: TrackGeometry, station: string, line: string): Coord | null {
  const anchor = track.anchors[station]
  return anchor ? (anchor.byLine?.[line] ?? anchor.position) : null
}

/**
 * Track of one ride: the variant's path from its boarding station to its alighting station, with
 * the position of every station it passes. Null if the data lack the path (never a straight line).
 */
export function rideGeometry(
  track: TrackGeometry,
  ride: { variant: string; line: string; stops: string[] },
): { coordinates: Coord[]; stations: { id: string; position: Coord }[] } | null {
  const path = variantTrack(track, ride.variant)
  if (path.length < 2) return null
  const stations: { id: string; position: Coord; along: Along }[] = []
  let cursor: Along = { index: 0, t: 0 }
  for (const id of ride.stops) {
    const anchor = anchorOf(track, id, ride.line)
    if (!anchor) return null
    cursor = project(path, anchor, cursor)
    stations.push({ id, position: pointAt(path, cursor), along: cursor })
  }
  const coordinates = slice(path, item(stations, 0).along, item(stations, -1).along)
  if (coordinates.length < 2) return null
  return { coordinates, stations: stations.map(({ id, position }) => ({ id, position })) }
}

/** The point a fraction (0–1) of the way along a path, by distance. */
export function alongFraction(path: Coord[], fraction: number): Coord {
  if (path.length < 2) return item(path, 0)
  const total = lengthOf(path)
  let left = Math.max(0, Math.min(1, fraction)) * total
  for (let i = 1; i < path.length; i++) {
    const a = item(path, i - 1)
    const b = item(path, i)
    const d = distance(a, b)
    if (left <= d || i === path.length - 1) {
      const t = d ? Math.min(1, left / d) : 0
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    }
    left -= d
  }
  return item(path, -1)
}
