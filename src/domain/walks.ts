import type { WalkTransfer } from '@/data/network'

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
