import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type {
  NetworkLine,
  NetworkStation,
  NetworkVariant,
  TrackGeometry,
  WalkTransfer,
} from '@/data/network'
import { parseFareZone } from '@/domain/fareZones'
import { decodeTrips, type ServiceCalendar } from '@/data/timetable'

/** The network version published in public/data (what the app serves), for tests on real data. */
const root = join(__dirname, '../../../public/data')
const latest = join(root, 'latest.json')
export const published = existsSync(latest)
  ? join(root, (JSON.parse(readFileSync(latest, 'utf8')) as { version: string }).version)
  : null

const read = <T>(file: string) => JSON.parse(readFileSync(join(published!, file), 'utf8')) as T

function publishedTransfers(): WalkTransfer[] {
  const lines = read<{
    features: {
      properties: { id: string; geometry: WalkTransfer['geometry'] }
      geometry: { coordinates: [number, number][] }
    }[]
  }>('geometry/transfers.geojson').features
  return read<Omit<WalkTransfer, 'geometry' | 'coordinates'>[]>('service/transfers.json').map(
    (t) => {
      const line = lines.find((f) => f.properties.id === t.id)!
      return { ...t, geometry: line.properties.geometry, coordinates: line.geometry.coordinates }
    },
  )
}

export function publishedNetwork() {
  const stations =
    read<
      (Omit<NetworkStation, 'position' | 'zone'> & { lon: number; lat: number; zone: string })[]
    >('service/stations.json')
  const lines = read<(NetworkLine & { destinations: string[][] })[]>('service/lines.json').map(
    (l) => ({ ...l, destinations: l.destinations.map((d) => d.map((id) => `S${id}`)) }),
  ) as NetworkLine[]
  return {
    lines,
    variants: read<NetworkVariant[]>('service/variants.json'),
    transfers: publishedTransfers(),
    stations: new Map(
      stations.map((s) => [
        s.id,
        { ...s, position: [s.lon, s.lat] as [number, number], zone: parseFareZone(s.zone) },
      ]),
    ),
  }
}

export function publishedTrack(): TrackGeometry {
  const segments = read<{
    features: { properties: { id: string }; geometry: { coordinates: [number, number][] } }[]
  }>('geometry/segments.geojson')
  return {
    paths: read('geometry/variant-paths.json'),
    segments: new Map(segments.features.map((f) => [f.properties.id, f.geometry.coordinates])),
    anchors: read('geometry/station-positions.json'),
  }
}

/** Calendar and trips of the published version, for the planner with timetables. */
export function publishedSchedule() {
  return {
    calendar: read<ServiceCalendar>('service/calendar.json'),
    trips: decodeTrips(read('service/trips.json')),
  }
}
