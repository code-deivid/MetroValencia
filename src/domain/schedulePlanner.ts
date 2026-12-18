import type { NetworkData, NetworkVariant, WalkTransfer } from '@/data/network'
import type { ServiceCalendar, TripsData } from '@/data/timetable'
import { item } from './assert'
import {
  MAX_RIDES,
  lineSignature,
  serviceComponents,
  type Journey,
  type JourneyLeg,
  type LegSchedule,
  type PlanResult,
  type RideOption,
} from './planner'
import { addDays, dateAt, MINUTE, serviceDayStart } from './serviceTime'
import { walksFrom, walkStatus } from './walks'
import {
  hopSuspended,
  incidentActive,
  stationClosed,
  stopBlocked,
  type Incident,
} from './incidents'

/**
 * Journey planner with timetables (delivery F): RAPTOR (Delling, Pajor, Werneck, 2012) over the
 * scheduled trips of the GTFS.
 *
 * - **Only scheduled times.** Every ride is a real trip of service/trips.json, boarded at its time
 *   at that stop and left at its time at the other. Nothing is live: no delays, no cancellations.
 * - **Service days.** The trains of the day before that run after midnight, the day itself and the
 *   next one (for the first train after the night), each with the one service the calendar gives
 *   that date. Times are minutes from the start of the requested service day; a day boundary keeps
 *   the real instant even when the clocks change (serviceTime.ts).
 * - **Transfers.** In the same station, at least CHANGE_MINUTES between arriving and leaving: our
 *   own planning margin, as the GTFS declares none (no transfers.txt). On foot, only the official
 *   connections, with their `minTransferSeconds` (walk and margin) and never while closed
 *   (`walkStatus`); a walk on a day when closures are likely but not announced is flagged.
 * - **Alternatives.** The Pareto set of arrival and number of trains at the requested time, then
 *   the next departures. Each itinerary leaves as late as it can for the same arrival.
 */

/** Our own margin to change trains within a station, in minutes. Not an official figure. */
export const CHANGE_MINUTES = 2
/**
 * Longest wait offered between two trains, in minutes. Longer ones mean spending the night in a
 * station (closed or not): the itinerary then starts later instead. At the origin there is no
 * limit, the user simply sets off later.
 */
export const MAX_TRANSFER_WAIT = 60
/** Next departures offered after the first one. */
const LATER = 2
/** At most this many options in the list. */
const MAX_OPTIONS = 5
/**
 * Minutes a change of train is worth when recommending one itinerary: arriving 3 minutes earlier
 * is not worth one more transfer. Only orders the list; every option stays.
 */
const TRANSFER_PENALTY = 5

export type SchedulePlannerNetwork = Pick<NetworkData, 'variants'> &
  Partial<Pick<NetworkData, 'transfers'>>

export interface ScheduleData {
  calendar: ServiceCalendar
  trips: TripsData
  /** Service incidents (data/manual/incidents.json): confirmed ones are applied. */
  incidents?: readonly Incident[]
}

/** The trips of one variant that share their times between stops, on the days searched. */
interface Route {
  variant: NetworkVariant
  pattern: number[]
  /** First departures, sorted, in minutes of the requested service day. */
  starts: number[]
  /** Service date of each trip. */
  dates: string[]
}

type Prev =
  | { kind: 'origin' }
  | { kind: 'ride'; route: Route; trip: number; board: number; alight: number; before: Label }
  | { kind: 'walk'; transfer: WalkTransfer; before: Label }

interface Label {
  station: string
  /** Minute of arrival. */
  arrive: number
  /** Earliest minute a train can be boarded here. */
  ready: number
  rides: number
  prev: Prev
}

interface Day {
  date: string
  /** Minutes from the requested service day to the start of this one (−1440, 0, 1440 or so). */
  offset: number
}

function serviceOn(calendar: ServiceCalendar): (date: string) => string | null {
  const byDate = new Map<string, string>()
  for (const s of calendar.services) for (const d of s.dates) byDate.set(d, s.id)
  return (date) => byDate.get(date) ?? null
}

function buildRoutes(network: SchedulePlannerNetwork, data: ScheduleData, days: Day[]): Route[] {
  const service = serviceOn(data.calendar)
  const routes: Route[] = []
  for (const variant of network.variants) {
    const trips = data.trips.get(variant.id)
    if (!trips) continue
    const runs = trips.patterns.map(() => [] as [number, string][])
    for (const { date, offset } of days) {
      const id = service(date)
      for (const { pattern, start } of (id && trips.services.get(id)) || [])
        runs[pattern]?.push([start + offset, date])
    }
    trips.patterns.forEach((pattern, p) => {
      const run = (runs[p] ?? []).sort((a, b) => a[0] - b[0])
      if (run.length)
        routes.push({
          variant,
          pattern,
          starts: run.map((r) => r[0]),
          dates: run.map((r) => r[1]),
        })
    })
  }
  return routes
}

/** First index with `values[i] >= target`. */
function lowerBound(values: number[], target: number): number {
  let [lo, hi] = [0, values.length]
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (item(values, mid) < target) lo = mid + 1
    else hi = mid
  }
  return lo
}

interface Context {
  /** Service day requested. */
  day: string
  routes: Route[]
  routesAt: Map<string, { route: Route; index: number }[]>
  transfers: WalkTransfer[]
  incidents: readonly Incident[]
  /** Instant of a minute of the requested service day. */
  epoch: (minute: number) => number
}

/** Best arrival at `to` with 1, 2… MAX_RIDES trains, leaving `from` at `t0` (minutes). */
function raptor(from: string, to: string, t0: number, ctx: Context): Label[] {
  const best = new Map<string, Label>()
  const origin: Label = { station: from, arrive: t0, ready: t0, rides: 0, prev: { kind: 'origin' } }
  best.set(from, origin)
  let marked = new Set([from])
  const bound = () => best.get(to)?.arrive ?? Infinity

  /** Walks out of a station just reached by train, or from the origin. */
  function walkFrom(label: Label, into: Set<string>) {
    for (const { transfer, to: next } of walksFrom(label.station, ctx.transfers)) {
      const leaving = ctx.epoch(label.arrive)
      if (walkStatus(transfer, leaving) === 'closed') continue
      if (
        ctx.incidents.length &&
        (stationClosed(ctx.incidents, label.station, leaving) ||
          stationClosed(ctx.incidents, next, leaving))
      )
        continue
      const arrive = label.arrive + Math.ceil(transfer.minTransferSeconds / 60)
      if (arrive >= (best.get(next)?.arrive ?? Infinity) || arrive >= bound()) continue
      best.set(next, {
        station: next,
        arrive,
        ready: arrive,
        rides: label.rides,
        prev: { kind: 'walk', transfer, before: label },
      })
      into.add(next)
    }
  }
  walkFrom(origin, marked)

  // On foot all the way (Xàtiva → Alacant): an itinerary of its own, with no train.
  const found: Label[] = []
  const walked = best.get(to)
  if (walked) found.push(walked)
  for (let k = 1; k <= MAX_RIDES && marked.size; k++) {
    // Boarding uses what was known before this round; a stop reached now waits for the next one.
    const before = new Map(best)
    const queue = new Map<Route, number>()
    for (const station of marked)
      for (const { route, index } of ctx.routesAt.get(station) ?? [])
        if (index < route.pattern.length - 1 && index < (queue.get(route) ?? Infinity))
          queue.set(route, index)

    const reached = new Set<string>()
    for (const [route, first] of queue) {
      const stops = route.variant.stops
      let trip = -1
      let board = -1
      let boardLabel: Label | null = null
      const line = route.variant.line
      const incidents = ctx.incidents
      /** The train cannot be boarded or left at stop `i` (closed station, no stop there). */
      const blocked = (t: number, i: number) =>
        incidents.length > 0 &&
        stopBlocked(
          incidents,
          item(stops, i),
          line,
          ctx.epoch(item(route.starts, t) + item(route.pattern, i)),
        )
      for (let i = first; i < stops.length; i++) {
        const station = item(stops, i)
        // A suspended section ends the ride: the train does not get past it.
        if (
          trip >= 0 &&
          incidents.length &&
          hopSuspended(
            incidents,
            line,
            item(stops, i - 1),
            station,
            ctx.epoch(item(route.starts, trip) + item(route.pattern, i - 1)),
          )
        ) {
          trip = -1
          boardLabel = null
        }
        if (trip >= 0 && boardLabel && !blocked(trip, i)) {
          const arrive = item(route.starts, trip) + item(route.pattern, i)
          if (arrive < (best.get(station)?.arrive ?? Infinity) && arrive < bound()) {
            best.set(station, {
              station,
              arrive,
              ready: arrive + CHANGE_MINUTES,
              rides: k,
              prev: { kind: 'ride', route, trip, board, alight: i, before: boardLabel },
            })
            reached.add(station)
          }
        }
        const here = before.get(station)
        if (!here || i === stops.length - 1 || here.rides >= k) continue
        // An earlier trip can be caught here: board it.
        let t = lowerBound(route.starts, here.ready - item(route.pattern, i))
        while (t < route.starts.length && blocked(t, i)) t++
        if (t < route.starts.length && (trip < 0 || t < trip)) {
          trip = t
          board = i
          boardLabel = here
        }
      }
    }
    marked = new Set(reached)
    for (const station of reached) {
      const label = best.get(station)
      if (label?.prev.kind === 'ride') walkFrom(label, marked)
    }
    const arrival = best.get(to)
    if (arrival && arrival.rides === k && !found.includes(arrival)) found.push(arrival)
  }
  return found
}

interface Built {
  journey: Journey
  rides: number
  /** Service date of the first train. */
  date: string
}

function toJourney(label: Label, requested: number, ctx: Context): Built {
  const chain: Label[] = []
  for (let l: Label | null = label; l; l = l.prev.kind === 'origin' ? null : l.prev.before)
    chain.unshift(l)
  const legs: JourneyLeg[] = []
  const times: Omit<LegSchedule, 'wait'>[] = []
  let date = ''
  for (const l of chain.slice(1)) {
    const prev = l.prev
    if (prev.kind === 'walk') {
      const depart = ctx.epoch(prev.before.arrive)
      legs.push({ kind: 'walk', from: prev.before.station, to: l.station, transfer: prev.transfer })
      times.push({ depart, arrive: depart + prev.transfer.walkSeconds * 1000 })
    } else if (prev.kind === 'ride') {
      const { route, trip, board, alight } = prev
      const v = route.variant
      const start = item(route.starts, trip)
      const option: RideOption = {
        line: v.line,
        variant: v.id,
        stops: v.stops.slice(board, alight + 1),
        seconds: (item(route.pattern, alight) - item(route.pattern, board)) * 60,
        trips: v.trips,
        destinations: [{ station: v.destination, trips: v.trips }],
        occasional: false,
      }
      date ||= item(route.dates, trip)
      legs.push({ kind: 'ride', from: prev.before.station, to: l.station, options: [option] })
      times.push({
        depart: ctx.epoch(start + item(route.pattern, board)),
        arrive: ctx.epoch(start + item(route.pattern, alight)),
        stops: route.pattern.slice(board, alight + 1).map((m) => ctx.epoch(start + m)),
      })
    }
  }
  const schedule: LegSchedule[] = times.map((t, i) => {
    const before = i ? item(times, i - 1).arrive : requested
    const wait =
      legs[i]?.kind === 'ride' ? Math.max(0, Math.round((t.depart - before) / MINUTE)) : 0
    return { ...t, wait }
  })
  const rides = legs.filter((l) => l.kind === 'ride')
  const walks = legs.filter((l) => l.kind === 'walk')
  const unconfirmed = walks
    .filter((w) => {
      const at = schedule[legs.indexOf(w)]?.depart ?? requested
      return walkStatus(w.transfer, at) === 'unconfirmed'
    })
    .map((w) => w.transfer.id)
  const journey: Journey = {
    legs,
    transfers: Math.max(0, rides.length - 1),
    seconds: rides.reduce((s, r) => s + item(r.options, 0).seconds, 0),
    walkSeconds: walks.reduce((s, w) => s + w.transfer.walkSeconds, 0),
    stops: rides.reduce((s, r) => s + item(r.options, 0).stops.length - 1, 0),
    occasional: false,
    schedule: {
      requested,
      depart: item(schedule, 0).depart,
      arrive: item(schedule, -1).arrive,
      legs: schedule,
      serviceDate: date || ctx.day,
      nextDay: (date || ctx.day) > ctx.day,
      last: false,
      tags: [],
      notices: journeyNotices(legs, schedule, ctx.incidents),
      unconfirmed,
    },
  }
  return { journey, rides: rides.length, date }
}

/** The minute, in the requested service day, of the first leg. */
const firstMinute = (b: Built, ctx: Context) =>
  Math.round((item(b.journey.schedule?.legs ?? [], 0).depart - ctx.epoch(0)) / MINUTE)

const arrivalOf = (b: Built) => b.journey.schedule?.arrive ?? Infinity

/**
 * The same arrival with as many trains or fewer, leaving as late as possible: no one should wait
 * at the origin for a connection that a later train also makes.
 */
function tighten(b: Built, from: string, to: string, requested: number, ctx: Context): Built {
  let current = b
  for (let guard = 0; guard < 30; guard++) {
    const t = firstMinute(current, ctx) + 1
    const later = raptor(from, to, t, ctx)
      .map((l) => toJourney(l, requested, ctx))
      .filter((x) => x.rides <= current.rides && arrivalOf(x) <= arrivalOf(current))
      .sort((a, z) => arrivalOf(a) - arrivalOf(z))[0]
    if (!later) break
    current = later
  }
  return current
}

/** Every itinerary of one search, from the fewest trains to the fastest. */
/** A wait between two trains longer than MAX_TRANSFER_WAIT (the first train is not counted). */
const waitsTooLong = (b: Built) =>
  b.journey.legs.some(
    (leg, i) =>
      i > 0 && leg.kind === 'ride' && (b.journey.schedule?.legs[i]?.wait ?? 0) > MAX_TRANSFER_WAIT,
  )

/** Attempts before giving up on finding an itinerary without long waits: a whole night. */
const MAX_ATTEMPTS = 40

/**
 * Every acceptable itinerary of the first search from `t0` that has one. An itinerary that waits
 * too long between trains is not offered: the search moves on to a later departure (the first
 * trains of the morning), so the answer is never an night spent in a station.
 */
function searchAt(from: string, to: string, t0: number, requested: number, ctx: Context): Built[] {
  let t = t0
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const found = raptor(from, to, t, ctx).map((l) =>
      tighten(toJourney(l, requested, ctx), from, to, requested, ctx),
    )
    if (!found.length) return []
    const valid = found.filter((b) => !waitsTooLong(b))
    if (valid.length) return valid
    t = Math.min(...found.map((b) => firstMinute(b, ctx))) + 1
  }
  return []
}

/**
 * Itineraries from `from` to `to` leaving at `at` (epoch ms) or later, on the scheduled trips of
 * the GTFS. See the module comment for the rules.
 */
export function planScheduled(
  from: string,
  to: string,
  at: number,
  network: SchedulePlannerNetwork,
  data: ScheduleData,
): PlanResult {
  if (from === to) return { status: 'same' }
  const stops = new Set(network.variants.flatMap((v) => v.stops))
  if (!stops.has(from) || !stops.has(to)) return { status: 'unknown' }
  const components = serviceComponents(network)
  if (components.get(from) !== components.get(to)) return { status: 'none', reason: 'disconnected' }

  const date = dateAt(at)
  const { validFrom, validTo } = data.calendar
  if (date < addDays(validFrom, -1) || date > validTo)
    return { status: 'none', reason: 'out-of-range' }

  // The requested service day starts at the last «noon minus 12 h» before `at`.
  const day = serviceDayStart(date) <= at ? date : addDays(date, -1)
  const start = serviceDayStart(day)
  const days: Day[] = [-1, 0, 1].map((n) => {
    const d = addDays(day, n)
    return { date: d, offset: Math.round((serviceDayStart(d) - start) / MINUTE) }
  })
  const routes = buildRoutes(network, data, days)
  const routesAt = new Map<string, { route: Route; index: number }[]>()
  for (const route of routes)
    route.variant.stops.forEach((station, index) => {
      const list = routesAt.get(station) ?? []
      list.push({ route, index })
      routesAt.set(station, list)
    })
  const ctx: Context = {
    day,
    routes,
    routesAt,
    transfers: network.transfers ?? [],
    incidents: data.incidents ?? [],
    epoch: (minute) => start + minute * MINUTE,
  }
  const t0 = Math.floor((at - start) / MINUTE)

  const first = searchAt(from, to, t0, at, ctx)
  if (!first.length) return { status: 'none', reason: 'no-service' }
  // On foot all the way: it does not depend on any timetable, one answer is enough.
  const walk = first.find((b) => b.rides === 0)
  if (walk) return { status: 'ok', journeys: [walk.journey] }

  // Fewer trains are worth a later arrival up to a point; more trains must save two minutes.
  const fastest = [...first].sort((a, z) => arrivalOf(a) - arrivalOf(z) || a.rides - z.rides)[0]
  const kept = first.filter((b) => {
    if (!fastest || b === fastest) return true
    const extra = (arrivalOf(b) - arrivalOf(fastest)) / MINUTE
    const ride = (arrivalOf(fastest) - (fastest.journey.schedule?.depart ?? 0)) / MINUTE
    return b.rides < fastest.rides && extra <= Math.max(10, ride * 0.3)
  })

  // The next departures after the fastest one.
  const later: Built[] = []
  let cursor = fastest
  for (let n = 0; n < LATER && cursor; n++) {
    const next = searchAt(from, to, firstMinute(cursor, ctx) + 1, at, ctx).sort(
      (a, z) => arrivalOf(a) - arrivalOf(z) || a.rides - z.rides,
    )[0]
    if (!next) break
    later.push(next)
    cursor = next
  }

  const options = distinct([...kept, ...later])
    .sort(
      (a, z) =>
        (a.journey.schedule?.depart ?? 0) - (z.journey.schedule?.depart ?? 0) ||
        arrivalOf(a) - arrivalOf(z),
    )
    .slice(0, MAX_OPTIONS)

  // The last departure of its service day: nothing later on the same day gets there.
  for (const option of options) {
    const schedule = option.journey.schedule
    if (!schedule) continue
    const sameDayLater = options.some(
      (o) =>
        o !== option && o.date === option.date && firstMinute(o, ctx) > firstMinute(option, ctx),
    )
    if (sameDayLater) continue
    const after = searchAt(from, to, firstMinute(option, ctx) + 1, at, ctx)
    schedule.last = !after.some((b) => b.date === option.date)
  }

  // The recommended one first: the earliest arrival, a transfer counting TRANSFER_PENALTY minutes;
  // the rest by departure.
  const cost = (b: Built) => arrivalOf(b) / MINUTE + b.rides * TRANSFER_PENALTY
  const recommended = [...options].sort((a, z) => cost(a) - cost(z) || a.rides - z.rides)[0]
  const ordered = recommended ? [recommended, ...options.filter((o) => o !== recommended)] : []
  tagOptions(ordered)
  return { status: 'ok', journeys: ordered.map((b) => b.journey) }
}

/** Scheduled minutes from the first departure to the arrival: what the list shows. */
const durationOf = (b: Built) =>
  ((b.journey.schedule?.arrive ?? 0) - (b.journey.schedule?.depart ?? 0)) / MINUTE

/**
 * Options that are practically the same itinerary count once: the same trains (lines in the
 * same order) leaving and arriving within NEAR_MINUTES of each other, or the same departure and
 * arrival with the same number of trains by another way. The one kept arrives first, then has
 * fewer trains.
 */
const NEAR_MINUTES = 2
function distinct(list: Built[]): Built[] {
  const kept: Built[] = []
  const sorted = [...list].sort((a, z) => arrivalOf(a) - arrivalOf(z) || a.rides - z.rides)
  const near = (a: number, b: number) => Math.abs(a - b) <= NEAR_MINUTES * MINUTE
  for (const b of sorted) {
    const s = b.journey.schedule
    if (!s) continue
    const twin = kept.some((k) => {
      const o = k.journey.schedule
      if (!o) return false
      const sameTimes = near(o.depart, s.depart) && near(o.arrive, s.arrive)
      if (sameTimes && lineSignature(k.journey) === lineSignature(b.journey)) return true
      return o.depart === s.depart && o.arrive === s.arrive && k.rides === b.rides
    })
    if (!twin) kept.push(b)
  }
  return kept
}

/**
 * Labels for a list whose first option is the recommended one. «Más rápida» goes to the shortest
 * scheduled trip and «Menos transbordos» to the fewest trains, each only when another option is
 * really slower or has more trains; ties go to the earlier departure. The recommendation itself
 * weighs transfers (TRANSFER_PENALTY), but no shown duration includes that weight.
 */
function tagOptions(list: Built[]): void {
  if (list.length < 2) return
  const byDeparture = (a: Built, z: Built) => firstLeave(a) - firstLeave(z)
  const fastest = [...list].sort((a, z) => durationOf(a) - durationOf(z) || byDeparture(a, z))[0]
  const fewest = [...list].sort((a, z) => a.rides - z.rides || byDeparture(a, z))[0]
  item(list, 0).journey.schedule?.tags.push('recommended')
  if (fastest && list.some((b) => durationOf(b) > durationOf(fastest)))
    fastest.journey.schedule?.tags.push('fastest')
  if (fewest && list.some((b) => b.rides > fewest.rides))
    fewest.journey.schedule?.tags.push('fewest')
}

const firstLeave = (b: Built) => b.journey.schedule?.depart ?? 0

/**
 * Incidents in force where and when the itinerary passes: each station of a ride at the train's
 * time there, each end of a walk when it starts. Confirmed ones are already applied (a closed
 * station is passed without stopping); preventive ones are only warnings.
 */
function journeyNotices(
  legs: JourneyLeg[],
  schedule: LegSchedule[],
  incidents: readonly Incident[],
): string[] {
  if (!incidents.length) return []
  const found = new Set<string>()
  legs.forEach((leg, i) => {
    const times = schedule[i]
    if (!times) return
    const visits: [string, string | null, number][] =
      leg.kind === 'walk'
        ? [
            [leg.from, null, times.depart],
            [leg.to, null, times.arrive],
          ]
        : item(leg.options, 0).stops.map((s, k) => [
            s,
            item(leg.options, 0).line,
            times.stops?.[k] ?? times.depart,
          ])
    for (const [station, line, at] of visits)
      for (const incident of incidents)
        if (
          incident.stations.includes(station) &&
          (line === null || incident.lines === null || incident.lines.includes(line)) &&
          incidentActive(incident, at)
        )
          found.add(incident.id)
  })
  return [...found]
}
