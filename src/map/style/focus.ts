import type {
  ExpressionSpecification,
  FilterSpecification,
  LayerSpecification,
  SourceSpecification,
} from 'maplibre-gl'
import { LABEL_PLATE_IMAGE } from '../labelPlate'
import { stationNameText } from '../landmarkImage'
import { WALK_LABEL_LAYOUT } from './walkLabel'
import { LANE_SCALE } from '../rail/scale'
import { PALETTE } from './palettes'

/**
 * Focus (selected line, itinerary) and itinerary layers.
 *
 * Lines and station symbols are dimmed by their own layers (src/map/rail/scene.ts). Names are
 * filtered through the global state: MapLibre places them again without rebuilding the style. The
 * itinerary has its own small source, replaced once per calculation.
 */

/** Global-state key: '' (no focus) or a comma-wrapped list of stations: ',S3,S9,'. */
export const FOCUS_LABELS = 'mvlcLabels'
/** Same, for the walking connections. */
export const FOCUS_WALKS = 'mvlcWalks'

export const ROUTE_SOURCE = 'mvlc-route'
/** Global state: the itinerary leg the route preview is on (-1: no preview, every leg full). */
export const PREVIEW_LEG = 'mvlcPreviewLeg'

/** The legs the preview is not on step back, so the stage being shown reads at once. */
const previewOpacity = [
  'case',
  [
    'any',
    ['<', ['global-state', PREVIEW_LEG], 0],
    ['==', ['get', 'index'], ['global-state', PREVIEW_LEG]],
  ],
  1,
  0.3,
] as unknown as ExpressionSpecification

/** Strength of what is out of focus. */
export const DIM = { lane: 0.16, node: 0.28 }

export interface MapFocus {
  /** Lines drawn at full strength; null = all, [] = none (itinerary mode). */
  lines: string[] | null
  /** Station nodes at full strength; null = all. */
  nodes: string[] | null
  /** Station names that may show; null = all. */
  labels: string[] | null
  /** Walking connections that may show; null = all. */
  walks: string[] | null
  /** Stations drawn by the itinerary itself: their network symbol is left out. */
  hidden: string[]
}

export const NO_FOCUS: MapFocus = {
  lines: null,
  nodes: null,
  labels: null,
  walks: null,
  hidden: [],
}

const encode = (ids: string[] | null) => (ids === null ? '' : `,${ids.join(',')},`)

export function focusState(focus: MapFocus): Record<string, string> {
  return { [FOCUS_LABELS]: encode(focus.labels), [FOCUS_WALKS]: encode(focus.walks) }
}

/** True when the feature's `prop` is in the focus list held by `key` (or there is no focus). */
export function inFocus(key: string, prop: string): ExpressionSpecification {
  return [
    'any',
    ['==', ['global-state', key], ''],
    ['in', ['concat', ',', ['to-string', ['get', prop]], ','], ['global-state', key]],
  ] as unknown as ExpressionSpecification
}

export const labelFocusFilter: ExpressionSpecification = inFocus(FOCUS_LABELS, 'station')
export const walkFocusFilter: ExpressionSpecification = inFocus(FOCUS_WALKS, 'id')

// Itinerary ---------------------------------------------------------------------------------------

export type RouteStopKind = 'origin' | 'destination' | 'transfer' | 'stop'

export interface RouteLegProperties {
  kind: 'leg'
  line: string
  color: string
  contour: string
  index: number
  /** Metres from the start of the leg to each vertex are not stored: chevrons use their own data. */
  length: number
}

export interface RouteStopProperties {
  kind: RouteStopKind
  station: string
  name: string
  color: string
}

/** Between the two platforms of a transfer, when they are on separate tracks. */
export interface RouteLinkProperties {
  kind: 'link'
}

/** On foot between two stations. The dashes are drawn, and moved, by the chevron layer. */
export interface RouteWalkProperties {
  kind: 'walk'
  /** Index of the journey leg, as for rides. */
  index: number
}

/** Sign with the minutes on foot, halfway along the walk. */
export interface RouteWalkSignProperties {
  kind: 'walk-sign'
  minutes: number
}

export type RouteFeatures = GeoJSON.FeatureCollection<
  GeoJSON.LineString | GeoJSON.Point,
  | RouteLegProperties
  | RouteStopProperties
  | RouteLinkProperties
  | RouteWalkProperties
  | RouteWalkSignProperties
>

export const EMPTY_ROUTE: RouteFeatures = { type: 'FeatureCollection', features: [] }

export function routeSources(route: RouteFeatures): Record<string, SourceSpecification> {
  return { [ROUTE_SOURCE]: { type: 'geojson', data: route } }
}

const byZoom = (value: (s: (typeof LANE_SCALE)[number]) => number) =>
  [
    'interpolate',
    ['linear'],
    ['zoom'],
    ...LANE_SCALE.flatMap((s) => [s.zoom, value(s)]),
  ] as ExpressionSpecification

const isLeg: FilterSpecification = ['==', ['get', 'kind'], 'leg']
const kindIs = (...kinds: RouteStopKind[]): FilterSpecification =>
  ['match', ['get', 'kind'], kinds, true, false] as unknown as FilterSpecification

/** Route width: wider than a lane, so the itinerary reads as one thick line over the dimmed network. */
export const ROUTE_WIDTH = 1.55

/** Width of a walking connection: about a third of the itinerary's lines. */
export const walkWidth = (s: { width: number }) => s.width * ROUTE_WIDTH * 0.36

/** Itinerary lines: over the dimmed lanes, under every station marker. */
export function routeLineLayers(): LayerSpecification[] {
  const width = (s: (typeof LANE_SCALE)[number]) => s.width * ROUTE_WIDTH
  return [
    {
      // A light bed for the walking dashes: thin, so it never reads as one more line.
      id: 'route-walk-casing',
      type: 'line',
      source: ROUTE_SOURCE,
      filter: ['==', ['get', 'kind'], 'walk'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': PALETTE.laneHalo,
        'line-width': byZoom((s) => walkWidth(s) + 2 * s.halo + 1),
        'line-opacity': previewOpacity,
      },
    },
    {
      id: 'route-casing',
      type: 'line',
      source: ROUTE_SOURCE,
      filter: isLeg,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': PALETTE.laneHalo,
        'line-width': byZoom((s) => width(s) + 2 * s.halo + 1),
        'line-opacity': previewOpacity,
      },
    },
    {
      id: 'route-contour',
      type: 'line',
      source: ROUTE_SOURCE,
      filter: isLeg,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'contour'],
        'line-width': byZoom(width),
        'line-opacity': previewOpacity,
      },
    },
    {
      id: 'route-line',
      type: 'line',
      source: ROUTE_SOURCE,
      filter: isLeg,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': byZoom((s) => width(s) * 0.78),
        'line-opacity': previewOpacity,
      },
    },
  ]
}

/** Itinerary stations: above every network node; names of origin, transfers and destination. */
export function routeStopLayers(): LayerSpecification[] {
  const r = (s: (typeof LANE_SCALE)[number]) => s.spacing * 0.62
  const link = (id: string, color: string, width: (s: (typeof LANE_SCALE)[number]) => number) =>
    ({
      id,
      type: 'line',
      source: ROUTE_SOURCE,
      filter: ['==', ['get', 'kind'], 'link'],
      layout: { 'line-cap': 'round' },
      paint: { 'line-color': color, 'line-width': byZoom(width) },
    }) satisfies LayerSpecification
  return [
    // The walk between the platforms of a transfer: the same capsule as an interchange.
    link('route-link', PALETTE.stationStroke, (s) => s.spacing * 1.9),
    link('route-link-core', PALETTE.stationFill, (s) => s.spacing * 1.25),
    {
      id: 'route-stop',
      type: 'circle',
      source: ROUTE_SOURCE,
      filter: kindIs('stop'),
      paint: {
        'circle-color': PALETTE.stationFill,
        'circle-radius': byZoom(r),
        'circle-stroke-color': ['get', 'color'],
        'circle-stroke-width': byZoom((s) => Math.max(1.2, s.spacing * 0.22)),
      },
    },
    {
      id: 'route-key-stop',
      type: 'circle',
      source: ROUTE_SOURCE,
      filter: kindIs('origin', 'destination', 'transfer'),
      paint: {
        // Origin: white with a heavy ink ring. Destination: solid ink with a white ring.
        // Transfer: white with an ink ring, like an interchange on the map.
        'circle-color': [
          'match',
          ['get', 'kind'],
          'destination',
          PALETTE.stationStroke,
          PALETTE.stationFill,
        ],
        'circle-radius': byZoom((s) => r(s) * 1.75),
        'circle-stroke-color': [
          'match',
          ['get', 'kind'],
          'destination',
          PALETTE.stationFill,
          PALETTE.stationStroke,
        ],
        'circle-stroke-width': byZoom((s) => Math.max(2, s.spacing * 0.34)),
      },
    },
    {
      id: 'route-key-stop-core',
      type: 'circle',
      source: ROUTE_SOURCE,
      filter: kindIs('origin', 'destination'),
      paint: {
        'circle-color': [
          'match',
          ['get', 'kind'],
          'destination',
          PALETTE.stationFill,
          PALETTE.stationStroke,
        ],
        'circle-radius': byZoom((s) => Math.max(1.6, r(s) * 0.55)),
      },
    },
    {
      id: 'route-walk-label',
      type: 'symbol',
      source: ROUTE_SOURCE,
      // On the phone's overview the walk is shorter than its own sign.
      minzoom: 13.5,
      filter: ['==', ['get', 'kind'], 'walk-sign'],
      layout: {
        ...WALK_LABEL_LAYOUT,
        // The time of the walk matters more than any other name around it.
        'icon-allow-overlap': true,
        'text-allow-overlap': true,
      },
      paint: { 'text-color': PALETTE.stationLabel },
    },
    {
      id: 'route-label',
      type: 'symbol',
      source: ROUTE_SOURCE,
      filter: kindIs('origin', 'destination', 'transfer'),
      layout: {
        'text-field': stationNameText(),
        'text-font': ['literal', ['Noto Sans Bold']],
        'text-size': ['interpolate', ['linear'], ['zoom'], 10, 12, 16, 14.5],
        'icon-image': LABEL_PLATE_IMAGE,
        'icon-text-fit': 'both',
        'icon-text-fit-padding': [3, 7, 3, 7],
        'text-variable-anchor': ['left', 'right', 'top', 'bottom'],
        'text-radial-offset': 1.45,
        'text-justify': 'auto',
        'text-max-width': 9,
        'text-allow-overlap': false,
        'symbol-sort-key': ['match', ['get', 'kind'], 'origin', 0, 'destination', 1, 2],
      },
      paint: { 'text-color': PALETTE.stationLabel },
    },
  ]
}
