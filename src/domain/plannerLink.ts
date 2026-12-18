/**
 * The planner's shareable URL, as pure functions (src/composables/usePlannerUrl.ts puts them in
 * the router): `de` and `a` always; `fecha`, `hora` and `opcion` only for a chosen day and time.
 */
import { fromIso, toIso } from './serviceTime'

export type Departure = { mode: 'now' } | { mode: 'at'; date: string; time: string }
/** A query value as vue-router gives it. */
type QueryValue = string | null | (string | null)[] | undefined

const DATE = /^\d{4}-\d\d-\d\d$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const STATION = /^[A-Za-z0-9-]+$/

export const one = (value: QueryValue) => (Array.isArray(value) ? value[0] : value) ?? null

/** The shareable query of a state (no `panel`). */
export function plannerQuery(state: {
  origin: string | null
  destination: string | null
  departure: Departure
  option: number | null
}): Record<string, string> {
  const query: Record<string, string> = {}
  if (state.origin) query.de = state.origin
  if (state.destination) query.a = state.destination
  if (state.departure.mode === 'at') {
    query.fecha = toIso(state.departure.date)
    query.hora = state.departure.time
    if (state.option !== null) query.opcion = String(state.option + 1)
  }
  return query
}

/** What a link asks for, or null when it does not name both stations correctly. */
export function readPlannerQuery(query: Record<string, QueryValue>) {
  const [from, to] = [one(query.de), one(query.a)]
  if (!from || !to || !STATION.test(from) || !STATION.test(to)) return null
  const [date, time] = [one(query.fecha), one(query.hora)]
  const departure: Departure =
    date && time && DATE.test(date) && TIME.test(time)
      ? { mode: 'at', date: fromIso(date), time }
      : { mode: 'now' }
  const option = Number(one(query.opcion))
  return {
    from,
    to,
    departure,
    option: departure.mode === 'at' && Number.isInteger(option) && option >= 1 ? option - 1 : 0,
  }
}
