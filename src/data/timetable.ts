/**
 * Timetables (GTFS, MITRAMS licence), loaded on demand: the calendar once and one small file per
 * station when its card opens. Built by `scripts/network/timetable.ts`; see docs/data/horarios.md.
 */

export interface ServiceCalendar {
  /** First and last date with published service, as `20261217`. */
  validFrom: string
  validTo: string
  services: { id: string; dates: string[]; weekdays: number[]; trips: number }[]
}

interface RawTimetable {
  station: string
  calls: [variant: string, index: number][]
  services: Record<string, number[][]>
}

/** The scheduled departure of one trip from the station. */
export interface ScheduledDeparture {
  variant: string
  /** Position of the station in the stops of the variant. */
  index: number
  /** Minutes since the start of the service day; past 1440 after midnight. */
  minute: number
}

export interface StationTimetable {
  station: string
  /** Service id → departures in order. */
  services: Map<string, ScheduledDeparture[]>
}

export function decodeTimetable(raw: RawTimetable): StationTimetable {
  const services = new Map<string, ScheduledDeparture[]>()
  for (const [service, rows] of Object.entries(raw.services)) {
    const departures: ScheduledDeparture[] = []
    for (const [call = -1, ...deltas] of rows) {
      const [variant, index] = raw.calls[call] ?? []
      if (variant === undefined || index === undefined) throw new Error(`Bad row in ${raw.station}`)
      let minute = 0
      for (const delta of deltas) departures.push({ variant, index, minute: (minute += delta) })
    }
    departures.sort((a, b) => a.minute - b.minute || a.variant.localeCompare(b.variant))
    services.set(service, departures)
  }
  return { station: raw.station, services }
}

const cache = new Map<string, Promise<unknown>>()

/** One request per file and visit. A failed one is forgotten, so that trying again asks again. */
function once<T>(url: string, read: (body: unknown) => T, fetcher: typeof fetch): Promise<T> {
  const cached = cache.get(url) as Promise<T> | undefined
  if (cached) return cached
  const pending = fetcher(url).then(async (response) => {
    if (!response.ok) throw new Error(`${response.status} ${url}`)
    return read(await response.json())
  })
  cache.set(url, pending)
  pending.catch(() => cache.delete(url))
  return pending
}

export async function loadTimetable(
  baseUrl: string,
  station: string,
  fetcher: typeof fetch = globalThis.fetch.bind(globalThis),
): Promise<{ calendar: ServiceCalendar; timetable: StationTimetable }> {
  const [calendar, timetable] = await Promise.all([
    once(`${baseUrl}service/calendar.json`, (body) => body as ServiceCalendar, fetcher),
    once(
      `${baseUrl}timetable/${station}.json`,
      (body) => decodeTimetable(body as RawTimetable),
      fetcher,
    ),
  ])
  return { calendar, timetable }
}
