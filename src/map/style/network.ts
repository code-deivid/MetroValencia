import type {
  DataDrivenPropertyValueSpecification,
  ExpressionSpecification,
  LayerSpecification,
  SourceSpecification,
} from 'maplibre-gl'
import type { NetworkData, NetworkLine, StationStop } from '@/data/network'
import { item } from '@/domain/assert'
import { midpoint } from '@/domain/routeGeometry'
import { walkMinutes } from '@/domain/walks'
import { LABEL_PLATE_IMAGE } from '../labelPlate'
import { stationNameText } from '../landmarkImage'
import { pathPoint } from '../rail/geometry'
import { markSize, stationMarks } from '../rail/marks'
import { LANE_SCALE, lineWidth, type LaneSize } from '../rail/scale'
import { contrastingShade, mix } from './color'
import { DIM, labelFocusFilter, walkFocusFilter, walkWidth } from './focus'
import { WALK_LABEL_LAYOUT } from './walkLabel'
import { PALETTE } from './palettes'

/**
 * Colours of the railway network and the station names.
 *
 * Lines and station symbols are not style layers: they are drawn by two WebGL layers of our own
 * (src/map/rail), which need lane offsets that vary along a line. The style document only holds
 * what MapLibre does best: placing the names without collisions.
 */

export const NETWORK_STATIONS_SOURCE = 'network-stations'
export const NETWORK_WALKS_SOURCE = 'network-walks'
export const NETWORK_SPECIALS_SOURCE = 'network-specials'
/** The stop of a station with a special service only: answers a tap like the station symbols. */
export const SPECIAL_STOP_LAYER = 'network-special-stop'
export const STATION_LABEL_LAYER = 'network-station-label'
/** A transparent square image: takes room in the placement of names without drawing anything. */
export const SPACER_IMAGE = 'mvlc-spacer'
export const SPACER_PX = 16

export interface LineColours {
  /** The approved line colour. */
  fill: string
  /** Edge: a darker shade of the line colour with at least 3:1 against the ground. */
  contour: string
}

export function lineColours(line: Pick<NetworkLine, 'color'>): LineColours {
  return {
    fill: line.color,
    contour: contrastingShade(mix(line.color, '#000000', 0.22), PALETTE.ground, 3),
  }
}

export function networkSources(network: NetworkData): Record<string, SourceSpecification> {
  return {
    [NETWORK_STATIONS_SOURCE]: { type: 'geojson', data: stationFeatures(network), maxzoom: 14 },
    [NETWORK_WALKS_SOURCE]: { type: 'geojson', data: walkFeatures(network) },
    [NETWORK_SPECIALS_SOURCE]: { type: 'geojson', data: specialFeatures(network) },
  }
}

const specialCache = new WeakMap<NetworkData, GeoJSON.FeatureCollection>()

/**
 * Stations with a special service only (Fira València), which the GTFS and so the lanes do not
 * hold: their branch as mapped in OpenStreetMap, from where it leaves the line, and their stop.
 */
function specialFeatures(network: NetworkData): GeoJSON.FeatureCollection {
  const cached = specialCache.get(network)
  if (cached) return cached
  const collection: GeoJSON.FeatureCollection = {
    type: 'FeatureCollection',
    features: [...network.stations.values()].flatMap((s): GeoJSON.Feature[] => {
      const line = network.lines.find((l) => l.id === s.lines[0])
      if (!s.special || !line) return []
      const properties = { station: s.id, ...lineColours(line) }
      return [
        {
          type: 'Feature',
          properties,
          geometry: { type: 'LineString', coordinates: s.special.track },
        },
        { type: 'Feature', properties, geometry: { type: 'Point', coordinates: s.position } },
      ]
    }),
  }
  specialCache.set(network, collection)
  return collection
}

/** Out of focus, a special branch fades like the lanes around it. */
const specialOpacity = (dim: number): ExpressionSpecification =>
  ['case', labelFocusFilter, 1, dim] as ExpressionSpecification

/**
 * A branch with a special service only, apart from the regular lanes: two fine rules in the line's
 * colour with the ground between them, the way plans draw track used only on some days. Under the
 * lanes, so the line keeps its own stroke where the branch leaves it.
 */
export function specialLineLayers(): LayerSpecification[] {
  const rail = (s: LaneSize) => lineWidth(s, 'tram') * 1.5
  const filter: ExpressionSpecification = ['==', ['geometry-type'], 'LineString']
  return [
    {
      id: 'network-special-casing',
      type: 'line',
      source: NETWORK_SPECIALS_SOURCE,
      filter,
      layout: { 'line-cap': 'butt', 'line-join': 'round' },
      paint: {
        'line-color': PALETTE.laneHalo,
        'line-width': byZoom((s) => rail(s) + 2 * s.halo),
        'line-opacity': specialOpacity(DIM.lane),
      },
    },
    {
      id: 'network-special-rail',
      type: 'line',
      source: NETWORK_SPECIALS_SOURCE,
      filter,
      layout: { 'line-cap': 'butt', 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'fill'],
        'line-width': byZoom(rail),
        'line-opacity': specialOpacity(DIM.lane),
      },
    },
    {
      id: 'network-special-core',
      type: 'line',
      source: NETWORK_SPECIALS_SOURCE,
      filter,
      layout: { 'line-cap': 'butt', 'line-join': 'round' },
      paint: {
        'line-color': PALETTE.laneHalo,
        'line-width': byZoom((s) => rail(s) - 2 * Math.max(0.8, s.width * 0.2)),
        'line-opacity': specialOpacity(DIM.lane),
      },
    },
  ]
}

/** The stop: a station symbol of the line (white with a ring in its colour), above the lanes. */
export function specialStopLayers(): LayerSpecification[] {
  return [
    {
      id: SPECIAL_STOP_LAYER,
      type: 'circle',
      source: NETWORK_SPECIALS_SOURCE,
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-color': PALETTE.laneHalo,
        'circle-radius': byZoom((s) => markSize('single', s).inner + 1),
        'circle-stroke-color': ['get', 'fill'],
        'circle-stroke-width': byZoom((s) => markSize('single', s).stroke),
        'circle-opacity': specialOpacity(DIM.node),
        'circle-stroke-opacity': specialOpacity(DIM.node),
        'circle-pitch-alignment': 'map',
      },
    },
  ]
}

const walkCache = new WeakMap<NetworkData, GeoJSON.FeatureCollection>()

function walkFeatures(network: NetworkData): GeoJSON.FeatureCollection {
  const cached = walkCache.get(network)
  if (cached) return cached
  const collection: GeoJSON.FeatureCollection = {
    type: 'FeatureCollection',
    features: network.transfers.flatMap((t): GeoJSON.Feature[] => {
      const properties = { id: t.id, minutes: walkMinutes(t) }
      return [
        {
          type: 'Feature',
          properties,
          geometry: { type: 'LineString', coordinates: t.coordinates },
        },
        {
          type: 'Feature',
          properties,
          geometry: { type: 'Point', coordinates: midpoint(t.coordinates) },
        },
      ]
    }),
  }
  walkCache.set(network, collection)
  return collection
}

/** From this zoom on the two stations of a connection are far enough apart to show it. */
export const WALK_MIN_ZOOM = 13

/**
 * Walking connections between stations: thin neutral dashes under every line, so they never read
 * as one more line of the network.
 */
export function walkLineLayers(): LayerSpecification[] {
  return [
    {
      id: 'network-walk-casing',
      type: 'line',
      source: NETWORK_WALKS_SOURCE,
      filter: ['all', ['==', ['geometry-type'], 'LineString'], walkFocusFilter],
      minzoom: WALK_MIN_ZOOM,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': PALETTE.laneHalo,
        'line-width': byZoom((s) => walkWidth(s) + 2 * s.halo),
      },
    },
    {
      id: 'network-walk',
      type: 'line',
      source: NETWORK_WALKS_SOURCE,
      filter: ['all', ['==', ['geometry-type'], 'LineString'], walkFocusFilter],
      minzoom: WALK_MIN_ZOOM,
      paint: {
        'line-color': PALETTE.walk,
        'line-width': byZoom((s) => walkWidth(s) * 0.8),
        'line-dasharray': [2.2, 1.8],
      },
    },
  ]
}

const featureCache = new WeakMap<NetworkData, GeoJSON.FeatureCollection>()

/** One point per station with its name (and one, nameless, per extra platform). Stable per dataset, so style diffs do not re-upload it. */
export function stationFeatures(network: NetworkData): GeoJSON.FeatureCollection {
  const cached = featureCache.get(network)
  if (cached) return cached
  const marks = new Map(stationMarks(network).map((m) => [m.station, m]))
  const lanes = new Map(network.lanes.features.map((f) => [f.properties.id, f.properties.lanes]))
  const tracks = new Map(
    network.lanes.features.map((f) => [
      f.properties.id,
      f.geometry.coordinates as [number, number][],
    ]),
  )
  /** Where each group of platforms is, from east to west. */
  const platforms = (groups: StationStop[][]) =>
    groups
      .map((g) => item(g, 0))
      .map(({ path, at }) => pathPoint(tracks.get(path) ?? [], at))
      .sort((a, b) => b[0] - a[0])
  // Stations with a special service only: their name by their stop, at the zoom of the termini.
  const specials = [...network.stations.values()]
    .filter((s) => s.special)
    .map((s): GeoJSON.Feature => ({
      type: 'Feature',
      properties: { station: s.id, name: s.name, rank: 1, reach: 0 },
      geometry: { type: 'Point', coordinates: s.position },
    }))
  const collection: GeoJSON.FeatureCollection = {
    type: 'FeatureCollection',
    features: [
      ...specials,
      ...network.stationGeometry.features.flatMap((f) => {
        const { station, groups } = f.properties
        const mark = marks.get(station)
        // How far the symbol reaches from the track, in lanes: the name has to clear it.
        const laneOf = ({ path, at }: { path: string; at: number }) =>
          Math.abs((lanes.get(path) ?? []).filter(([from]) => from <= at).at(-1)?.[1] ?? 0)
        const reach = Math.max((groups.flat().length - 1) / 2, ...item(groups, 0).map(laneOf))
        const rank = mark?.rank ?? 3
        const [east, ...others] = groups.length > 1 ? platforms(groups) : []
        const named: GeoJSON.Feature = {
          type: 'Feature',
          properties: { station, name: network.stations.get(station)?.name ?? '', rank, reach },
          // With platforms on separate tracks the symbol stretches between them: the name goes next
          // to its eastern end, where it does not cover the dots.
          geometry: east ? { type: 'Point', coordinates: east } : f.geometry,
        }
        // The other platforms have no name of their own: they only keep their room.
        return [
          named,
          ...others.map((coordinates): GeoJSON.Feature => ({
            type: 'Feature',
            properties: { station, rank, reach: 1 },
            geometry: { type: 'Point', coordinates },
          })),
        ]
      }),
    ],
  }
  featureCache.set(network, collection)
  return collection
}

/**
 * Names appear by rank as the map zooms in: interchanges first, then termini, then shared and
 * branching stations, then every station. Keeps the wide view calm.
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

const byZoom = (
  value: (s: LaneSize & { zoom: number }) => number | ExpressionSpecification,
): ExpressionSpecification =>
  [
    'interpolate',
    ['linear'],
    ['zoom'],
    ...LANE_SCALE.flatMap((s) => [s.zoom, value(s)]),
  ] as ExpressionSpecification

/** Station names on white plates: above the city, the lines and the station symbols. */
export function stationLabelLayers(): LayerSpecification[] {
  const fontSize = (z: number) => (z <= 11 ? 11 : z >= 16 ? 13.5 : 11 + ((z - 11) * 2.5) / 5)
  const radius = (s: LaneSize) => {
    const { inner, stroke } = markSize('interchange', s)
    return inner + stroke
  }
  return [
    {
      id: 'network-walk-label',
      type: 'symbol',
      source: NETWORK_WALKS_SOURCE,
      filter: ['all', ['==', ['geometry-type'], 'Point'], walkFocusFilter],
      minzoom: 14.5,
      layout: WALK_LABEL_LAYOUT,
      paint: { 'text-color': PALETTE.stationLabel },
    },
    {
      id: STATION_LABEL_LAYER,
      type: 'symbol',
      source: NETWORK_STATIONS_SOURCE,
      // Out-of-focus names are filtered out, not faded: faded labels would still take the space.
      filter: ['all', ['has', 'name'], labelFocusFilter],
      minzoom: 10,
      layout: {
        'text-field': byRank(stationNameText(), ''),
        'text-font': ['literal', ['Noto Sans Bold']],
        // A white plate behind the name (stretched to the text), as on a station sign.
        // Same gate as the name: a plate without a name would be an empty white chip.
        'icon-image': byRank(LABEL_PLATE_IMAGE, ''),
        'icon-text-fit': 'both',
        'icon-text-fit-padding': [3, 7, 3, 7],
        'text-size': byZoom((s) => fontSize(s.zoom)),
        'text-variable-anchor': ['left', 'right', 'top', 'bottom', 'top-left', 'bottom-right'],
        // Clear the symbol, the plate with its shadow (7 + 6 px) and the room kept for the symbol.
        'text-radial-offset': byZoom((s) => [
          '/',
          ['+', ['*', ['get', 'reach'], s.spacing], radius(s) + 13],
          fontSize(s.zoom),
        ]),
        'text-justify': 'auto',
        'text-max-width': 8,
        'text-padding': 4,
        'icon-padding': 0,
        'symbol-sort-key': ['get', 'rank'],
      },
      paint: { 'text-color': PALETTE.stationLabel },
    },
    {
      // Interchange symbols are drawn by their own layer, unknown to the placement of names: this
      // keeps their room, so the name of one station never covers the capsule of the next. Being
      // on top, it is placed before any name.
      id: 'network-interchange-room',
      type: 'symbol',
      source: NETWORK_STATIONS_SOURCE,
      filter: ['all', ['==', ['get', 'rank'], 0], labelFocusFilter],
      minzoom: 10,
      layout: {
        'icon-image': SPACER_IMAGE,
        'icon-size': byZoom((s) => [
          '/',
          ['+', ['*', ['get', 'reach'], s.spacing * 1.5], radius(s) * 2 - 2],
          SPACER_PX,
        ]),
        'icon-allow-overlap': true,
        'icon-padding': 0,
      },
    },
  ]
}
