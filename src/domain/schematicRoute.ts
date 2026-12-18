import type { LineMode, NetworkData } from '@/data/network'
import { mainRide, type Journey } from './planner'
import { walkMinutes } from './walks'
import { item, must } from './assert'
import type { Point, Schematic } from './schematic'

/**
 * Plan drawing of an itinerary computed by the planner. It never routes: the journey comes from
 * `planJourneys`, the same engine as the geographic map, and the schematic coordinates only say
 * where to draw it. One path per ride in the colour of the line taken (the first option of each
 * leg), the walks with their own dashes, and a marker per station passed. Mirrors
 * src/map/route.ts, which draws the same journey on the real track.
 */

export type PlanStopKind = 'origin' | 'destination' | 'transfer' | 'stop'

export interface PlanRideLeg {
  kind: 'ride'
  line: string
  mode: LineMode
  color: string
  /** Colour of the direction marks, legible on the line's colour. */
  ink: string
  d: string
  /** Lines whose track a cross-track train borrows on this ride. */
  borrowed: string[]
}

export interface PlanWalkLeg {
  kind: 'walk'
  transfer: string
  d: string
  minutes: number
  /** Where its sign goes. */
  plate: Point
}

export type PlanLeg = PlanRideLeg | PlanWalkLeg

export interface PlanStop {
  station: string
  kind: PlanStopKind
  at: Point
  /** Contour of a plain stop: the line's colour. */
  color: string
}

export interface PlanRoute {
  legs: PlanLeg[]
  stops: PlanStop[]
  /** Every station of the itinerary, in travel order. */
  stations: string[]
  /** Walking connections used. */
  walks: string[]
  /** Passages between separate platforms at a transfer, drawn like an interchange's. */
  links: [Point, Point][]
}

/** Platforms further apart than this are joined by a passage at the transfer (plan units). */
const LINK_MIN = 4

export function planRoute(
  journey: Journey,
  plan: Schematic,
  network: Pick<NetworkData, 'lines'>,
): PlanRoute {
  const legs: PlanLeg[] = []
  const stops: PlanStop[] = []
  const stations: string[] = []
  const walks: string[] = []
  const links: [Point, Point][] = []
  const last = journey.legs.length - 1
  const mark = (station: string, kind: PlanStopKind, at: Point, color: string) => {
    stations.push(station)
    stops.push({ station, kind, at, color })
  }

  // Rides first: a walk joins the platform where one ends to the platform where the next starts.
  const rides = journey.legs.map((leg) =>
    leg.kind === 'ride' ? plan.route(mainRide(leg).line, mainRide(leg).stops) : null,
  )

  for (const [index, leg] of journey.legs.entries()) {
    const startKind: PlanStopKind = index === 0 ? 'origin' : 'transfer'
    const endKind: PlanStopKind = index === last ? 'destination' : 'transfer'

    if (leg.kind === 'walk') {
      const walk = must(
        plan.walks.find((w) => w.id === leg.transfer.id),
        leg.transfer.id,
      )
      const inner = walk.from === leg.from ? walk.points : [...walk.points].reverse()
      const before = rides[index - 1]?.points.at(-1)
      const after = rides[index + 1]?.points[0]
      const points = [before ?? item(inner, 0), ...inner.slice(1, -1), after ?? item(inner, -1)]
      legs.push({
        kind: 'walk',
        transfer: walk.id,
        d: `M${points.map((p) => p.map((n) => Math.round(n * 100) / 100).join(' ')).join('L')}`,
        minutes: walkMinutes(leg.transfer),
        plate: walk.plate,
      })
      walks.push(walk.id)
      if (index === 0) mark(leg.from, startKind, item(points, 0), 'var(--ink-2)')
      mark(leg.to, endKind, item(points, -1), 'var(--ink-2)')
      continue
    }

    const ride = mainRide(leg)
    const line = must(
      network.lines.find((l) => l.id === ride.line),
      ride.line,
    )
    const drawn = must(rides[index])
    const before = journey.legs[index - 1]?.kind === 'ride' ? rides[index - 1]?.points.at(-1) : null
    const start = drawn.points[0]
    if (before && start && Math.hypot(before[0] - start[0], before[1] - start[1]) > LINK_MIN)
      links.push([before, start])
    legs.push({
      kind: 'ride',
      line: line.id,
      mode: line.mode,
      color: line.color,
      ink: line.textColor,
      d: drawn.d,
      borrowed: drawn.borrowed,
    })
    ride.stops.forEach((station, i) => {
      // A transfer station is drawn once, at the end of the ride that arrives there.
      if (i === 0 && index > 0) return
      const kind = i === 0 ? startKind : i === ride.stops.length - 1 ? endKind : 'stop'
      mark(station, kind, must(drawn.stops.get(station), station), line.color)
    })
  }
  return { legs, stops, stations, walks, links }
}
