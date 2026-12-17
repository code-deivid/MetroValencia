import type { NetworkData } from '@/data/network'
import { isOccasional, serviceIndex, type ServiceIndex } from './service'
import { item, must } from './assert'

/**
 * Journey planner, first version (Phase 3.5 brought forward, delivery B).
 *
 * It searches the SERVICE graph, never the track: a ride is possible from station A to station B on
 * line L only if some GTFS variant of L calls at A and later at B. Transfers happen only at stations
 * where several lines call (same GTFS station). No walking between different stations.
 *
 * It does not check timetables: the result is a theoretical itinerary ("these trains exist and go
 * there"), not a departure. Times are the median scheduled run times between stops from the GTFS
 * (stop_times), summed over the ride: time on board only, without waits or transfer times.
 * Timetables, calendars and RAPTOR proper come later (docs/ARCHITECTURE.md §8 bis).
 */

export const MAX_RIDES = 4

export interface RideOption {
  line: string
  /** Representative variant (most trips covering the ride): its stops, time and track. */
  variant: string
  /** Stations from boarding to alighting, inclusive, along the representative variant. */
  stops: string[]
  /** Median scheduled time on board (s). */
  seconds: number
  /** Scheduled trips covering the ride over the validity period, all variants together. */
  trips: number
  /** Destinations of the trains that make the ride, most trips first. */
  destinations: { station: string; trips: number }[]
  occasional: boolean
}

export interface JourneyLeg {
  from: string
  to: string
  /** Lines that make this ride without changing, best first. */
  options: RideOption[]
}

export interface Journey {
  legs: JourneyLeg[]
  transfers: number
  /** Time on board with the best option of each leg (s). */
  seconds: number
  /** Stations passed through, origin excluded. */
  stops: number
  /** Some leg is only possible with occasional services. */
  occasional: boolean
}

export type PlanResult =
  | { status: 'same' }
  | { status: 'unknown' }
  /**
   * No itinerary. `disconnected`: no chain of same-station transfers joins the two stations (L10
   * shares no station with any other line, and the GTFS declares no walking transfers).
   */
  | { status: 'none'; reason: 'disconnected' | 'no-route' }
  | { status: 'ok'; journeys: Journey[] }

/** Groups of stations joined by trains and same-station transfers. */
export function serviceComponents(network: Pick<NetworkData, 'variants'>): Map<string, number> {
  const parent = new Map<string, string>()
  const find = (x: string): string => {
    let root = x
    while (parent.get(root) !== root) root = must(parent.get(root))
    parent.set(x, root)
    return root
  }
  for (const v of network.variants) {
    for (const stop of v.stops) if (!parent.has(stop)) parent.set(stop, stop)
    for (const stop of v.stops.slice(1)) parent.set(find(stop), find(item(v.stops, 0)))
  }
  const ids = new Map<string, number>()
  const out = new Map<string, number>()
  for (const stop of parent.keys()) {
    const root = find(stop)
    if (!ids.has(root)) ids.set(root, ids.size)
    out.set(stop, must(ids.get(root)))
  }
  return out
}

type Rides = Map<string, RideOption>

function ridesFrom(stop: string, line: string, index: ServiceIndex): Rides {
  const acc = new Map<
    string,
    { best: RideOption; bestTrips: number; trips: number; dests: Map<string, number> }
  >()
  for (const { variant, index: i } of index.calls.get(stop) ?? []) {
    if (variant.line !== line) continue
    let seconds = 0
    for (let j = i + 1; j < variant.stops.length; j++) {
      seconds += variant.legSeconds[j - 1] ?? 0
      const to = item(variant.stops, j)
      if (to === stop) break
      const option: RideOption = {
        line,
        variant: variant.id,
        stops: variant.stops.slice(i, j + 1),
        seconds,
        trips: 0,
        destinations: [],
        occasional: false,
      }
      const entry = acc.get(to)
      if (!entry) {
        acc.set(to, {
          best: option,
          bestTrips: variant.trips,
          trips: variant.trips,
          dests: new Map([[variant.destination, variant.trips]]),
        })
      } else {
        entry.trips += variant.trips
        entry.dests.set(
          variant.destination,
          (entry.dests.get(variant.destination) ?? 0) + variant.trips,
        )
        if (variant.trips > entry.bestTrips) {
          entry.best = option
          entry.bestTrips = variant.trips
        }
      }
    }
  }
  const rides: Rides = new Map()
  for (const [to, { best, trips, dests }] of acc) {
    rides.set(to, {
      ...best,
      trips,
      destinations: [...dests]
        .sort((a, b) => b[1] - a[1])
        .map(([station, n]) => ({ station, trips: n })),
      occasional: isOccasional(trips, line, index),
    })
  }
  return rides
}

const byQuality = (a: RideOption, b: RideOption) =>
  Number(a.occasional) - Number(b.occasional) || a.seconds - b.seconds || b.trips - a.trips

function legSeconds(leg: JourneyLeg): number {
  return mainRide(leg).seconds
}

export function planJourneys(
  from: string,
  to: string,
  network: Pick<NetworkData, 'variants'>,
): PlanResult {
  if (from === to) return { status: 'same' }
  const index = serviceIndex(network)
  if (!index.calls.has(from) || !index.calls.has(to)) return { status: 'unknown' }
  const components = serviceComponents(network)
  if (components.get(from) !== components.get(to)) return { status: 'none', reason: 'disconnected' }

  const linesAt = (stop: string) => [
    ...new Set((index.calls.get(stop) ?? []).map((c) => c.variant.line)),
  ]
  const memo = new Map<string, Rides>()
  const rides = (stop: string, line: string) => {
    const key = `${line}|${stop}`
    let r = memo.get(key)
    if (!r) memo.set(key, (r = ridesFrom(stop, line, index)))
    return r
  }
  const isTransfer = (stop: string) => linesAt(stop).length > 1

  // Raw journeys: one line per leg. Grouped below by their transfer stations.
  const raw = new Map<string, RideOption[][]>()
  let bestSeconds = Infinity

  function search(
    stop: string,
    legs: RideOption[],
    visited: Set<string>,
    seconds: number,
    maxRides: number,
  ) {
    if (seconds > bestSeconds * 2 + 1200) return
    for (const line of linesAt(stop)) {
      if (legs.at(-1)?.line === line) continue
      for (const [next, option] of rides(stop, line)) {
        if (visited.has(next)) continue
        // Riding through the destination to change back later is never a sensible itinerary.
        if (next !== to && option.stops.includes(to)) continue
        const total = seconds + option.seconds
        if (next === to) {
          const key = [...legs, option].map((l) => `${l.stops[0]}>${l.stops.at(-1)}`).join('|')
          raw.set(key, [...(raw.get(key) ?? []), [...legs, option]])
          bestSeconds = Math.min(bestSeconds, total)
        } else if (legs.length + 2 <= maxRides && isTransfer(next)) {
          visited.add(next)
          search(next, [...legs, option], visited, total, maxRides)
          visited.delete(next)
        }
      }
    }
  }

  // Fewest rides first, then one more ride for alternatives.
  let found = 0
  for (let maxRides = 1; maxRides <= MAX_RIDES; maxRides++) {
    search(from, [], new Set([from]), 0, maxRides)
    if (raw.size && !found) found = maxRides
    if (found && maxRides >= found + 1) break
  }
  if (!raw.size) return { status: 'none', reason: 'no-route' }

  const journeys: Journey[] = []
  for (const combos of raw.values()) {
    const legs: JourneyLeg[] = item(combos, 0).map((first, i) => {
      const options = new Map<string, RideOption>()
      for (const combo of combos) options.set(item(combo, i).line, item(combo, i))
      return {
        from: item(first.stops, 0),
        to: item(first.stops, -1),
        options: [...options.values()].sort(byQuality),
      }
    })
    // A change between two lines where one of them goes straight through is not a real transfer.
    const pointless = legs.some((leg, i) => {
      const next = legs[i + 1]
      if (!next) return false
      return [...leg.options, ...next.options].some((o) => {
        const through = rides(leg.from, o.line).get(next.to)
        return through !== undefined && !through.occasional
      })
    })
    if (pointless) continue
    journeys.push({
      legs,
      transfers: legs.length - 1,
      seconds: legs.reduce((s, l) => s + legSeconds(l), 0),
      stops: legs.reduce((s, l) => s + mainRide(l).stops.length - 1, 0),
      occasional: legs.some((l) => mainRide(l).occasional),
    })
  }
  if (!journeys.length) return { status: 'none', reason: 'no-route' }
  return { status: 'ok', journeys: selectJourneys(journeys) }
}

/** The ride a leg is described by: its first (most frequent) option. */
export function mainRide(leg: JourneyLeg): RideOption {
  return item(leg.options, 0)
}

/** The lines of each leg: two itineraries with the same lines differ only in where to change. */
export function lineSignature(j: Journey): string {
  return j.legs
    .map((l) =>
      l.options
        .map((o) => o.line)
        .sort()
        .join('/'),
    )
    .join('>')
}

/**
 * The best regular itinerary (fewest transfers, then least time on board), plus alternatives that
 * are worth showing: as many transfers and at most 30 % longer, one transfer more but faster by at
 * least two minutes, or fewer transfers with occasional services. At most four, and one per
 * sequence of lines: where two lines share a trunk, the change is offered at the first shared
 * station (more trains to choose from), not once per station of the trunk.
 */
export function selectJourneys(all: Journey[]): Journey[] {
  const sorted = [...all].sort(
    (a, b) =>
      Number(a.occasional) - Number(b.occasional) ||
      a.transfers - b.transfers ||
      a.seconds - b.seconds ||
      mainRide(item(a.legs, 0)).stops.length - mainRide(item(b.legs, 0)).stops.length,
  )
  const best = item(sorted, 0)
  const keep = [best]
  const seen = new Set([lineSignature(best)])
  for (const j of sorted.slice(1)) {
    if (keep.length >= 4) break
    const signature = lineSignature(j)
    if (seen.has(signature)) continue
    seen.add(signature)
    const worth = j.occasional
      ? j.transfers < best.transfers
      : (j.transfers === best.transfers && j.seconds <= best.seconds * 1.3) ||
        (j.transfers === best.transfers + 1 && j.seconds <= best.seconds - 120)
    if (worth) keep.push(j)
  }
  return keep
}
