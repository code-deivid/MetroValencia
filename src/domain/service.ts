import type { NetworkData, NetworkVariant } from '@/data/network'

/**
 * Service facts derived from the GTFS variants (stop sequences): which trains call at a station,
 * where they go, which lines a station connects to. Nothing here depends on the track geometry.
 */

/** A variant whose trips are fewer than this share of its line's trips is an occasional service. */
export const OCCASIONAL_SHARE = 0.05

export interface ServiceIndex {
  /** Variants calling at each station, with the position of the station in the variant. */
  calls: Map<string, { variant: NetworkVariant; index: number }[]>
  /** Scheduled trips of each line over the validity period. */
  lineTrips: Map<string, number>
  variants: Map<string, NetworkVariant>
}

const cache = new WeakMap<NetworkData, ServiceIndex>()

export function serviceIndex(network: Pick<NetworkData, 'variants'>): ServiceIndex {
  const cached = cache.get(network as NetworkData)
  if (cached) return cached
  const calls: ServiceIndex['calls'] = new Map()
  const lineTrips = new Map<string, number>()
  for (const variant of network.variants) {
    lineTrips.set(variant.line, (lineTrips.get(variant.line) ?? 0) + variant.trips)
    variant.stops.forEach((stop, index) => {
      const list = calls.get(stop)
      if (list) list.push({ variant, index })
      else calls.set(stop, [{ variant, index }])
    })
  }
  const index = { calls, lineTrips, variants: new Map(network.variants.map((v) => [v.id, v])) }
  cache.set(network as NetworkData, index)
  return index
}

export function isOccasional(trips: number, line: string, index: ServiceIndex): boolean {
  return trips < (index.lineTrips.get(line) ?? 0) * OCCASIONAL_SHARE
}

export interface DirectionService {
  /** Destination stations, most trips first. */
  destinations: { station: string; trips: number }[]
  trips: number
}

export interface LineService {
  line: string
  /** The line calls here only on a few trips (e.g. a line running over another line's track). */
  occasional: boolean
  /** Departures from this station, by direction; a direction is absent at a terminus. */
  directions: DirectionService[]
}

/**
 * Departing services at a station, per line and direction: the trains that call here and go on,
 * with their destinations. Lines are in network order.
 */
export function stationServices(
  stationId: string,
  network: Pick<NetworkData, 'variants' | 'lines'>,
): LineService[] {
  const index = serviceIndex(network)
  const byLine = new Map<string, Map<number, Map<string, number>>>()
  for (const { variant, index: i } of index.calls.get(stationId) ?? []) {
    if (i === variant.stops.length - 1) continue
    const dirs = byLine.get(variant.line) ?? new Map<number, Map<string, number>>()
    byLine.set(variant.line, dirs)
    const dests = dirs.get(variant.direction) ?? new Map<string, number>()
    dirs.set(variant.direction, dests)
    dests.set(variant.destination, (dests.get(variant.destination) ?? 0) + variant.trips)
  }
  const order = new Map(network.lines.map((l, i) => [l.id, i]))
  return [...byLine]
    .sort(([a], [b]) => (order.get(a) ?? 99) - (order.get(b) ?? 99))
    .map(([line, dirs]) => {
      const directions = [...dirs.values()]
        .map((dests) => {
          const destinations = [...dests]
            .map(([station, trips]) => ({ station, trips }))
            .sort((a, b) => b.trips - a.trips)
          return { destinations, trips: destinations.reduce((s, d) => s + d.trips, 0) }
        })
        .sort((a, b) => b.trips - a.trips)
      const trips = directions.reduce((s, d) => s + d.trips, 0)
      return { line, occasional: isOccasional(trips, line, index), directions }
    })
}

/** Lines whose trains call at a station (own and occasional), in network order. */
export function linesAt(
  stationId: string,
  network: Pick<NetworkData, 'variants' | 'lines'>,
): string[] {
  const index = serviceIndex(network)
  const lines = new Set((index.calls.get(stationId) ?? []).map((c) => c.variant.line))
  return network.lines.map((l) => l.id).filter((id) => lines.has(id))
}

/** Every destination of a line (terminal stations of its variants), most trips first. */
export function lineDestinations(
  lineId: string,
  network: Pick<NetworkData, 'variants'>,
): { station: string; trips: number; occasional: boolean }[] {
  const index = serviceIndex(network)
  const trips = new Map<string, number>()
  for (const v of network.variants) {
    if (v.line === lineId) trips.set(v.destination, (trips.get(v.destination) ?? 0) + v.trips)
  }
  return [...trips]
    .map(([station, n]) => ({ station, trips: n, occasional: isOccasional(n, lineId, index) }))
    .sort((a, b) => b.trips - a.trips)
}

/**
 * Stations of a line in route order, for its diagram: the variant with most trips in direction 0
 * per branch. Returns the full variants (role `full`) of the line, busiest first.
 */
export function lineRoutes(
  lineId: string,
  network: Pick<NetworkData, 'variants'>,
): NetworkVariant[] {
  return network.variants
    .filter((v) => v.line === lineId && v.role === 'full')
    .sort((a, b) => b.trips - a.trips)
}
