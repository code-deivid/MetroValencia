/**
 * Time in the GTFS sense. A service day is not a calendar day: its departures count from «noon minus
 * twelve hours» in the agency's time zone and may go past 24:00, so a train at 25:10 runs after
 * midnight but belongs to the day before. Counting from noon keeps every departure at its real
 * instant on the two days a year when the clocks change.
 *
 * Dates are GTFS strings (`20261217`). Instants are epoch milliseconds. Nothing here depends on the
 * time zone of the device.
 */
export const TIME_ZONE = 'Europe/Madrid'
export const MINUTE = 60_000
const HOUR = 60 * MINUTE

const zoned = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

function parts(at: number): Record<string, string> {
  return Object.fromEntries(zoned.formatToParts(at).map((p) => [p.type, p.value]))
}

/** Calendar date in Valencia at an instant. */
export function dateAt(at: number): string {
  const p = parts(at)
  return `${p.year}${p.month}${p.day}`
}

/** Clock time in Valencia at an instant, as HH:MM. */
export function clockAt(at: number): string {
  const p = parts(at)
  return `${p.hour}:${p.minute}`
}

/** Minutes ahead of UTC in Valencia at an instant, in milliseconds. */
function offsetAt(at: number): number {
  const p = parts(at)
  const local = Date.UTC(
    Number(p.year),
    Number(p.month) - 1,
    Number(p.day),
    Number(p.hour),
    Number(p.minute),
    Number(p.second),
  )
  return local - Math.floor(at / 1000) * 1000
}

const utcNoon = (date: string) =>
  Date.UTC(Number(date.slice(0, 4)), Number(date.slice(4, 6)) - 1, Number(date.slice(6, 8)), 12)

const starts = new Map<string, number>()

/** Origin of the times of a service day: noon minus twelve hours. */
export function serviceDayStart(date: string): number {
  let start = starts.get(date)
  if (start === undefined) {
    // The clocks change at night: at noon the offset is the one of the rest of the day.
    const noon = utcNoon(date)
    start = noon - offsetAt(noon) - 12 * HOUR
    starts.set(date, start)
  }
  return start
}

export function addDays(date: string, days: number): string {
  return new Date(utcNoon(date) + days * 24 * HOUR).toISOString().slice(0, 10).replace(/-/g, '')
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayOf(date: string): number {
  return (new Date(utcNoon(date)).getUTCDay() + 6) % 7
}

/** `20261217` ↔ `2026-12-17` (date inputs and Intl). */
export const toIso = (date: string): string =>
  `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`
export const fromIso = (iso: string): string => iso.replace(/-/g, '')

/**
 * Instant of a wall-clock time (HH:MM) on a date in Valencia: what a date and a time field mean.
 * In the hour the clocks go back it is the first of the two; in the hour skipped in spring, the
 * same clock time an hour later.
 */
export function instantAt(date: string, time: string): number {
  const [h = 0, m = 0] = time.split(':').map(Number)
  const wall = utcNoon(date) - 12 * HOUR + (h * 60 + m) * MINUTE
  // The offset before and after a possible change that night; a candidate is right when its own
  // offset gives it back.
  const candidates = [wall - offsetAt(wall - 3 * HOUR), wall - offsetAt(wall + 3 * HOUR)]
  const valid = candidates.filter((c) => wall - offsetAt(c) === c)
  return valid.length ? Math.min(...valid) : Math.max(...candidates)
}
