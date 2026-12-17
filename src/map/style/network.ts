import type {
  DataDrivenPropertyValueSpecification,
  ExpressionSpecification,
  LayerSpecification,
  SourceSpecification,
} from 'maplibre-gl'
import type { NetworkData, NetworkLine, StationKind } from '@/data/network'
import { contrastingShade, mix } from './color'
import type { MapPalette, ThemeName } from './palettes'
import { DIM, FOCUS_LINES, FOCUS_NODES, focusOpacity, labelFocusFilter } from './focus'

/**
 * Railway network layers (Phase 2.2). Geometry, lane offsets and station nodes are computed by the
 * data pipeline (scripts/network/render.ts); here they only receive colour and size.
 *
 * Grammar (DESIGN.md, «Red»):
 * - Each line is a lane; on shared track the lanes run side by side, like branches of a Git graph.
 * - A lane is a halo (separates lanes and lifts them off the city), a contour in a darker or lighter
 *   shade of the line where the colour alone lacks 3:1 against the ground, and the line colour.
 * - Underground track keeps its contour and lightens its core: still the same colour, read as
 *   "below the street".
 * - Lanes are drawn once, over the 3D city (revision 2.2-R): no faint copy, no doubled lines.
 * - Stations: a white node ringed in the colour of its line; where several lines stop, a capsule
 *   across their lanes ringed in ink. Names sit on white plates (pills) above street names.
 */

export const NETWORK_LANES_SOURCE = 'network-lanes'
export const NETWORK_STATIONS_SOURCE = 'network-stations'
export const STATION_IMAGE_PREFIX = 'mvlc-station'
export const LABEL_PLATE_PREFIX = 'mvlc-plate'

/** Lane width and spacing (centre to centre) in px, by zoom. Nodes and capsules scale with spacing. */
export const LANE_SCALE: ReadonlyArray<{
  zoom: number
  width: number
  spacing: number
  halo: number
}> = [
  { zoom: 8, width: 1.8, spacing: 2.3, halo: 0.8 },
  { zoom: 10, width: 2.8, spacing: 3.6, halo: 1.1 },
  { zoom: 12, width: 4.2, spacing: 5.4, halo: 1.4 },
  { zoom: 14, width: 5.8, spacing: 7.4, halo: 1.8 },
  { zoom: 16, width: 7.6, spacing: 9.7, halo: 2.2 },
  { zoom: 18, width: 9.6, spacing: 12.2, halo: 2.6 },
  { zoom: 20, width: 11.6, spacing: 14.8, halo: 3 },
]

/** Contour thickness in px at the widest lane; scaled down with the lane width. */
const CONTOUR = { surface: 0.22, tunnel: 0.3 }
/** Station node radius and stroke as a fraction of lane spacing. */
export const NODE_RADIUS = 0.82
export const NODE_STROKE = { regular: 0.26, interchange: 0.24 }
/** Spacing the station images are drawn at; icon-size scales them to the current zoom. */
export const IMAGE_SPACING = 14.8

const byZoom = (value: (s: (typeof LANE_SCALE)[number]) => number | ExpressionSpecification) =>
  [
    'interpolate',
    ['linear'],
    ['zoom'],
    ...LANE_SCALE.flatMap((s) => [s.zoom, value(s)]),
  ] as ExpressionSpecification

export interface LineColours {
  /** The approved line colour. */
  fill: string
  /** Contour: the line colour, or a shade of it with 3:1 against the ground. */
  contour: string
  /** Core of underground lanes. */
  tunnel: string
}

export function lineColours(line: NetworkLine, palette: MapPalette): LineColours {
  const contour = contrastingShade(line.color, palette.ground, 3)
  return { fill: line.color, contour, tunnel: mix(line.color, palette.laneHalo, 0.45) }
}

function matchLine(
  lines: NetworkLine[],
  pick: (line: NetworkLine) => string,
  fallback: string,
): ExpressionSpecification {
  return [
    'match',
    ['get', 'line'],
    ...lines.flatMap((l) => [l.id, pick(l)]),
    fallback,
  ] as unknown as ExpressionSpecification
}

/** Label priority: interchanges, then termini, then shared stations, then the rest. */
export function stationRank(kind: StationKind, terminus: boolean): number {
  if (kind === 'interchange') return 0
  if (terminus) return 1
  if (kind === 'shared' || kind === 'branch-point') return 2
  return 3
}

/** Sources with the joined data: GTFS names and kinds added to the OSM-derived station nodes. */
export function networkSources(network: NetworkData): Record<string, SourceSpecification> {
  return {
    // Tiled up to z14 and overzoomed beyond: the lanes are simplified to 0.5 m already, and
    // re-slicing them at every zoom level while the camera moves costs frames for nothing.
    [NETWORK_LANES_SOURCE]: { type: 'geojson', data: network.lanes, maxzoom: 14, tolerance: 0.2 },
    [NETWORK_STATIONS_SOURCE]: { type: 'geojson', data: stationFeatures(network), maxzoom: 14 },
  }
}

const featureCache = new WeakMap<NetworkData, GeoJSON.FeatureCollection>()

/** Stable object per dataset, so style diffs on theme changes do not re-upload the source. */
export function stationFeatures(network: NetworkData): GeoJSON.FeatureCollection {
  const cached = featureCache.get(network)
  if (cached) return cached
  const termini = new Set(network.lines.flatMap((l) => l.destinations.flat()))
  const collection: GeoJSON.FeatureCollection = {
    type: 'FeatureCollection',
    features: network.stationGeometry.features.map((f) => {
      const station = network.stations.get(f.properties.station)
      const kind = station?.kind ?? 'single'
      return {
        ...f,
        properties: {
          ...f.properties,
          name: station?.name ?? '',
          stationKind: kind,
          // A node that serves one line is ringed in that line's colour.
          soleLine:
            'lines' in f.properties && f.properties.lines.length === 1 ? f.properties.lines[0] : '',
          rank: stationRank(kind, termini.has(f.properties.station)),
        },
      }
    }),
  }
  featureCache.set(network, collection)
  return collection
}

export interface StationImageSpec {
  theme: ThemeName
  strong: boolean
  /** Ring colour as 6 hex digits (a one-line station takes its line's colour), or null for ink. */
  ring: string | null
  /** Lanes covered by the capsule (0 = round node). */
  span: number
  /** Lane the capsule is centred on, relative to the track axis. */
  center: number
}

/**
 * Station images are named after what they draw. The capsule is drawn off-centre inside the image
 * (by `center` lanes), so rotating the icon around the track point keeps it on its lanes.
 */
export function stationImageName({ theme, strong, ring, span, center }: StationImageSpec): string {
  return `${STATION_IMAGE_PREFIX}-${theme}-${strong ? 'x' : 'n'}-${ring ?? 'ink'}-${Math.round(span * 100)}-${Math.round(center * 100)}`
}

export function parseStationImageName(name: string): StationImageSpec | null {
  const m = new RegExp(
    `^${STATION_IMAGE_PREFIX}-(light|dark)-(x|n)-(ink|[0-9a-f]{6})-(\\d+)-(-?\\d+)$`,
  ).exec(name)
  if (!m) return null
  return {
    theme: m[1] as ThemeName,
    strong: m[2] === 'x',
    ring: m[3] === 'ink' ? null : (m[3] ?? null),
    span: Number(m[4]) / 100,
    center: Number(m[5]) / 100,
  }
}

/** Station name plate (stretchable pill) for a theme. */
export function labelPlateName(theme: ThemeName): string {
  return `${LABEL_PLATE_PREFIX}-${theme}`
}

/** Ring of a one-line station: the line's contour colour (3:1 on the ground), lowercase hex. */
export function ringColour(line: NetworkLine, palette: MapPalette): string {
  return lineColours(line, palette).contour.replace('#', '').toLowerCase()
}

export interface NetworkLayerOptions {
  network: NetworkData
  theme: ThemeName
  palette: MapPalette
  show3d: boolean
}

const laneOffset = byZoom((s) => ['*', ['get', 'offset'], s.spacing])
/** Lanes of the selected line (or none, during an itinerary) at full strength, the rest dimmed. */
const laneFocus = focusOpacity(FOCUS_LINES, 'line', DIM.lane)
const nodeFocus = focusOpacity(FOCUS_NODES, 'station', DIM.node)

/** Lanes: drawn over the city and over street names, under station nodes and their names. */
export function laneLayers({ network, palette }: NetworkLayerOptions): LayerSpecification[] {
  const lines = network.lines
  const colour = (l: NetworkLine) => lineColours(l, palette)
  // Lower lines draw on top where lanes meet (L1 over L2…), consistently in every layer.
  const sortKey = [
    '-',
    100,
    ['match', ['get', 'line'], ...lines.flatMap((l, i) => [l.id, i]), 99],
  ] as unknown as DataDrivenPropertyValueSpecification<number>
  const tunnel: ExpressionSpecification = ['==', ['get', 'tunnel'], true]
  return [
    {
      id: 'network-halo',
      type: 'line',
      source: NETWORK_LANES_SOURCE,
      // One colour for every lane: no sort key, so MapLibre can draw it in a single batch.
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': palette.laneHalo,
        'line-width': byZoom((s) => s.width + 2 * s.halo),
        'line-offset': laneOffset,
        'line-opacity': laneFocus,
      },
    },
    {
      id: 'network-contour',
      type: 'line',
      source: NETWORK_LANES_SOURCE,
      layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': sortKey },
      paint: {
        'line-color': matchLine(lines, (l) => colour(l).contour, '#888888'),
        'line-width': byZoom((s) => s.width),
        'line-offset': laneOffset,
        'line-opacity': laneFocus,
      },
    },
    {
      id: 'network-lane',
      type: 'line',
      source: NETWORK_LANES_SOURCE,
      layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': sortKey },
      paint: {
        'line-color': [
          'case',
          tunnel,
          matchLine(lines, (l) => colour(l).tunnel, '#bbbbbb'),
          matchLine(lines, (l) => l.color, '#888888'),
        ],
        // The contour shows only where it differs from the fill (low-contrast colours, tunnels).
        'line-width': byZoom((s) => [
          'case',
          tunnel,
          Math.max(0.6, s.width * (1 - 2 * CONTOUR.tunnel)),
          s.width * (1 - 2 * CONTOUR.surface),
        ]),
        'line-offset': laneOffset,
        'line-opacity': laneFocus,
      },
    },
  ]
}

const isNode: ExpressionSpecification = ['==', ['get', 'kind'], 'node']
const isLink: ExpressionSpecification = ['==', ['get', 'kind'], 'link']
const strong: ExpressionSpecification = ['==', ['get', 'stationKind'], 'interchange']
const notDetail: ExpressionSpecification = ['!=', ['get', 'scale'], 'detail']
const notOverview: ExpressionSpecification = ['!=', ['get', 'scale'], 'overview']
/** From this zoom, near-contiguous platforms are drawn apart (their tracks visibly separate). */
export const DETAIL_ZOOM = 15.5

function nodeLayer(
  id: string,
  { theme, palette, network }: NetworkLayerOptions,
  filter: ExpressionSpecification | true,
  minzoom: number,
  maxzoom: number,
): LayerSpecification {
  return {
    id,
    type: 'symbol',
    source: NETWORK_STATIONS_SOURCE,
    filter: filter === true ? isNode : ['all', isNode, filter],
    minzoom,
    maxzoom,
    layout: {
      'icon-image': [
        'concat',
        `${STATION_IMAGE_PREFIX}-${theme}-`,
        ['case', strong, 'x', 'n'],
        '-',
        [
          'match',
          ['get', 'soleLine'],
          ...network.lines.flatMap((l) => [l.id, ringColour(l, palette)]),
          'ink',
        ] as unknown as ExpressionSpecification,
        '-',
        ['to-string', ['round', ['*', ['get', 'span'], 100]]],
        '-',
        ['to-string', ['round', ['*', ['get', 'center'], 100]]],
      ],
      'icon-size': byZoom((s) => s.spacing / IMAGE_SPACING),
      'icon-rotate': ['get', 'bearing'],
      'icon-rotation-alignment': 'map',
      // Billboarded: map-aligned icons are depth-tested and would vanish under 3D buildings.
      'icon-pitch-alignment': 'viewport',
      'icon-allow-overlap': true,
      'icon-ignore-placement': false,
      'symbol-sort-key': ['get', 'rank'],
    },
    paint: { 'icon-opacity': nodeFocus },
  }
}

/**
 * Names appear by rank as the map zooms in: interchanges first, then termini, then shared and
 * branching stations, then every station. Keeps the wide view as calm as the reference render.
 */
export const LABEL_RANK_ZOOM = [10, 12.2, 13.4, 14.3] as const

function byRank(
  shown: ExpressionSpecification | string,
  hidden: string,
): DataDrivenPropertyValueSpecification<string> {
  const at = (rank: number) => ['case', ['<=', ['get', 'rank'], rank], shown, hidden]
  return [
    'step',
    ['zoom'],
    at(0),
    LABEL_RANK_ZOOM[1],
    at(1),
    LABEL_RANK_ZOOM[2],
    at(2),
    LABEL_RANK_ZOOM[3],
    shown,
  ] as unknown as DataDrivenPropertyValueSpecification<string>
}

/** Station links, nodes and labels: always above the city and the basemap labels. */
export function stationLayers(opts: NetworkLayerOptions): LayerSpecification[] {
  const { theme, palette } = opts
  const radius = (s: (typeof LANE_SCALE)[number]) => s.spacing * NODE_RADIUS
  const fontSize = (z: number) => (z <= 11 ? 11 : z >= 16 ? 13.5 : 11 + ((z - 11) * 2.5) / 5)
  return [
    {
      id: 'network-station-link-casing',
      type: 'line',
      source: NETWORK_STATIONS_SOURCE,
      filter: isLink,
      minzoom: 11,
      layout: { 'line-cap': 'round' },
      paint: {
        'line-color': palette.stationStroke,
        'line-width': byZoom((s) => 2 * radius(s) + 2 * s.spacing * NODE_STROKE.interchange),
        'line-opacity': nodeFocus,
      },
    },
    {
      id: 'network-station-link',
      type: 'line',
      source: NETWORK_STATIONS_SOURCE,
      filter: isLink,
      minzoom: 11,
      layout: { 'line-cap': 'round' },
      paint: {
        'line-color': palette.stationFill,
        'line-width': byZoom((s) => 2 * radius(s)),
        'line-opacity': nodeFocus,
      },
    },
    nodeLayer(
      'network-station-node-major',
      opts,
      ['all', ['<=', ['get', 'rank'], 1], notDetail],
      9,
      11,
    ),
    nodeLayer('network-station-node', opts, notDetail, 11, DETAIL_ZOOM),
    nodeLayer('network-station-node-detail', opts, notOverview, DETAIL_ZOOM, 24),
    {
      id: 'network-station-label',
      type: 'symbol',
      source: NETWORK_STATIONS_SOURCE,
      // Out-of-focus names are filtered out, not faded: faded labels would still take the space.
      filter: ['all', isNode, ['==', ['get', 'primary'], true], labelFocusFilter],
      minzoom: 10,
      layout: {
        'text-field': byRank(['get', 'name'], ''),
        'text-font': ['literal', ['Noto Sans Bold']],
        // A white plate behind the name (stretched to the text), as on a station sign.
        // Same gate as the name: a plate without a name would be an empty white chip.
        'icon-image': byRank(labelPlateName(theme), ''),
        'icon-text-fit': 'both',
        'icon-text-fit-padding': [3, 7, 3, 7],
        'text-size': byZoom((s) => fontSize(s.zoom)),
        'text-variable-anchor': ['left', 'right', 'top', 'bottom', 'top-left', 'bottom-right'],
        // Clear the capsule (half its length plus the node), the plate padding and some air.
        'text-radial-offset': byZoom((s) => [
          '/',
          ['+', ['*', ['get', 'span'], s.spacing / 2], radius(s) + s.spacing * 0.5 + 9],
          fontSize(s.zoom),
        ]),
        'text-justify': 'auto',
        'text-max-width': 8,
        'text-padding': 4,
        'symbol-sort-key': ['get', 'rank'],
      },
      paint: { 'text-color': palette.stationLabel },
    },
  ]
}
