import { item } from './assert'
import type { Point, Schematic } from './schematic'

/**
 * Fare zones of Metrovalencia: A, B, the stations that belong to both (overlap) and «+», the
 * special zone of Aeroport. «+» is not a third ring (there is no zone C): it is one station with
 * its own supplement.
 *
 * Source: GTFS `stops.txt`, field `zone_id` («A», «B», «A B», «+»), checked station by station
 * against FGV's «Plànol zonal tarifari» (FGV-01/2026) on 18/12/2026. No prices here: fares and
 * ticket advice are out of scope for now.
 */
export type FareZone = 'A' | 'B' | 'AB' | 'plus'

/** Order of the legend, and of drawing (later ones on top). */
export const FARE_ZONES: readonly FareZone[] = ['B', 'AB', 'A', 'plus']

/** The GTFS value, as published. Anything else is unknown: never guessed. */
export function parseFareZone(gtfs: string | null | undefined): FareZone | null {
  const value = (gtfs ?? '').trim().replace(/\s+/g, ' ').toUpperCase()
  if (value === 'A') return 'A'
  if (value === 'B') return 'B'
  if (value === 'A B' || value === 'AB' || value === 'B A') return 'AB'
  if (value === '+') return 'plus'
  return null
}

/** Which zones a station counts as: an overlap station is in A and in B. */
export function zoneMembership(zone: FareZone): { a: boolean; b: boolean; plus: boolean } {
  return {
    a: zone === 'A' || zone === 'AB',
    b: zone === 'B' || zone === 'AB',
    plus: zone === 'plus',
  }
}

/** The letters shown on the plan and in the card. */
export const ZONE_MARK: Record<FareZone, string> = { A: 'A', B: 'B', AB: 'A·B', plus: '+' }

// Drawing on the plan -----------------------------------------------------------------------------

/** The areas drawn on the plan. The overlap is not an area of its own: it is where A and B meet. */
export type ZoneArea = 'A' | 'B' | 'plus'
export const ZONE_AREAS: readonly ZoneArea[] = ['A', 'B', 'plus']

/** The areas a station of each zone must sit in (and no other). */
export function areasOf(zone: FareZone): ZoneArea[] {
  const { a, b, plus } = zoneMembership(zone)
  return [
    ...(a ? ['A' as const] : []),
    ...(b ? ['B' as const] : []),
    ...(plus ? ['plus' as const] : []),
  ]
}

/** Even–odd test: whether a point lies inside a polygon. */
export function insidePolygon([x, y]: Point, polygon: Point[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = item(polygon, i)
    const [xj, yj] = item(polygon, j)
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** The areas that contain a point. */
export function areasAt(point: Point, zones: Record<ZoneArea, Point[]>): ZoneArea[] {
  return ZONE_AREAS.filter((zone) => insidePolygon(point, zones[zone]))
}

const round = (n: number) => Math.round(n * 10) / 10

/** A closed polygon with every corner rounded (convex or not), at most `radius` and half a side. */
export function roundedPolygon(points: Point[], radius = 44): string {
  const n = points.length
  const corners = points.map((p, i) => {
    const [a, b] = [item(points, (i - 1 + n) % n), item(points, (i + 1) % n)]
    const [la, lb] = [Math.hypot(a[0] - p[0], a[1] - p[1]), Math.hypot(b[0] - p[0], b[1] - p[1])]
    const cut = Math.min(radius, la / 2, lb / 2)
    const toward = (q: Point, l: number): Point => [
      round(p[0] + ((q[0] - p[0]) * cut) / l),
      round(p[1] + ((q[1] - p[1]) * cut) / l),
    ]
    return { from: toward(a, la), at: p, to: toward(b, lb) }
  })
  const first = item(corners, 0)
  let d = `M${first.to.join(' ')}`
  for (const c of [...corners.slice(1), first])
    d += `L${c.from.join(' ')}Q${c.at.join(' ')} ${c.to.join(' ')}`
  return `${d}Z`
}

export interface ZoneLayer {
  areas: { zone: ZoneArea; d: string }[]
  marks: { zone: ZoneArea; at: Point }[]
}

/**
 * The zone layer of the plan: one large rounded area per zone, from the layout file, and the big
 * letters in the free space of each area. Where A and B overlap, both washes show through.
 */
export function zoneLayer(plan: Pick<Schematic, 'zones' | 'zoneMarks'>): ZoneLayer {
  return {
    areas: ZONE_AREAS.map((zone) => ({
      zone,
      d: roundedPolygon(plan.zones[zone], zone === 'plus' ? 48 : 44),
    })),
    marks: plan.zoneMarks,
  }
}
