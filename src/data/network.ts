import type { FeatureCollection, LineString, Point } from 'geojson'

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
}

export interface LaneProperties {
  line: string
  /** Lane offset in lane units, positive to the right of the geometry direction. */
  offset: number
  tunnel: boolean
}

export interface StationNodeProperties {
  kind: 'node'
  station: string
  bearing: number
  center: number
  span: number
  lines: string[]
  primary: boolean
}

export interface StationLinkProperties {
  kind: 'link'
  station: string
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
  lanes: FeatureCollection<LineString, LaneProperties>
  stationGeometry: FeatureCollection<
    Point | LineString,
    StationNodeProperties | StationLinkProperties
  >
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
  const [manifest, rawLines, rawStations, lanes, stationGeometry] = await Promise.all([
    getJson<NetworkManifest>(`${baseUrl}manifest.json`, fetcher),
    getJson<RawLine[]>(`${baseUrl}service/lines.json`, fetcher),
    getJson<RawStation[]>(`${baseUrl}service/stations.json`, fetcher),
    getJson<NetworkData['lanes']>(`${baseUrl}geometry/render-lanes.geojson`, fetcher),
    getJson<NetworkData['stationGeometry']>(`${baseUrl}geometry/render-stations.geojson`, fetcher),
  ])
  // Line termini are GTFS stop ids; the app works with station ids (S…).
  const lines = rawLines.map(({ termini: _termini, destinations, ...line }) => ({
    ...line,
    destinations: destinations.map((side) => side.map((id) => `S${id}`)) as [string[], string[]],
  }))
  const stations = new Map(
    rawStations.map((s) => [s.id, { id: s.id, name: s.name, kind: s.kind, lines: s.lines }]),
  )
  return { version, baseUrl, manifest, lines, stations, lanes, stationGeometry }
}
