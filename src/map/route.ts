import type { NetworkData, TrackGeometry } from '@/data/network'
import { mainRide, type Journey } from '@/domain/planner'
import { walkMinutes, walkPath } from '@/domain/walks'
import {
  lengthOf,
  midpoint,
  pointAt,
  project,
  rideGeometry,
  type Coord,
} from '@/domain/routeGeometry'
import { item } from '@/domain/assert'
import { smoothTrack } from './rail/geometry'
import { lineColours } from './style/network'
import type { RouteFeatures, RouteStopKind } from './style/focus'
import { PALETTE } from './style/palettes'

/**
 * Map drawing of an itinerary: one line per ride, in the colour of the line taken (the first
 * option of each leg), and a marker per station passed. Origin, transfers and destination are
 * distinct kinds. A walk between stations is not a line: it has its own kind and no line colour. The track is smoothed like the network's, once: the line, its chevrons and its
 * stations share the same coordinates. Built once per itinerary, never per frame.
 */

/** Platforms further apart than this are joined by a link at the transfer (m). */
const LINK_MIN_METERS = 12

export interface RouteDrawing {
  features: RouteFeatures
  /** Every coordinate of the itinerary, to frame it. */
  extent: Coord[]
  /** Leg paths in travel order: input for the direction marks. Walks move differently. */
  legs: { kind: 'ride' | 'walk'; coordinates: Coord[]; ink: string; length: number }[]
  /** Stations shown at full strength on the network (the itinerary's). */
  stations: string[]
}

export function routeDrawing(
  journey: Journey,
  track: TrackGeometry,
  network: Pick<NetworkData, 'lines' | 'stations'>,
): RouteDrawing | null {
  const features: RouteFeatures['features'] = []
  const stops: RouteFeatures['features'] = []
  const legs: RouteDrawing['legs'] = []
  const extent: Coord[] = []
  const stations: string[] = []

  const named = (id: string) => network.stations.get(id)?.name ?? id
  const lastLeg = journey.legs.length - 1
  const marker = (kind: RouteStopKind, station: string, position: Coord, color: string) => {
    stations.push(station)
    stops.push({
      type: 'Feature',
      properties: { kind, station, name: named(station), color },
      geometry: { type: 'Point', coordinates: position },
    })
  }

  // Rides first: a walk goes from the platform where one ends to the platform where the next starts.
  const rides: ({ coordinates: Coord[]; stations: { id: string; position: Coord }[] } | null)[] = []
  for (const leg of journey.legs) {
    if (leg.kind === 'walk') {
      rides.push(null)
      continue
    }
    const geometry = rideGeometry(track, mainRide(leg))
    if (!geometry) return null
    rides.push({ ...geometry, coordinates: smoothTrack(geometry.coordinates) })
  }

  for (const [index, leg] of journey.legs.entries()) {
    const previous = legs[index - 1]
    const startKind: RouteStopKind = index === 0 ? 'origin' : 'transfer'
    const endKind: RouteStopKind = index === lastLeg ? 'destination' : 'transfer'

    if (leg.kind === 'walk') {
      const path = walkPath(leg.transfer, leg.from)
      const start = previous ? item(previous.coordinates, -1) : item(path, 0)
      const next = rides[index + 1]
      const end = next ? item(next.coordinates, 0) : item(path, -1)
      const coordinates = [start, ...path.slice(1, -1), end]
      features.push({
        type: 'Feature',
        properties: { kind: 'walk', index },
        geometry: { type: 'LineString', coordinates },
      })
      stops.push({
        type: 'Feature',
        properties: { kind: 'walk-sign', minutes: walkMinutes(leg.transfer) },
        geometry: { type: 'Point', coordinates: midpoint(coordinates) },
      })
      legs.push({
        kind: 'walk',
        coordinates,
        ink: PALETTE.walk,
        length: lengthOf(coordinates),
      })
      extent.push(...coordinates)
      if (index === 0) marker(startKind, leg.from, start, PALETTE.walk)
      // The next ride starts at the station reached: each end of a walk has its own marker.
      marker(endKind, leg.to, end, PALETTE.walk)
      continue
    }

    const ride = mainRide(leg)
    const line = network.lines.find((l) => l.id === ride.line)
    const geometry = rides[index]
    if (!line || !geometry) return null
    const colours = lineColours(line)
    const { coordinates } = geometry
    const length = lengthOf(coordinates)
    if (previous?.kind === 'ride') {
      const platforms = [item(previous.coordinates, -1), item(coordinates, 0)]
      if (lengthOf(platforms) > LINK_MIN_METERS)
        stops.push({
          type: 'Feature',
          properties: { kind: 'link' },
          geometry: { type: 'LineString', coordinates: platforms },
        })
    }
    features.push({
      type: 'Feature',
      properties: {
        kind: 'leg',
        line: line.id,
        color: colours.fill,
        contour: colours.contour,
        index,
        length,
      },
      geometry: { type: 'LineString', coordinates },
    })
    legs.push({ kind: 'ride', coordinates, ink: line.textColor, length })
    extent.push(...coordinates)

    for (const [i, station] of geometry.stations.entries()) {
      const first = i === 0
      const last = i === geometry.stations.length - 1
      // A transfer station is drawn once, at the end of the leg that arrives there.
      if (first && index > 0) continue
      marker(
        first ? startKind : last ? endKind : 'stop',
        station.id,
        pointAt(coordinates, project(coordinates, station.position)),
        colours.contour,
      )
    }
  }
  return {
    features: { type: 'FeatureCollection', features: [...features, ...stops] },
    extent,
    legs,
    stations,
  }
}
