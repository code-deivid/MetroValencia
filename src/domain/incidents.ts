import { clockAt } from './serviceTime'
import type { Incident } from './incidentRegister'

export type { Incident, IncidentKind, IncidentStatus } from './incidentRegister'

/**
 * Service incidents: what the operator has announced (or warned about) that the GTFS does not
 * carry. Pure functions; the register is data/manual/incidents.json (src/data/incidents.ts).
 *
 * - `confirmed`: announced by the operator. The planner applies it: a closed station is neither
 *   boarded nor left (its trains pass without stopping), a suspended section is not travelled, a
 *   train that does not stop somewhere cannot be boarded or left there.
 * - `preventive`: a warning (a likely closure not announced yet). Shown, never applied.
 * - `special-service`: information on a station's special service. Never adds invented trains.
 */
/** Whether an incident is in force at an instant (epoch ms). */
export function incidentActive(incident: Incident, at: number): boolean {
  const from = Date.parse(incident.from)
  const to = incident.to === null ? Infinity : Date.parse(incident.to)
  if (!(at >= from && at < to)) return false
  const window = incident.daily
  if (!window) return true
  const clock = clockAt(at)
  return window.start <= window.end
    ? clock >= window.start && clock < window.end
    : clock >= window.start || clock < window.end
}

/** Incidents not over yet at an instant: in force now or later (for a station's card). */
export function currentIncidents(list: readonly Incident[], station: string, at: number) {
  return list.filter(
    (i) => i.stations.includes(station) && (i.to === null || Date.parse(i.to) > at),
  )
}

const appliesTo = (i: Incident, line: string) => i.lines === null || i.lines.includes(line)

/**
 * The confirmed incidents that keep a train of `line` from stopping at `station` at `at` (closed
 * station, or a train that does not stop there). Such a stop is neither boarded nor left.
 */
export function stopBlocked(
  list: readonly Incident[],
  station: string,
  line: string,
  at: number,
): boolean {
  return list.some(
    (i) =>
      i.status === 'confirmed' &&
      (i.kind === 'station-closed' || i.kind === 'no-stop') &&
      i.stations.includes(station) &&
      (i.kind === 'station-closed' || appliesTo(i, line)) &&
      incidentActive(i, at),
  )
}

/** A closed station cannot be walked into or out of either. */
export function stationClosed(list: readonly Incident[], station: string, at: number): boolean {
  return list.some(
    (i) =>
      i.status === 'confirmed' &&
      i.kind === 'station-closed' &&
      i.stations.includes(station) &&
      incidentActive(i, at),
  )
}

/** Whether a confirmed suspension stops a train of `line` running from `a` to the next stop `b`. */
export function hopSuspended(
  list: readonly Incident[],
  line: string,
  a: string,
  b: string,
  at: number,
): boolean {
  return list.some((i) => {
    if (i.status !== 'confirmed' || i.kind !== 'section-suspended' || !appliesTo(i, line))
      return false
    const [x, y] = [i.stations.indexOf(a), i.stations.indexOf(b)]
    return x >= 0 && y >= 0 && Math.abs(x - y) === 1 && incidentActive(i, at)
  })
}
