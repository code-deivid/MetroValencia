import type { FeatureCollection, LineString, Point } from 'geojson'
import { parseFareZone, type FareZone } from '@/domain/fareZones'
import { SPECIAL_STATIONS, type SpecialService } from './specialStations'

/**
 * Network data contract consumed by the app. The files are produced outside the browser by
 * `scripts/network/build.ts` (see docs/data/red-ferroviaria.md) and deployed under
 * `public/data/<version>/`. `service/*` comes from the GTFS (MITRAMS licence); `geometry/*` is a
 * database derived from OpenStreetMap (ODbL). They are joined here by stable ids, at runtime.
 */

export type LineMode = 'metro' | 'tram'
export type StationKind = 'single' | 'branch-point' | 'shared' | 'interchange'

export interface NetworkLine {
  id: string
  ref: string
  name: string
  mode: LineMode
  color: string
  textColor: string
  /** Main destinations at each end of the line, as station ids (S…), busiest first. */
  destinations: [string[], string[]]
}

export interface NetworkStation {
  id: string
  name: string
  kind: StationKind
  lines: string[]
  /** Official position of the stop (GTFS), [lon, lat]. */
  position: [number, number]
  /** Fare zone (GTFS `zone_id`), see domain/fareZones.ts; null if the value is not one we know. */
  zone: FareZone | null
  /**
   * Only for a station outside the GTFS with a special service (Fira València): never part of an
   * ordinary itinerary, no times of its own. See data/specialStations.ts.
   */
  special?: SpecialService
}

export type VariantRole = 'full' | 'partial' | 'skip-stop' | 'cross-track'

/** A distinct stop sequence of a line (GTFS), in one direction. See docs/data/red-ferroviaria.md §7. */
export interface NetworkVariant {
  id: string
  line: string
  stops: string[]
  origin: string
  destination: string
  headsigns: string[]
  direction: 0 | 1
  role: VariantRole
  /** Scheduled trips over the whole validity period. */
  trips: number
  /** Median scheduled time between consecutive stops (s), from stop_times. */
  legSeconds: number[]
}

/**
 * A continuous run of a line: its trunk, or a branch. Distances are metres along the geometry.
 * Lanes are counted to the right of the direction of the geometry (see scripts/network/render.ts).
 */
export interface LaneProperties {
  id: string
  line: string
  length: number
  /** Part to draw; the rest is context from the trunk, so a branch leaves it smoothly. */
  draw: [number, number]
  /** Lane taken from each distance on. */
  lanes: [number, number][]
  /** Runs next to the track of other lines, with the real gap between both tracks. */
  beside: { shift: number; need: number; gap: [number, number][] }[]
  tunnels: [number, number][]
}

/** Where a line stops: a distance along one of its paths. */
export interface StationStop {
  line: string
  path: string
  at: number
}

export interface StationSymbolProperties {
  station: string
  /** Lines stopping on the same track, together; separate tracks, in separate groups. */
  groups: StationStop[][]
}

/**
 * An official transfer on foot between two different stations. Not in the GTFS: it comes from our
 * own register (data/manual/transfers.json), where every entry cites the operator. Both ways.
 */
export interface WalkTransfer {
  id: string
  from: string
  to: string
  setting: 'underground' | 'street'
  /** The rider leaves the network and validates the ticket again, for free within this time. */
  leavesNetwork: boolean
  revalidateMinutes: number | null
  /**
   * When the connection can be used, Europe/Madrid. `hours` is null when the operator publishes
   * none; `unconfirmed` are days when a closure is likely but not announced yet.
   */
  availability: {
    hours: [string, string] | null
    closures: { from: string; to: string; start: string; end: string; reason: string }[]
    unconfirmed: { from: string; to: string; reason: string }[]
  }
  meters: number
  /** Walking time only. `estimated` when the operator publishes none. */
  walkSeconds: number
  walkBasis: 'official' | 'estimated'
  /** Walking plus a margin for platforms and stairs: for planning, never shown as official. */
  minTransferSeconds: number
  /** Last official notice that takes the connection for open, and our last review of the sources. */
  confirmedOn: string
  verifiedOn: string
  sources: { publisher: string; date: string; title: string; url: string }[]
  /** `mapped`: the passage as in OpenStreetMap. `schematic`: a straight line, not a path. */
  geometry: 'mapped' | 'schematic'
  coordinates: [number, number][]
}

export interface NetworkManifest {
  version: string
  sources: {
    gtfs: {
      napUpdated: string
      validFrom: string
      validTo: string
      attribution: string
      attributionUrl: string
    }
    osm: { dataTimestamp: string; license: string; url: string }
  }
  files: Record<string, { bytes: number; license: string }>
}

export interface NetworkData {
  version: string
  /** Base URL of the loaded version, for links to the published files. */
  baseUrl: string
  manifest: NetworkManifest
  lines: NetworkLine[]
  stations: Map<string, NetworkStation>
  variants: NetworkVariant[]
  lanes: FeatureCollection<LineString, LaneProperties>
  stationGeometry: FeatureCollection<Point, StationSymbolProperties>
  transfers: WalkTransfer[]
}

interface RawLine extends NetworkLine {
  termini: string[]
}

interface RawStation {
  id: string
  gtfsStopId: string
  name: string
  kind: StationKind
  lines: string[]
  lon: number
  lat: number
  zone?: string
}

async function getJson<T>(url: string, fetcher: typeof fetch): Promise<T> {
  const response = await fetcher(url)
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  return (await response.json()) as T
}

export async function loadNetwork(
  root = `${import.meta.env.BASE_URL}data/`,
  fetcher: typeof fetch = globalThis.fetch.bind(globalThis),
): Promise<NetworkData> {
  // latest.json is revalidated on every visit; the versioned files are immutable.
  const { version } = await getJson<{ version: string }>(`${root}latest.json`, (url) =>
    fetcher(url, { cache: 'no-cache' }),
  )
  const baseUrl = `${root}${version}/`
  const [
    manifest,
    rawLines,
    rawStations,
    rawVariants,
    lanes,
    stationGeometry,
    rawTransfers,
    transferLines,
  ] = await Promise.all([
    getJson<NetworkManifest>(`${baseUrl}manifest.json`, fetcher),
    getJson<RawLine[]>(`${baseUrl}service/lines.json`, fetcher),
    getJson<RawStation[]>(`${baseUrl}service/stations.json`, fetcher),
    getJson<NetworkVariant[]>(`${baseUrl}service/variants.json`, fetcher),
    getJson<NetworkData['lanes']>(`${baseUrl}geometry/render-lanes.geojson`, fetcher),
    getJson<NetworkData['stationGeometry']>(`${baseUrl}geometry/render-stations.geojson`, fetcher),
    getJson<Omit<WalkTransfer, 'geometry' | 'coordinates'>[]>(
      `${baseUrl}service/transfers.json`,
      fetcher,
    ),
    getJson<FeatureCollection<LineString, { id: string; geometry: WalkTransfer['geometry'] }>>(
      `${baseUrl}geometry/transfers.geojson`,
      fetcher,
    ),
  ])
  // Line termini are GTFS stop ids; the app works with station ids (S…).
  const lines = rawLines.map(({ termini: _termini, destinations, ...line }) => ({
    ...line,
    destinations: destinations.map((side) => side.map((id) => `S${id}`)) as [string[], string[]],
  }))
  const stations = new Map<string, NetworkStation>(
    rawStations.map((s) => [
      s.id,
      {
        id: s.id,
        name: s.name,
        kind: s.kind,
        lines: s.lines,
        position: [s.lon, s.lat],
        zone: parseFareZone(s.zone),
      },
    ]),
  )
  // Stations with a special service only, from our own register: next to the GTFS, never in it.
  for (const s of SPECIAL_STATIONS)
    if (!stations.has(s.id)) stations.set(s.id, { ...s, kind: 'single' })
  // Only what the app uses: the files also carry per-service counts and departure ranges.
  const variants = rawVariants.map(
    ({ id, line, stops, origin, destination, headsigns, direction, role, trips, legSeconds }) => ({
      id,
      line,
      stops,
      origin,
      destination,
      headsigns,
      direction,
      role,
      trips,
      legSeconds,
    }),
  )
  const transfers = rawTransfers.flatMap((t): WalkTransfer[] => {
    const line = transferLines.features.find((f) => f.properties.id === t.id)
    if (!line) return []
    const coordinates = line.geometry.coordinates as [number, number][]
    return [{ ...t, geometry: line.properties.geometry, coordinates }]
  })
  return {
    version,
    baseUrl,
    manifest,
    lines,
    stations,
    variants,
    lanes,
    stationGeometry,
    transfers,
  }
}

/** Track geometry of every variant (ODbL), loaded on demand to draw itineraries. */
export interface TrackGeometry {
  /** Variant id → segment ids in travel order; a leading "-" means the segment runs reversed. */
  paths: Record<string, string[]>
  segments: Map<string, [number, number][]>
  /** Station id → its anchor on the track, per line where they differ. */
  anchors: Record<string, { position: [number, number]; byLine?: Record<string, [number, number]> }>
}

export async function loadTrackGeometry(
  baseUrl: string,
  fetcher: typeof fetch = globalThis.fetch.bind(globalThis),
): Promise<TrackGeometry> {
  const [paths, segments, anchors] = await Promise.all([
    getJson<TrackGeometry['paths']>(`${baseUrl}geometry/variant-paths.json`, fetcher),
    getJson<FeatureCollection<LineString, { id: string }>>(
      `${baseUrl}geometry/segments.geojson`,
      fetcher,
    ),
    getJson<TrackGeometry['anchors']>(`${baseUrl}geometry/station-positions.json`, fetcher),
  ])
  return {
    paths,
    segments: new Map(
      segments.features.map((f) => [f.properties.id, f.geometry.coordinates as [number, number][]]),
    ),
    anchors,
  }
}
