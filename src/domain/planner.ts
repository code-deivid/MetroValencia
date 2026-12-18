import type { NetworkData, WalkTransfer } from '@/data/network'
import { isOccasional, serviceIndex, type ServiceIndex } from './service'
import { item, must } from './assert'
import { walksFrom } from './walks'

/**
 * Journey planner, first version (Phase 3.5 brought forward, delivery B).
 *
 * It searches the SERVICE graph, never the track: a ride is possible from station A to station B on
 * line L only if some GTFS variant of L calls at A and later at B. Transfers happen at stations where
 * several lines call (same GTFS station), or on foot between two stations joined by an official
 * walking connection (data/manual/transfers.json). Never by mere proximity.
 *
 * It does not check timetables: the result is a theoretical itinerary ("these trains exist and go
 * there"), not a departure. Times are the median scheduled run times between stops from the GTFS
 * (stop_times), summed over the ride: time on board only, without waits. Walking time is kept apart.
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

/** A ride on one train. */
export interface RideLeg {
  kind: 'ride'
  from: string
  to: string
  /** Lines that make this ride without changing, best first. */
  options: RideOption[]
}

/** A walk between two stations joined by an official connection. */
export interface WalkLeg {
  kind: 'walk'
  from: string
  to: string
  transfer: WalkTransfer
}

export type JourneyLeg = RideLeg | WalkLeg

export interface Journey {
  legs: JourneyLeg[]
  /** Trains taken after the first one, whether the change is made on foot or within a station. */
  transfers: number
  /** Time on board with the best option of each leg (s). */
  seconds: number
  /** Time walking between stations (s). */
  walkSeconds: number
  /** Stations passed through on board, the boarding one excluded. */
  stops: number
  /** Some leg is only possible with occasional services. */
  occasional: boolean
  /**
   * Scheduled times of the itinerary (planner with timetables, domain/schedulePlanner.ts): the
   * departures of real trips of the GTFS, never live. Absent in a theoretical itinerary.
   */
  schedule?: JourneySchedule
}

export type JourneyTag = 'recommended' | 'fastest' | 'fewest'

/** Scheduled time of one leg, as instants (epoch ms). A walk starts when the train is left. */
export interface LegSchedule {
  depart: number
  arrive: number
  /** Minutes waiting before this leg: at the origin for the first train, on the platform later. */
  wait: number
  /** A ride: the scheduled time of the train at each of its stops, boarding to alighting. */
  stops?: number[]
}

export interface JourneySchedule {
  /** When the user asked to leave. */
  requested: number
  /** First train (or walk) and arrival at the destination. */
  depart: number
  arrive: number
  legs: LegSchedule[]
  /** Service day (YYYYMMDD) of the first train, or of the request for a walk only. */
  serviceDate: string
  /** The first train belongs to a later service day than the one requested: none ran tonight. */
  nextDay: boolean
  /** No later departure on the same service day reaches the destination. */
  last: boolean
  /**
   * What sets this option apart from the others in the list: the recommended one, the shortest
   * scheduled trip, the fewest trains. Only said when it is really different (see `tagOptions`).
   */
  tags: JourneyTag[]
  /** Incidents (ids) in force where and when the itinerary passes: see domain/incidents.ts. */
  notices: string[]
  /** Walking connections used on a day when the operator may close them without notice yet. */
  unconfirmed: string[]
}

export type PlanResult =
  | { status: 'same' }
  | { status: 'unknown' }
  /**
   * No itinerary. `disconnected`: no chain of trains, same-station changes and official walking
   * connections joins the two stations.
   */
  | {
      status: 'none'
      /**
       * `no-service`: no train runs in the hours searched (the night, or a day without service).
       * `out-of-range`: the date is outside the published timetable.
       */
      reason: 'disconnected' | 'no-route' | 'no-service' | 'out-of-range'
    }
  | { status: 'ok'; journeys: Journey[] }

/** What the planner needs: the services and, if any, the walking connections. */
export type PlannerNetwork = Pick<NetworkData, 'variants'> & Partial<Pick<NetworkData, 'transfers'>>

/** Groups of stations joined by trains, same-station transfers and walking connections. */
export function serviceComponents(network: PlannerNetwork): Map<string, number> {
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
  for (const t of network.transfers ?? [])
    if (parent.has(t.from) && parent.has(t.to)) parent.set(find(t.from), find(t.to))
  const ids = new Map<string, number>()
  const out = new Map<string, number>()
  for (const stop of parent.keys()) {
    const root = find(stop)
    if (!ids.has(root)) ids.set(root, ids.size)
    out.set(stop, must(ids.get(root)))
  }
  return out
}

/**
 * Fewest trains still needed from each station to `to`, whatever the direction of the services: a
 * lower bound, so cutting the search with it never loses an itinerary.
 */
function trainsNeeded(to: string, index: ServiceIndex, network: PlannerNetwork) {
  const stationsOf = new Map<string, Set<string>>()
  for (const [stop, calls] of index.calls)
    for (const { variant } of calls) {
      const set = stationsOf.get(variant.line)
      if (set) set.add(stop)
      else stationsOf.set(variant.line, new Set([stop]))
    }
  const needed = new Map<string, number>()
  let frontier = [to]
  for (let trains = 0; frontier.length; trains++) {
    const reached: string[] = []
    const reach = (stop: string) => {
      if (needed.has(stop)) return
      needed.set(stop, trains)
      reached.push(stop)
    }
    frontier.forEach(reach)
    for (const stop of [...reached]) for (const w of walksFrom(stop, network.transfers)) reach(w.to)
    const next = new Set<string>()
    for (const [line, stops] of stationsOf) {
      if (!reached.some((stop) => stops.has(stop))) continue
      for (const stop of stops) if (!needed.has(stop)) next.add(stop)
      stationsOf.delete(line)
    }
    frontier = [...next]
  }
  return (stop: string) => needed.get(stop) ?? Infinity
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

export function rideLegs(journey: Pick<Journey, 'legs'>): RideLeg[] {
  return journey.legs.filter((l) => l.kind === 'ride')
}

export function walkLegs(journey: Pick<Journey, 'legs'>): WalkLeg[] {
  return journey.legs.filter((l) => l.kind === 'walk')
}

/**
 * What an itinerary takes when comparing it with others: time on board plus the minimum transfer
 * time of its walks (walking and a margin), so a walk never looks better than it is.
 */
export function journeyCost(j: Journey): number {
  return j.seconds + walkLegs(j).reduce((s, l) => s + l.transfer.minTransferSeconds, 0)
}

/** One step of a raw itinerary, before grouping the lines that make the same rides. */
type Step =
  | { kind: 'ride'; from: string; to: string; option: RideOption }
  | { kind: 'walk'; from: string; to: string; transfer: WalkTransfer }

export function planJourneys(from: string, to: string, network: PlannerNetwork): PlanResult {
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
  const walks = (stop: string) => walksFrom(stop, network.transfers)
  const changesHere = (stop: string) => linesAt(stop).length > 1
  const trainsFrom = trainsNeeded(to, index, network)

  // Raw journeys: one line per ride. Grouped below by their transfer stations.
  const raw = new Map<string, Step[][]>()
  let bestSeconds = Infinity

  function record(steps: Step[], seconds: number) {
    const key = steps.map((s) => `${s.kind}:${s.from}>${s.to}`).join('|')
    raw.set(key, [...(raw.get(key) ?? []), steps])
    bestSeconds = Math.min(bestSeconds, seconds)
  }

  function search(
    stop: string,
    steps: Step[],
    visited: Set<string>,
    seconds: number,
    ridesLeft: number,
  ) {
    if (seconds > bestSeconds * 2 + 1200) return
    const last = steps.at(-1)

    // On foot: never two walks in a row, which no source describes as a transfer.
    if (last?.kind !== 'walk')
      for (const { transfer, to: next } of walks(stop)) {
        if (visited.has(next)) continue
        const walked: Step[] = [...steps, { kind: 'walk', from: stop, to: next, transfer }]
        const total = seconds + transfer.minTransferSeconds
        if (next === to) record(walked, total)
        else if (trainsFrom(next) <= ridesLeft) {
          visited.add(next)
          search(next, walked, visited, total, ridesLeft)
          visited.delete(next)
        }
      }

    if (!ridesLeft) return
    const lastLine = steps.flatMap((s) => (s.kind === 'ride' ? [s.option.line] : [])).at(-1)
    for (const line of linesAt(stop)) {
      if (lastLine === line) continue
      for (const [next, option] of rides(stop, line)) {
        if (visited.has(next)) continue
        // Riding through the destination to change back later is never a sensible itinerary.
        if (next !== to && option.stops.includes(to)) continue
        const ridden: Step[] = [...steps, { kind: 'ride', from: stop, to: next, option }]
        const total = seconds + option.seconds
        if (next === to) record(ridden, total)
        else if (trainsFrom(next) < ridesLeft && (changesHere(next) || walks(next).length)) {
          visited.add(next)
          search(next, ridden, visited, total, ridesLeft - 1)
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
    const legs = item(combos, 0).map((first, i): JourneyLeg => {
      const { from, to } = first
      if (first.kind === 'walk') return { kind: 'walk', from, to, transfer: first.transfer }
      const options = new Map<string, RideOption>()
      for (const combo of combos) {
        const step = item(combo, i)
        if (step.kind === 'ride') options.set(step.option.line, step.option)
      }
      return { kind: 'ride', from, to, options: [...options.values()].sort(byQuality) }
    })
    const trains = rideLegs({ legs })
    // A change between two lines where one of them goes straight through is not a real transfer.
    const pointless = trains.some((leg, i) => {
      const next = trains[i + 1]
      if (!next) return false
      return [...leg.options, ...next.options].some((o) => {
        const through = rides(leg.from, o.line).get(next.to)
        return through !== undefined && !through.occasional
      })
    })
    if (pointless) continue
    journeys.push({
      legs,
      transfers: Math.max(0, trains.length - 1),
      seconds: trains.reduce((s, l) => s + mainRide(l).seconds, 0),
      walkSeconds: walkLegs({ legs }).reduce((s, l) => s + l.transfer.walkSeconds, 0),
      stops: trains.reduce((s, l) => s + mainRide(l).stops.length - 1, 0),
      occasional: trains.some((l) => mainRide(l).occasional),
    })
  }
  if (!journeys.length) return { status: 'none', reason: 'no-route' }
  return { status: 'ok', journeys: selectJourneys(journeys) }
}

/** The ride a leg is described by: its first (most frequent) option. */
export function mainRide(leg: RideLeg): RideOption {
  return item(leg.options, 0)
}

/** The lines and walks of each leg: two itineraries alike in this differ only in where to change. */
export function lineSignature(j: Journey): string {
  return j.legs
    .map((l) =>
      l.kind === 'walk'
        ? `~${l.transfer.id}`
        : l.options
            .map((o) => o.line)
            .sort()
            .join('/'),
    )
    .join('>')
}

const usesStreet = (j: Journey) => walkLegs(j).some((l) => l.transfer.setting === 'street')
const firstStops = (j: Journey) => {
  const first = rideLegs(j)[0]
  return first ? mainRide(first).stops.length : 0
}

/**
 * The best regular itinerary (fewest transfers, then least time), plus alternatives that are worth
 * showing: as many transfers and at most 30 % longer, one transfer more but faster by at least two
 * minutes, or fewer transfers with occasional services. At most four, and one per sequence of
 * lines: where two lines share a trunk, the change is offered at the first shared station (more
 * trains to choose from), not once per station of the trunk.
 *
 * If the best one means leaving the network and walking in the street, the best way to avoid it is
 * always offered too, as long as it takes only one transfer more.
 */
export function selectJourneys(all: Journey[]): Journey[] {
  const sorted = [...all].sort(
    (a, b) =>
      Number(a.occasional) - Number(b.occasional) ||
      a.transfers - b.transfers ||
      journeyCost(a) - journeyCost(b) ||
      firstStops(a) - firstStops(b),
  )
  const best = item(sorted, 0)
  const cost = journeyCost(best)
  const indoors = usesStreet(best)
    ? sorted.find((j) => !usesStreet(j) && !j.occasional && j.transfers <= best.transfers + 1)
    : undefined
  const keep = [best]
  const seen = new Set([lineSignature(best)])
  for (const j of sorted.slice(1)) {
    if (keep.length >= 4) break
    const signature = lineSignature(j)
    if (seen.has(signature)) continue
    seen.add(signature)
    const worth = j.occasional
      ? j.transfers < best.transfers
      : (j.transfers === best.transfers && journeyCost(j) <= cost * 1.3) ||
        (j.transfers === best.transfers + 1 && journeyCost(j) <= cost - 120)
    if (worth || j === indoors) keep.push(j)
  }
  return keep
}
