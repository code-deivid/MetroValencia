import type { NetworkData, TrackGeometry } from '@/data/network'
import { mainRide, type Journey } from '@/domain/planner'
import { lengthOf, pointAt, project, rideGeometry, type Coord } from '@/domain/routeGeometry'
import { item } from '@/domain/assert'
import { smoothTrack } from './rail/geometry'
import { lineColours } from './style/network'
import type { RouteFeatures, RouteStopKind } from './style/focus'

/**
 * Map drawing of an itinerary: one line per ride, in the colour of the line taken (the first
 * option of each leg), and a marker per station passed. Origin, transfers and destination are
 * distinct kinds. The track is smoothed like the network's, once: the line, its chevrons and its
 * stations share the same coordinates. Built once per itinerary, never per frame.
 */

/** Platforms further apart than this are joined by a link at the transfer (m). */
const LINK_MIN_METERS = 12

export interface RouteDrawing {
  features: RouteFeatures
  /** Every coordinate of the itinerary, to frame it. */
  extent: Coord[]
  /** Leg paths in travel order, with their colours: input for the direction chevrons. */
  legs: { coordinates: Coord[]; color: string; ink: string; length: number }[]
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

  for (const [index, leg] of journey.legs.entries()) {
    const ride = mainRide(leg)
    const line = network.lines.find((l) => l.id === ride.line)
    if (!line) return null
    const geometry = rideGeometry(track, ride)
    if (!geometry) return null
    const colours = lineColours(line)
    const coordinates = smoothTrack(geometry.coordinates)
    const length = lengthOf(coordinates)
    const previous = legs[legs.length - 1]
    if (previous) {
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
    legs.push({
      coordinates,
      color: colours.fill,
      ink: line.textColor,
      length,
    })
    extent.push(...coordinates)

    for (const [i, station] of geometry.stations.entries()) {
      const first = i === 0
      const last = i === geometry.stations.length - 1
      // A transfer station is drawn once, at the end of the leg that arrives there.
      if (first && index > 0) continue
      const kind: RouteStopKind =
        first && index === 0
          ? 'origin'
          : last && index === journey.legs.length - 1
            ? 'destination'
            : last
              ? 'transfer'
              : 'stop'
      stations.push(station.id)
      stops.push({
        type: 'Feature',
        properties: {
          kind,
          station: station.id,
          name: network.stations.get(station.id)?.name ?? station.id,
          color: colours.contour,
        },
        geometry: {
          type: 'Point',
          coordinates: pointAt(coordinates, project(coordinates, station.position)),
        },
      })
    }
  }
  return {
    features: { type: 'FeatureCollection', features: [...features, ...stops] },
    extent,
    legs,
    stations,
  }
}
