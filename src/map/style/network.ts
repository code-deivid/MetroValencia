import type {
  DataDrivenPropertyValueSpecification,
  ExpressionSpecification,
  LayerSpecification,
  SourceSpecification,
} from 'maplibre-gl'
import type { NetworkData, NetworkLine, StationKind } from '@/data/network'
import { contrastingShade, mix } from './color'
import type { MapPalette, ThemeName } from './palettes'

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
 * - Over 3D buildings a faint copy of the lanes (x-ray) keeps the route legible without drawing
 *   the line on the roofs.
 */

export const NETWORK_LANES_SOURCE = 'network-lanes'
export const NETWORK_STATIONS_SOURCE = 'network-stations'
export const NETWORK_XRAY_LAYER = 'network-xray'
export const STATION_IMAGE_PREFIX = 'mvlc-station'

/** Lane width and spacing (centre to centre) in px, by zoom. Nodes and capsules scale with spacing. */
export const LANE_SCALE: ReadonlyArray<{
  zoom: number
  width: number
  spacing: number
  halo: number
}> = [
  { zoom: 8, width: 1.6, spacing: 2, halo: 0.7 },
  { zoom: 10, width: 2.4, spacing: 3.1, halo: 1 },
  { zoom: 12, width: 3.4, spacing: 4.5, halo: 1.2 },
  { zoom: 14, width: 4.6, spacing: 6, halo: 1.5 },
  { zoom: 16, width: 6.2, spacing: 8.2, halo: 1.9 },
  { zoom: 18, width: 8.2, spacing: 10.8, halo: 2.3 },
  { zoom: 20, width: 10.2, spacing: 13.4, halo: 2.7 },
]

/** Contour thickness in px at the widest lane; scaled down with the lane width. */
const CONTOUR = { surface: 0.22, tunnel: 0.3 }
/** Station node radius and stroke as a fraction of lane spacing. */
export const NODE_RADIUS = 0.9
export const NODE_STROKE = { regular: 0.2, interchange: 0.3 }
/** Spacing the station images are drawn at; icon-size scales them to the current zoom. */
export const IMAGE_SPACING = 13.4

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
    [NETWORK_LANES_SOURCE]: { type: 'geojson', data: network.lanes },
    [NETWORK_STATIONS_SOURCE]: { type: 'geojson', data: stationFeatures(network) },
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
  /** Lanes covered by the capsule (0 = round node). */
  span: number
  /** Lane the capsule is centred on, relative to the track axis. */
  center: number
}

/**
 * Station images are named after what they draw. The capsule is drawn off-centre inside the image
 * (by `center` lanes), so rotating the icon around the track point keeps it on its lanes.
 */
export function stationImageName({ theme, strong, span, center }: StationImageSpec): string {
  return `${STATION_IMAGE_PREFIX}-${theme}-${strong ? 'x' : 'n'}-${Math.round(span * 100)}-${Math.round(center * 100)}`
}

export function parseStationImageName(name: string): StationImageSpec | null {
  const m = new RegExp(`^${STATION_IMAGE_PREFIX}-(light|dark)-(x|n)-(\\d+)-(-?\\d+)$`).exec(name)
  if (!m) return null
  return {
    theme: m[1] as ThemeName,
    strong: m[2] === 'x',
    span: Number(m[3]) / 100,
    center: Number(m[4]) / 100,
  }
}

export interface NetworkLayerOptions {
  network: NetworkData
  theme: ThemeName
  palette: MapPalette
  show3d: boolean
}

const laneOffset = byZoom((s) => ['*', ['get', 'offset'], s.spacing])

/** Layers drawn on the ground: under 3D buildings, over flat ones. */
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
      // Same layout as the contour and the fill: MapLibre lays the three out as one bucket.
      layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': sortKey },
      paint: {
        'line-color': palette.laneHalo,
        'line-width': byZoom((s) => s.width + 2 * s.halo),
        'line-offset': laneOffset,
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
      },
    },
  ]
}

/** Faint lanes over the 3D city, so buildings never hide a route (x-ray). */
export function xrayLayer({ network, show3d }: NetworkLayerOptions): LayerSpecification {
  return {
    id: NETWORK_XRAY_LAYER,
    type: 'line',
    source: NETWORK_LANES_SOURCE,
    minzoom: 13,
    layout: { 'line-cap': 'round', 'line-join': 'round', visibility: show3d ? 'visible' : 'none' },
    paint: {
      'line-color': matchLine(network.lines, (l) => l.color, '#888888'),
      'line-width': byZoom((s) => s.width * 0.8),
      'line-offset': laneOffset,
      'line-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 0.6],
    },
  }
}

const isNode: ExpressionSpecification = ['==', ['get', 'kind'], 'node']
const isLink: ExpressionSpecification = ['==', ['get', 'kind'], 'link']
const strong: ExpressionSpecification = ['==', ['get', 'stationKind'], 'interchange']

function nodeLayer(
  id: string,
  theme: ThemeName,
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
  }
}

/** Station links, nodes and labels: always above the city and the basemap labels. */
export function stationLayers({ theme, palette }: NetworkLayerOptions): LayerSpecification[] {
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
      },
    },
    nodeLayer('network-station-node-major', theme, ['<=', ['get', 'rank'], 1], 9, 11),
    nodeLayer('network-station-node', theme, true, 11, 24),
    {
      id: 'network-station-label',
      type: 'symbol',
      source: NETWORK_STATIONS_SOURCE,
      filter: ['all', isNode, ['==', ['get', 'primary'], true]],
      minzoom: 10,
      layout: {
        'text-field': [
          'step',
          ['zoom'],
          ['case', ['<=', ['get', 'rank'], 0], ['get', 'name'], ''],
          11.5,
          ['case', ['<=', ['get', 'rank'], 1], ['get', 'name'], ''],
          12.5,
          ['case', ['<=', ['get', 'rank'], 2], ['get', 'name'], ''],
          13.2,
          ['get', 'name'],
        ],
        'text-font': [
          'case',
          ['<=', ['get', 'rank'], 1],
          ['literal', ['Noto Sans Bold']],
          ['literal', ['Noto Sans Regular']],
        ],
        'text-size': byZoom((s) => fontSize(s.zoom)),
        'text-variable-anchor': ['left', 'right', 'top', 'bottom', 'top-left', 'bottom-right'],
        // Clear the capsule (half its length plus the node) and a few pixels of air.
        'text-radial-offset': byZoom((s) => [
          '/',
          ['+', ['*', ['get', 'span'], s.spacing / 2], radius(s) + s.spacing * 0.5 + 2],
          fontSize(s.zoom),
        ]),
        'text-justify': 'auto',
        'text-max-width': 8,
        'text-padding': 3,
        'symbol-sort-key': ['get', 'rank'],
      },
      paint: {
        'text-color': palette.stationLabel,
        'text-halo-color': palette.labelHalo,
        'text-halo-width': 1.6,
      },
    },
  ]
}
