import type {
  ExpressionSpecification,
  FilterSpecification,
  LayerSpecification,
  SourceSpecification,
} from 'maplibre-gl'
import type { MapPalette, ThemeName } from './palettes'
import { LANE_SCALE, labelPlateName } from './network'

/**
 * Focus (selected line, itinerary) and selection layers (delivery A/B).
 *
 * Dimming the rest of the network is a global-state change read by paint expressions: MapLibre
 * re-evaluates paint values without rebuilding the network (no setData, no style rebuild). The
 * itinerary has its own small source, replaced once per calculation.
 */

/** Global-state keys. Each holds '' (no focus) or a comma-wrapped list: ',L3,L9,'. */
export const FOCUS_LINES = 'mvlcLines'
export const FOCUS_NODES = 'mvlcNodes'
export const FOCUS_LABELS = 'mvlcLabels'

export const ROUTE_SOURCE = 'mvlc-route'
export const SELECTED_SOURCE = 'mvlc-selected'

/** Opacity of what is out of focus. */
export const DIM = { lane: 0.16, node: 0.28 }

export interface MapFocus {
  /** Lines drawn at full strength; null = all, [] = none (itinerary mode). */
  lines: string[] | null
  /** Station nodes at full strength; null = all. */
  nodes: string[] | null
  /** Station names that may show; null = all. */
  labels: string[] | null
}

export const NO_FOCUS: MapFocus = { lines: null, nodes: null, labels: null }

const encode = (ids: string[] | null) => (ids === null ? '' : `,${ids.join(',')},`)

export function focusState(focus: MapFocus): Record<string, string> {
  return {
    [FOCUS_LINES]: encode(focus.lines),
    [FOCUS_NODES]: encode(focus.nodes),
    [FOCUS_LABELS]: encode(focus.labels),
  }
}

/** True when the feature's `prop` is in the focus list held by `key` (or there is no focus). */
export function inFocus(key: string, prop: string): ExpressionSpecification {
  return [
    'any',
    ['==', ['global-state', key], ''],
    ['in', ['concat', ',', ['to-string', ['get', prop]], ','], ['global-state', key]],
  ] as unknown as ExpressionSpecification
}

export function focusOpacity(key: string, prop: string, dim: number): ExpressionSpecification {
  return ['case', inFocus(key, prop), 1, dim] as unknown as ExpressionSpecification
}

export const labelFocusFilter: ExpressionSpecification = inFocus(FOCUS_LABELS, 'station')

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

export type RouteFeatures = GeoJSON.FeatureCollection<
  GeoJSON.LineString | GeoJSON.Point,
  RouteLegProperties | RouteStopProperties
>

export const EMPTY_ROUTE: RouteFeatures = { type: 'FeatureCollection', features: [] }

export function focusSources(
  route: RouteFeatures,
  selected: [number, number] | null,
): Record<string, SourceSpecification> {
  return {
    [ROUTE_SOURCE]: { type: 'geojson', data: route },
    [SELECTED_SOURCE]: {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: selected
          ? [
              {
                type: 'Feature',
                properties: {},
                geometry: { type: 'Point', coordinates: selected },
              },
            ]
          : [],
      },
    },
  }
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

/** Itinerary lines: over the dimmed lanes, under every station marker. */
export function routeLineLayers(palette: MapPalette): LayerSpecification[] {
  const width = (s: (typeof LANE_SCALE)[number]) => s.width * ROUTE_WIDTH
  return [
    {
      id: 'route-casing',
      type: 'line',
      source: ROUTE_SOURCE,
      filter: isLeg,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': palette.laneHalo,
        'line-width': byZoom((s) => width(s) + 2 * s.halo + 1),
      },
    },
    {
      id: 'route-contour',
      type: 'line',
      source: ROUTE_SOURCE,
      filter: isLeg,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ['get', 'contour'], 'line-width': byZoom(width) },
    },
    {
      id: 'route-line',
      type: 'line',
      source: ROUTE_SOURCE,
      filter: isLeg,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ['get', 'color'], 'line-width': byZoom((s) => width(s) * 0.78) },
    },
  ]
}

/** Selected station: a soft ink ring under its node. */
export function selectedLayers(palette: MapPalette): LayerSpecification[] {
  return [
    {
      id: 'selected-station-halo',
      type: 'circle',
      source: SELECTED_SOURCE,
      paint: {
        'circle-color': palette.stationStroke,
        'circle-opacity': 0.12,
        'circle-radius': byZoom((s) => s.spacing * 2.6),
        'circle-stroke-color': palette.stationStroke,
        'circle-stroke-width': 1.5,
        'circle-stroke-opacity': 0.55,
        'circle-pitch-alignment': 'map',
      },
    },
  ]
}

/** Itinerary stations: above every network node; names of origin, transfers and destination. */
export function routeStopLayers(palette: MapPalette, theme: ThemeName): LayerSpecification[] {
  const r = (s: (typeof LANE_SCALE)[number]) => s.spacing * 0.62
  return [
    {
      id: 'route-stop',
      type: 'circle',
      source: ROUTE_SOURCE,
      filter: kindIs('stop'),
      paint: {
        'circle-color': palette.stationFill,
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
          palette.stationStroke,
          palette.stationFill,
        ],
        'circle-radius': byZoom((s) => r(s) * 1.75),
        'circle-stroke-color': [
          'match',
          ['get', 'kind'],
          'destination',
          palette.stationFill,
          palette.stationStroke,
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
          palette.stationFill,
          palette.stationStroke,
        ],
        'circle-radius': byZoom((s) => Math.max(1.6, r(s) * 0.55)),
      },
    },
    {
      id: 'route-label',
      type: 'symbol',
      source: ROUTE_SOURCE,
      filter: kindIs('origin', 'destination', 'transfer'),
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['literal', ['Noto Sans Bold']],
        'text-size': ['interpolate', ['linear'], ['zoom'], 10, 12, 16, 14.5],
        'icon-image': labelPlateName(theme),
        'icon-text-fit': 'both',
        'icon-text-fit-padding': [3, 7, 3, 7],
        'text-variable-anchor': ['left', 'right', 'top', 'bottom'],
        'text-radial-offset': 1.45,
        'text-justify': 'auto',
        'text-max-width': 9,
        'text-allow-overlap': false,
        'symbol-sort-key': ['match', ['get', 'kind'], 'origin', 0, 'destination', 1, 2],
      },
      paint: { 'text-color': palette.stationLabel },
    },
  ]
}

export const ROUTE_INTERACTIVE_LAYERS = ['route-key-stop', 'route-stop', 'route-line']
