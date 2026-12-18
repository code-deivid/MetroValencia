import type { NetworkData } from '@/data/network'
import { item } from './assert'
import type { Point, Schematic } from './schematic'

/**
 * Fare zones of Metrovalencia: A, B, the stations that belong to both (overlap) and «+», the
 * special zone of Aeroport. «+» is not a third ring (there is no zone C): it is one station with
 * its own supplement.
 *
 * Source: GTFS `stops.txt`, field `zone_id` («A», «B», «A B», «+»), checked station by station
 * against FGV's «Plànol zonal tarifari» (FGV-01/2026) on 18/12/2026. No prices here: fares and
 * ticket advice are out of scope for now.
 */
export type FareZone = 'A' | 'B' | 'AB' | 'plus'

/** Order of the legend, and of drawing (later ones on top). */
export const FARE_ZONES: readonly FareZone[] = ['B', 'AB', 'A', 'plus']

/** The GTFS value, as published. Anything else is unknown: never guessed. */
export function parseFareZone(gtfs: string | null | undefined): FareZone | null {
  const value = (gtfs ?? '').trim().replace(/\s+/g, ' ').toUpperCase()
  if (value === 'A') return 'A'
  if (value === 'B') return 'B'
  if (value === 'A B' || value === 'AB' || value === 'B A') return 'AB'
  if (value === '+') return 'plus'
  return null
}

/** Which zones a station counts as: an overlap station is in A and in B. */
export function zoneMembership(zone: FareZone): { a: boolean; b: boolean; plus: boolean } {
  return {
    a: zone === 'A' || zone === 'AB',
    b: zone === 'B' || zone === 'AB',
    plus: zone === 'plus',
  }
}

/** The letters shown on the plan and in the card. */
export const ZONE_MARK: Record<FareZone, string> = { A: 'A', B: 'B', AB: 'A·B', plus: '+' }

// Drawing on the plan -----------------------------------------------------------------------------

export interface ZoneBand {
  zone: FareZone
  /** One SVG path: every stretch of track in that zone, and a dot for each of its stations. */
  d: string
}

export interface ZoneMarker {
  zone: FareZone
  at: Point
}

export interface ZoneLayer {
  bands: ZoneBand[]
  markers: ZoneMarker[]
}

const length = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])

/** Splits a polyline at half its length: each half belongs to the station at its end. */
export function splitHalf(points: Point[]): [Point[], Point[]] {
  const total = points.slice(1).reduce((sum, p, i) => sum + length(item(points, i), p), 0)
  let walked = 0
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [item(points, i - 1), item(points, i)]
    const step = length(a, b)
    if (walked + step >= total / 2) {
      const t = step ? (total / 2 - walked) / step : 0
      const mid: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
      return [
        [...points.slice(0, i), mid],
        [mid, ...points.slice(i)],
      ]
    }
    walked += step
  }
  return [points, [item(points, -1)]]
}

const svg = (run: Point[]) =>
  run.length === 1
    ? `M${item(run, 0).map(round).join(' ')}l0 0`
    : `M${run.map((p) => p.map(round).join(' ')).join('L')}`
const round = (n: number) => Math.round(n * 10) / 10

/**
 * The zone layer of the plan, built from each station's zone and the plan's own track: every
 * stretch between two stops is shared half and half between their zones, so a band changes zone
 * midway between the last station of one and the first of the next. Nothing is copied from the
 * official map: only the membership of each station.
 */
export function zoneLayer(
  plan: Schematic,
  network: Pick<NetworkData, 'stations' | 'variants'>,
  zoneOf: (station: string) => FareZone | null,
): ZoneLayer {
  const runs = new Map<FareZone, Point[][]>(FARE_ZONES.map((z) => [z, []]))
  const seen = new Set<string>()
  const adjacency = new Map<string, Set<string>>()
  for (const variant of network.variants) {
    if (variant.role !== 'full') continue
    variant.stops.slice(1).forEach((b, i) => {
      const a = item(variant.stops, i)
      const pair = [a, b].sort().join('|')
      if (seen.has(`${variant.line} ${pair}`)) return
      seen.add(`${variant.line} ${pair}`)
      const [za, zb] = [zoneOf(a), zoneOf(b)]
      if (za && za === zb) {
        adjacency.set(a, (adjacency.get(a) ?? new Set()).add(b))
        adjacency.set(b, (adjacency.get(b) ?? new Set()).add(a))
      }
      let points: Point[]
      try {
        points = plan.route(variant.line, [a, b]).points
      } catch {
        return
      }
      if (points.length < 2) return
      const [first, second] = splitHalf(points)
      if (za) runs.get(za)?.push(first)
      if (zb) runs.get(zb)?.push(second)
    })
  }
  for (const [station, at] of plan.stationAt) {
    const zone = zoneOf(station)
    if (zone) runs.get(zone)?.push([at])
  }
  const bands = FARE_ZONES.flatMap((zone) => {
    const list = runs.get(zone) ?? []
    return list.length ? [{ zone, d: list.map(svg).join('') }] : []
  })
  return { bands, markers: zoneMarkers(plan, zoneOf, adjacency, runs) }
}

/** Groups of neighbouring stations in the same zone. */
function clusters(stations: string[], adjacency: Map<string, Set<string>>): string[][] {
  const left = new Set(stations)
  const groups: string[][] = []
  for (const start of stations) {
    if (!left.has(start)) continue
    const group: string[] = []
    const queue = [start]
    left.delete(start)
    for (const s of queue) {
      group.push(s)
      for (const n of adjacency.get(s) ?? [])
        if (left.has(n)) {
          left.delete(n)
          queue.push(n)
        }
    }
    groups.push(group)
  }
  return groups
}

/** Rough box of a station name, from the label anchor (the plan draws names at 16.5 units). */
function nameBoxes(plan: Schematic) {
  return plan.marks.map(({ label: { side, rows, at } }) => {
    const width = Math.max(...rows.map((r) => r.length)) * 9 + 6
    const height = rows.length * 18 + 4
    const x = side.endsWith('l')
      ? at[0] - width
      : side === 'a' || side === 'b'
        ? at[0] - width / 2
        : at[0]
    const y = side.startsWith('a')
      ? at[1] - height
      : side.startsWith('b')
        ? at[1] - 4
        : at[1] - height / 2
    return { x, y, width, height }
  })
}

/**
 * One letter per group of three or more stations (and for Aeroport): beside the band, in the
 * clearest spot near the middle of the group, away from the track, the symbols and the names.
 */
function zoneMarkers(
  plan: Schematic,
  zoneOf: (station: string) => FareZone | null,
  adjacency: Map<string, Set<string>>,
  runs: Map<FareZone, Point[][]>,
): ZoneMarker[] {
  const track: Point[] = []
  for (const list of runs.values())
    for (const run of list)
      run.slice(1).forEach((b, i) => {
        const a = item(run, i)
        const n = Math.max(1, Math.ceil(length(a, b) / 8))
        for (let k = 0; k <= n; k++)
          track.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
      })
  const names = nameBoxes(plan)
  const stations = [...plan.stationAt.values()]
  const clear = ([x, y]: Point) =>
    track.every((p) => length(p, [x, y]) >= 30) &&
    stations.every((p) => length(p, [x, y]) >= 34) &&
    names.every(
      (b) => x < b.x - 16 || x > b.x + b.width + 16 || y < b.y - 16 || y > b.y + b.height + 16,
    )

  const markers: ZoneMarker[] = []
  for (const zone of FARE_ZONES) {
    const members = [...plan.stationAt.keys()].filter((s) => zoneOf(s) === zone)
    for (const group of clusters(members, adjacency)) {
      if (group.length < 3 && zone !== 'plus') continue
      // From the middle of the group outwards, the first clear spot around a station.
      const ordered = [...group].sort(
        (a, b) =>
          Math.abs(group.indexOf(a) - group.length / 2) -
          Math.abs(group.indexOf(b) - group.length / 2),
      )
      let found: Point | null = null
      for (const station of ordered) {
        const at = plan.stationAt.get(station)
        if (!at) continue
        for (const r of [40, 52, 64])
          for (let k = 0; k < 16 && !found; k++) {
            const angle = (k / 16) * Math.PI * 2
            const spot: Point = [at[0] + Math.cos(angle) * r, at[1] + Math.sin(angle) * r]
            if (clear(spot)) found = spot
          }
        if (found) break
      }
      if (found) markers.push({ zone, at: [round(found[0]), round(found[1])] })
    }
  }
  return markers
}
