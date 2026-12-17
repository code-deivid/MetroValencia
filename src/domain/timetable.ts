import type { NetworkData, NetworkVariant } from '@/data/network'
import type { ServiceCalendar, StationTimetable } from '@/data/timetable'
import { item, must } from './assert'
import { serviceIndex } from './service'
import { addDays, dateAt, MINUTE, serviceDayStart, weekdayOf } from './serviceTime'

/**
 * Departures from a station, from the official timetable. Every departure is the scheduled time of
 * one trip in the GTFS: nothing is estimated from median running times, and nothing is live.
 */
export interface Departure {
  key: string
  /** Scheduled instant, epoch ms. */
  at: number
  /** Service day it belongs to: the day before for trains after midnight. */
  serviceDate: string
  line: string
  direction: 0 | 1
  /** Last stop of this very trip. */
  destination: string
  variant: string
  /** Last train of the service day from here, for its line and direction. */
  last: boolean
}

export interface DepartureFilter {
  line: string | null
  /** Variants of the chosen direction; null for every direction. */
  variants: ReadonlySet<string> | null
}

export const EVERYTHING: DepartureFilter = { line: null, variants: null }

type Variants = ReadonlyMap<string, NetworkVariant>

const serviceOf = (calendar: ServiceCalendar, date: string) =>
  calendar.services.find((s) => s.dates.includes(date))

/** Every departure of a service day, in order. Includes its trains after midnight. */
export function dayDepartures(
  timetable: StationTimetable,
  calendar: ServiceCalendar,
  variants: Variants,
  date: string,
  filter: DepartureFilter = EVERYTHING,
): Departure[] {
  const service = serviceOf(calendar, date)
  if (!service) return []
  const start = serviceDayStart(date)
  const departures = (timetable.services.get(service.id) ?? []).map((d): Departure => {
    const { line, direction, destination } = must(variants.get(d.variant), d.variant)
    return {
      key: `${date}-${d.variant}-${d.index}-${d.minute}`,
      at: start + d.minute * MINUTE,
      serviceDate: date,
      line,
      direction,
      destination,
      variant: d.variant,
      last: false,
    }
  })
  const seen = new Set<string>()
  for (let i = departures.length - 1; i >= 0; i--) {
    const d = item(departures, i)
    const key = `${d.line}|${d.direction}`
    d.last = !seen.has(key)
    seen.add(key)
  }
  return departures.filter(
    (d) =>
      (!filter.line || d.line === filter.line) &&
      (!filter.variants || filter.variants.has(d.variant)),
  )
}

/**
 * Departures still to come today, looking also at the trains of yesterday's service that run after
 * midnight. A train is kept until its minute is over: a timetable has no seconds.
 */
export function upcomingDepartures(
  timetable: StationTimetable,
  calendar: ServiceCalendar,
  variants: Variants,
  now: number,
  filter: DepartureFilter = EVERYTHING,
): Departure[] {
  const today = dateAt(now)
  return [addDays(today, -1), today]
    .flatMap((date) => dayDepartures(timetable, calendar, variants, date, filter))
    .filter((d) => minutesUntil(d.at, now) >= 0)
    .sort((a, b) => a.at - b.at)
}

/** First departure of the next day with one, within the published timetable. */
export function firstDepartureAfter(
  timetable: StationTimetable,
  calendar: ServiceCalendar,
  variants: Variants,
  date: string,
  filter: DepartureFilter = EVERYTHING,
): Departure | null {
  const from = date < calendar.validFrom ? addDays(calendar.validFrom, -1) : date
  for (let d = addDays(from, 1); d <= calendar.validTo; d = addDays(d, 1)) {
    const [first] = dayDepartures(timetable, calendar, variants, d, filter)
    if (first) return first
  }
  return null
}

/** Difference between the two clock times, the way a passenger would work it out. */
export function minutesUntil(at: number, now: number): number {
  return Math.floor(at / MINUTE) - Math.floor(now / MINUTE)
}

/**
 * What timetable runs on a date. The GTFS names no day types, so it is told by comparison: the
 * service that usually runs on that weekday, the usual one of Sundays (holidays), or another one.
 */
export type DayKind = 'usual' | 'holiday' | 'special' | 'none' | 'before' | 'after'

export function dayKind(calendar: ServiceCalendar, date: string): DayKind {
  if (date < calendar.validFrom) return 'before'
  if (date > calendar.validTo) return 'after'
  const service = serviceOf(calendar, date)
  if (!service) return 'none'
  const usual = (weekday: number) =>
    [...calendar.services].sort(
      (a, b) => (b.weekdays[weekday] ?? 0) - (a.weekdays[weekday] ?? 0),
    )[0]
  if (service === usual(weekdayOf(date))) return 'usual'
  return service === usual(6) ? 'holiday' : 'special'
}

export interface DirectionGroup {
  id: string
  /** Destinations with most trips first, per line that leaves in this direction. */
  destinations: { station: string; line: string; trips: number }[]
  variants: ReadonlySet<string>
}

/**
 * Ways out of a station, across all its lines. Two services go the same way when they share the next
 * stop, or the line and its direction (a line that branches, or skips stops, right after). These are
 * directions of travel: they say nothing about tracks or platforms.
 */
export function directionGroups(
  stationId: string,
  network: Pick<NetworkData, 'variants' | 'lines'>,
): DirectionGroup[] {
  const groups: { keys: Set<string>; variants: NetworkVariant[] }[] = []
  for (const { variant, index } of serviceIndex(network).calls.get(stationId) ?? []) {
    const next = variant.stops[index + 1]
    if (!next) continue
    const keys = [next, `${variant.line}|${variant.direction}`]
    const same = groups.filter((g) => keys.some((k) => g.keys.has(k)))
    const target = same[0] ?? { keys: new Set<string>(), variants: [] }
    if (!same.length) groups.push(target)
    for (const g of same.slice(1)) {
      g.keys.forEach((k) => target.keys.add(k))
      target.variants.push(...g.variants)
      groups.splice(groups.indexOf(g), 1)
    }
    keys.forEach((k) => target.keys.add(k))
    target.variants.push(variant)
  }
  return groups
    .map(({ variants }) => {
      const trips = new Map<string, { station: string; line: string; trips: number }>()
      for (const v of variants) {
        const key = `${v.line}|${v.destination}`
        const entry = trips.get(key) ?? { station: v.destination, line: v.line, trips: 0 }
        entry.trips += v.trips
        trips.set(key, entry)
      }
      return {
        id: variants.map((v) => v.id).sort()[0] ?? '',
        destinations: [...trips.values()].sort((a, b) => b.trips - a.trips),
        variants: new Set(variants.map((v) => v.id)),
      }
    })
    .sort(
      (a, b) =>
        b.destinations.reduce((s, d) => s + d.trips, 0) -
        a.destinations.reduce((s, d) => s + d.trips, 0),
    )
}

/** Main destinations of a direction, optionally of one line only. */
export function mainDestinations(group: DirectionGroup, line: string | null, max = 2): string[] {
  const trips = new Map<string, number>()
  for (const d of group.destinations)
    if (!line || d.line === line) trips.set(d.station, (trips.get(d.station) ?? 0) + d.trips)
  return [...trips]
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([station]) => station)
}
