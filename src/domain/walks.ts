import type { WalkTransfer } from '@/data/network'
import { addDays, clockAt, dateAt, toIso } from './serviceTime'

/** A walking connection seen from one of its stations. */
export interface Walk {
  transfer: WalkTransfer
  /** The station at the other end. */
  to: string
}

/** Official walking connections of a station. Every one of them works both ways. */
export function walksFrom(station: string, transfers: WalkTransfer[] = []): Walk[] {
  return transfers.flatMap((transfer) =>
    transfer.from === station
      ? [{ transfer, to: transfer.to }]
      : transfer.to === station
        ? [{ transfer, to: transfer.from }]
        : [],
  )
}

/** Path of a connection in the direction of the walk. */
export function walkPath(transfer: WalkTransfer, from: string): [number, number][] {
  return transfer.from === from ? transfer.coordinates : [...transfer.coordinates].reverse()
}

export const walkMinutes = (transfer: Pick<WalkTransfer, 'walkSeconds'>): number =>
  Math.max(1, Math.round(transfer.walkSeconds / 60))

/**
 * Whether a connection can be used at an instant, as far as the operator has said. `unconfirmed`
 * must not be taken for open: closures are likely that day and have not been announced yet. For the
 * timetable planner (delivery F); the current planner has no date or time.
 */
export function walkStatus(
  { availability }: Pick<WalkTransfer, 'availability'>,
  at: number,
): 'open' | 'closed' | 'unconfirmed' {
  const clock = clockAt(at)
  const today = toIso(dateAt(at))
  const yesterday = toIso(addDays(dateAt(at), -1))
  /** Days from `from` to `to`, between two clock times; an end before the start is past midnight. */
  const within = (from: string, to: string, start: string, end: string) => {
    const covers = (day: string) => day >= from && day <= to
    return end > start
      ? covers(today) && clock >= start && clock < end
      : (covers(today) && clock >= start) || (covers(yesterday) && clock < end)
  }
  if (availability.closures.some((c) => within(c.from, c.to, c.start, c.end))) return 'closed'
  const { hours } = availability
  if (hours && !within('0000-01-01', '9999-12-31', hours[0], hours[1])) return 'closed'
  const doubtful = availability.unconfirmed.some((u) => today >= u.from && today <= u.to)
  return doubtful ? 'unconfirmed' : 'open'
}
