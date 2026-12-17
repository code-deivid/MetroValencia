import type { LineMode } from '@/data/network'
import { item } from '@/domain/assert'

/**
 * Sizes of the railway network by zoom, in CSS pixels. One table feeds the lanes, the station
 * symbols, the itinerary and its chevrons, so everything grows together.
 */

export interface LaneSize {
  /** Base lane width. */
  width: number
  /** Distance between neighbouring lanes, centre to centre. */
  spacing: number
  /** White casing around each line. */
  halo: number
}

export const LANE_SCALE: ReadonlyArray<LaneSize & { zoom: number }> = [
  { zoom: 8, width: 1.8, spacing: 2.3, halo: 0.8 },
  { zoom: 10, width: 2.8, spacing: 3.6, halo: 1.1 },
  { zoom: 12, width: 4.2, spacing: 5.4, halo: 1.4 },
  { zoom: 14, width: 5.8, spacing: 7.4, halo: 1.8 },
  { zoom: 16, width: 7.6, spacing: 9.7, halo: 2.2 },
  { zoom: 18, width: 9.6, spacing: 12.2, halo: 2.6 },
  { zoom: 20, width: 11.6, spacing: 14.8, halo: 3 },
]

/** The table, interpolated. */
export function laneSizeAt(zoom: number): LaneSize {
  let a = item(LANE_SCALE, 0)
  if (zoom <= a.zoom) return a
  for (const b of LANE_SCALE.slice(1)) {
    if (zoom <= b.zoom) {
      const t = (zoom - a.zoom) / (b.zoom - a.zoom)
      const mix = (from: number, to: number) => from + (to - from) * t
      return {
        width: mix(a.width, b.width),
        spacing: mix(a.spacing, b.spacing),
        halo: mix(a.halo, b.halo),
      }
    }
    a = b
  }
  return a
}

/**
 * Metro lines are thick, tram lines clearly thinner; both solid. Dashes are reserved for
 * approximate geometry and future infrastructure.
 */
export const MODE_WIDTH: Record<LineMode, number> = { metro: 1.1, tram: 0.72 }

export function lineWidth(size: LaneSize, mode: LineMode): number {
  return size.width * MODE_WIDTH[mode]
}

/** Edge of a line in a darker shade of its own colour: the same thickness for every line. */
export function contourWidth(size: LaneSize): number {
  return Math.min(1, Math.max(0.45, size.width * 0.12))
}
