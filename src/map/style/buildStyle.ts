import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl'
import type { Locale } from '@/i18n'
import type { Dimension } from '../camera'
import type { NetworkData } from '@/data/network'
import {
  networkSources,
  specialLineLayers,
  specialStopLayers,
  stationLabelLayers,
  walkLineLayers,
} from './network'
import {
  PREVIEW_LEG,
  EMPTY_ROUTE,
  NO_FOCUS,
  focusState,
  routeLineLayers,
  routeSources,
  routeStopLayers,
  type MapFocus,
  type RouteFeatures,
} from './focus'
import { PALETTE } from './palettes'

/**
 * MetroVLC Explorer basemap, written against the OpenMapTiles schema served by OpenFreeMap.
 * Deliberately sparse: no POI icons, no shields, faint rails. Revision 2.2-R moves it toward the
 * reference render: a white model city with lit roofs and ambient occlusion, natural greens, a
 * luminous sea, and the railway network drawn over everything except the labels that name it.
 */

export const OPENFREEMAP_TILEJSON = 'https://tiles.openfreemap.org/planet'
export const OPENFREEMAP_GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf'
export const BASEMAP_SOURCE = 'openmaptiles'
export const USER_LOCATION_SOURCE = 'user-location'

export const ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> ' +
  '<a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> ' +
  'Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'

export const FONT_REGULAR = ['Noto Sans Regular']
export const FONT_BOLD = ['Noto Sans Bold']
export const FONT_ITALIC = ['Noto Sans Italic']

/** Layers toggled by the 2D/3D switch. */
export const BUILDING_3D_LAYER = 'building-3d'
export const BUILDING_2D_LAYER = 'building-2d'

/**
 * OpenFreeMap's z13 tiles carry almost no buildings (8 features over the centre, against 477 at
 * z14): the city can only stand up from z14. Buildings rise between z14 and z14.4.
 */
export const BUILDING_3D_MINZOOM = 14
export const BUILDING_FULL_ZOOM = 14.4
export const BUILDING_OPACITY = 1

export interface StyleOptions {
  locale: Locale
  dimension: Dimension
  lowPower: boolean
  userLocation?: { lng: number; lat: number; accuracy: number } | null
  /** Railway network, once loaded. */
  network?: NetworkData | null
  /** Selected line or itinerary: what stays at full strength. */
  focus?: MapFocus
  /** Itinerary drawing (legs and stations), if any. */
  route?: RouteFeatures
}

const LOCALE_NAME_FIELD: Record<Locale, string> = {
  es: 'name:es',
  'ca-ES-valencia': 'name:ca',
  en: 'name:en',
}

const LOCAL_NAME: ExpressionSpecification = ['get', 'name']

function placeName(locale: Locale): ExpressionSpecification {
  return ['coalesce', ['get', LOCALE_NAME_FIELD[locale]], ['get', 'name']]
}

const isPolygon: ExpressionSpecification = [
  'match',
  ['geometry-type'],
  ['Polygon', 'MultiPolygon'],
  true,
  false,
]
const isLine: ExpressionSpecification = [
  'match',
  ['geometry-type'],
  ['LineString', 'MultiLineString'],
  true,
  false,
]
const notTunnel: ExpressionSpecification = ['!=', ['get', 'brunnel'], 'tunnel']

function classIn(...classes: string[]): ExpressionSpecification {
  return ['match', ['get', 'class'], classes, true, false]
}

/** Exponential width ramp, in pixels, by zoom. */
function widthRamp(stops: Array<[number, number]>): ExpressionSpecification {
  return ['interpolate', ['exponential', 1.6], ['zoom'], ...stops.flat()] as ExpressionSpecification
}

export function buildStyle(opts: StyleOptions): StyleSpecification {
  const p = PALETTE
  const show3d = opts.dimension === '3d' && !opts.lowPower
  const loc = opts.userLocation
  const net = opts.network ?? null

  const layers: LayerSpecification[] = [
    { id: 'background', type: 'background', paint: { 'background-color': p.ground } },

    // Land cover and land use ------------------------------------------------------------------
    {
      id: 'landcover-farmland',
      type: 'fill',
      source: BASEMAP_SOURCE,
      'source-layer': 'landcover',
      filter: ['==', ['get', 'class'], 'farmland'],
      paint: {
        'fill-color': p.farmland,
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.5, 13, 0.8],
      },
    },
    {
      id: 'landcover-wood',
      type: 'fill',
      source: BASEMAP_SOURCE,
      'source-layer': 'landcover',
      filter: ['==', ['get', 'class'], 'wood'],
      paint: { 'fill-color': p.wood, 'fill-opacity': 0.9 },
    },
    {
      id: 'landcover-wetland',
      type: 'fill',
      source: BASEMAP_SOURCE,
      'source-layer': 'landcover',
      filter: ['==', ['get', 'class'], 'wetland'],
      paint: { 'fill-color': p.wetland },
    },
    {
      id: 'landcover-sand',
      type: 'fill',
      source: BASEMAP_SOURCE,
      'source-layer': 'landcover',
      filter: ['==', ['get', 'class'], 'sand'],
      paint: { 'fill-color': p.sand },
    },
    {
      id: 'landuse-residential',
      type: 'fill',
      source: BASEMAP_SOURCE,
      'source-layer': 'landuse',
      filter: classIn('residential', 'suburb', 'neighbourhood'),
      paint: {
        'fill-color': p.residential,
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.9, 15, 0.4],
      },
    },
    {
      id: 'landuse-industrial',
      type: 'fill',
      source: BASEMAP_SOURCE,
      'source-layer': 'landuse',
      filter: classIn('industrial', 'commercial', 'retail', 'railway', 'garages'),
      paint: { 'fill-color': p.industrial },
    },
    // Parks are the ground of the green; lawns inside them sit a step lighter, woods a step darker.
    {
      id: 'park',
      type: 'fill',
      source: BASEMAP_SOURCE,
      'source-layer': 'park',
      filter: isPolygon,
      paint: { 'fill-color': p.park },
    },
    {
      id: 'landuse-green',
      type: 'fill',
      source: BASEMAP_SOURCE,
      'source-layer': 'landuse',
      filter: classIn('cemetery', 'pitch', 'stadium', 'playground', 'zoo', 'theme_park'),
      paint: { 'fill-color': p.park, 'fill-opacity': 0.75 },
    },
    {
      id: 'landcover-grass',
      type: 'fill',
      source: BASEMAP_SOURCE,
      'source-layer': 'landcover',
      filter: ['==', ['get', 'class'], 'grass'],
      paint: { 'fill-color': p.grass },
    },

    // Water ------------------------------------------------------------------------------------
    {
      id: 'water',
      type: 'fill',
      source: BASEMAP_SOURCE,
      'source-layer': 'water',
      filter: notTunnel,
      paint: { 'fill-color': p.water },
    },
    // A shore line gives the coast, the port basins and the river mouth a drawn edge.
    {
      id: 'water-edge',
      type: 'line',
      source: BASEMAP_SOURCE,
      'source-layer': 'water',
      filter: notTunnel,
      minzoom: 10,
      paint: {
        'line-color': p.waterEdge,
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 14, 1.1, 18, 2],
      },
    },
    {
      id: 'waterway',
      type: 'line',
      source: BASEMAP_SOURCE,
      'source-layer': 'waterway',
      filter: ['all', notTunnel, classIn('river', 'canal', 'stream')],
      minzoom: 10,
      layout: { 'line-cap': 'round' },
      paint: {
        'line-color': p.waterLine,
        'line-width': widthRamp([
          [10, 0.4],
          [16, 2.5],
        ]),
      },
    },

    // Aeroway ----------------------------------------------------------------------------------
    {
      id: 'aeroway-area',
      type: 'fill',
      source: BASEMAP_SOURCE,
      'source-layer': 'aeroway',
      filter: isPolygon,
      minzoom: 11,
      paint: { 'fill-color': p.aeroway },
    },
    {
      id: 'aeroway-runway',
      type: 'line',
      source: BASEMAP_SOURCE,
      'source-layer': 'aeroway',
      filter: ['all', isLine, ['==', ['get', 'class'], 'runway']],
      minzoom: 11,
      paint: {
        'line-color': p.roadMajorCasing,
        'line-width': widthRamp([
          [11, 2],
          [16, 30],
        ]),
      },
    },

    // Roads: casings then fills, minor to major ---------------------------------------------------
    {
      id: 'road-path',
      type: 'line',
      source: BASEMAP_SOURCE,
      'source-layer': 'transportation',
      filter: ['all', isLine, notTunnel, classIn('path', 'pedestrian')],
      minzoom: 15,
      paint: {
        'line-color': p.roadPath,
        'line-width': widthRamp([
          [15, 0.6],
          [18, 2],
        ]),
        'line-dasharray': [2, 1.5],
      },
    },
    {
      id: 'road-minor-casing',
      type: 'line',
      source: BASEMAP_SOURCE,
      'source-layer': 'transportation',
      filter: ['all', isLine, notTunnel, classIn('minor', 'service', 'track')],
      minzoom: 14,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': p.roadMinorCasing,
        'line-width': widthRamp([
          [13.5, 0.8],
          [16, 6],
          [19, 22],
        ]),
      },
    },
    {
      id: 'road-major-casing',
      type: 'line',
      source: BASEMAP_SOURCE,
      'source-layer': 'transportation',
      filter: [
        'all',
        isLine,
        notTunnel,
        classIn('motorway', 'trunk', 'primary', 'secondary', 'tertiary'),
      ],
      minzoom: 7,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': p.roadMajorCasing,
        'line-width': widthRamp([
          [8, 0.6],
          [12, 2],
          [16, 13],
          [19, 40],
        ]),
      },
    },
    {
      id: 'road-minor',
      type: 'line',
      source: BASEMAP_SOURCE,
      'source-layer': 'transportation',
      filter: ['all', isLine, notTunnel, classIn('minor', 'service', 'track')],
      minzoom: 14,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': p.roadMinor,
        'line-width': widthRamp([
          [13.5, 0.3],
          [16, 4.5],
          [19, 19],
        ]),
      },
    },
    {
      id: 'road-major',
      type: 'line',
      source: BASEMAP_SOURCE,
      'source-layer': 'transportation',
      filter: [
        'all',
        isLine,
        notTunnel,
        classIn('motorway', 'trunk', 'primary', 'secondary', 'tertiary'),
      ],
      minzoom: 7,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': p.roadMajor,
        'line-width': widthRamp([
          [8, 0.3],
          [12, 1.2],
          [16, 10],
          [19, 36],
        ]),
      },
    },
    // Existing heavy-rail tracks stay a hairline: the Metrovalencia network will own colour.
    {
      id: 'rail',
      type: 'line',
      source: BASEMAP_SOURCE,
      'source-layer': 'transportation',
      filter: ['all', isLine, notTunnel, classIn('rail', 'transit')],
      minzoom: 11,
      paint: {
        'line-color': p.rail,
        'line-width': widthRamp([
          [11, 0.5],
          [17, 1.6],
        ]),
      },
    },

    // Municipal boundaries make the metropolitan area legible.
    {
      id: 'boundary-municipal',
      type: 'line',
      source: BASEMAP_SOURCE,
      'source-layer': 'boundary',
      filter: ['all', ['==', ['get', 'admin_level'], 8], ['!=', ['get', 'maritime'], 1]],
      minzoom: 9.5,
      maxzoom: 15,
      paint: {
        'line-color': p.boundary,
        'line-width': ['interpolate', ['linear'], ['zoom'], 9.5, 0.5, 14, 1],
        'line-dasharray': [3, 2.5],
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 9.5, 0.6, 13, 0.45, 15, 0],
      },
    },

    // Buildings ----------------------------------------------------------------------------------
    {
      id: BUILDING_2D_LAYER,
      type: 'fill',
      source: BASEMAP_SOURCE,
      'source-layer': 'building',
      minzoom: 13,
      layout: { visibility: show3d ? 'none' : 'visible' },
      paint: {
        'fill-color': p.building2d,
        'fill-outline-color': p.buildingOutline,
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 1],
      },
    },
    {
      id: BUILDING_3D_LAYER,
      type: 'fill-extrusion',
      source: BASEMAP_SOURCE,
      'source-layer': 'building',
      minzoom: BUILDING_3D_MINZOOM,
      filter: ['!', ['has', 'hide_3d']],
      layout: { visibility: show3d ? 'visible' : 'none' },
      paint: {
        // Near-white blocks; taller ones a touch brighter. The light, not the colour, gives depth.
        'fill-extrusion-color': [
          'interpolate',
          ['linear'],
          ['coalesce', ['get', 'render_height'], 0],
          0,
          p.buildingLow,
          60,
          p.buildingHigh,
        ],
        // Buildings rise out of the ground between z14 and z14.4 instead of popping in.
        'fill-extrusion-height': [
          'interpolate',
          ['linear'],
          ['zoom'],
          BUILDING_3D_MINZOOM,
          0,
          BUILDING_FULL_ZOOM,
          ['coalesce', ['get', 'render_height'], 6],
        ],
        'fill-extrusion-base': [
          'interpolate',
          ['linear'],
          ['zoom'],
          BUILDING_3D_MINZOOM,
          0,
          BUILDING_FULL_ZOOM,
          ['coalesce', ['get', 'render_min_height'], 0],
        ],
        'fill-extrusion-opacity': show3d ? BUILDING_OPACITY : 0,
        // MapLibre 6.22 lights roofs fully and shades walls by orientation; the vertical gradient
        // darkens wall bases (its stand-in for ambient occlusion, which this runtime lacks).
        'fill-extrusion-vertical-gradient': true,
      },
    },

    // Labels --------------------------------------------------------------------------------------
    {
      id: 'label-water',
      type: 'symbol',
      source: BASEMAP_SOURCE,
      'source-layer': 'water_name',
      // Sea and bay names only; lakes get their own layer limited to regional zooms.
      filter: [
        'all',
        ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false],
        classIn('ocean', 'sea', 'bay'),
      ],
      layout: {
        'text-field': placeName(opts.locale),
        'text-font': FONT_ITALIC,
        'text-size': ['interpolate', ['linear'], ['zoom'], 8, 11, 14, 14],
        'text-letter-spacing': 0.12,
        'text-max-width': 8,
      },
      paint: { 'text-color': p.waterLabel, 'text-halo-color': p.labelHalo, 'text-halo-width': 1.2 },
    },
    {
      // The Albufera reads at regional zooms; small urban ponds never get a label.
      id: 'label-lake',
      type: 'symbol',
      source: BASEMAP_SOURCE,
      'source-layer': 'water_name',
      filter: [
        'all',
        ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false],
        classIn('lake'),
      ],
      maxzoom: 12.5,
      layout: {
        'text-field': placeName(opts.locale),
        'text-font': FONT_ITALIC,
        'text-size': 12,
        'text-letter-spacing': 0.08,
        'text-max-width': 8,
      },
      paint: { 'text-color': p.waterLabel, 'text-halo-color': p.labelHalo, 'text-halo-width': 1.2 },
    },
    {
      id: 'label-water-line',
      type: 'symbol',
      source: BASEMAP_SOURCE,
      'source-layer': 'water_name',
      filter: isLine,
      layout: {
        'symbol-placement': 'line',
        'text-field': placeName(opts.locale),
        'text-font': FONT_ITALIC,
        'text-size': 12,
        'text-letter-spacing': 0.12,
      },
      paint: { 'text-color': p.waterLabel, 'text-halo-color': p.labelHalo, 'text-halo-width': 1.2 },
    },
    {
      id: 'label-road-major',
      type: 'symbol',
      source: BASEMAP_SOURCE,
      'source-layer': 'transportation_name',
      filter: classIn('motorway', 'trunk', 'primary', 'secondary'),
      minzoom: 13.5,
      layout: {
        'symbol-placement': 'line',
        'text-field': LOCAL_NAME,
        'text-font': FONT_REGULAR,
        'text-size': ['interpolate', ['linear'], ['zoom'], 13.5, 10.5, 17, 13],
        'text-max-angle': 30,
      },
      paint: { 'text-color': p.labelRoad, 'text-halo-color': p.labelHalo, 'text-halo-width': 1.4 },
    },
    {
      id: 'label-road-minor',
      type: 'symbol',
      source: BASEMAP_SOURCE,
      'source-layer': 'transportation_name',
      filter: classIn('tertiary', 'minor'),
      minzoom: 15.5,
      layout: {
        'symbol-placement': 'line',
        'text-field': LOCAL_NAME,
        'text-font': FONT_REGULAR,
        'text-size': ['interpolate', ['linear'], ['zoom'], 15.5, 10, 18, 12.5],
        'text-max-angle': 30,
      },
      paint: { 'text-color': p.labelRoad, 'text-halo-color': p.labelHalo, 'text-halo-width': 1.4 },
    },

    // The railway lines go here, over the city (3D buildings included) and over street names: the
    // network has priority. MapEngine inserts them (src/map/rail) right before the itinerary.
    ...(net ? specialLineLayers() : []),
    ...(net ? walkLineLayers() : []),
    ...(net ? routeLineLayers() : []),

    {
      // Landmarks only (museums, attractions, stadiums, monuments), so the city stays readable.
      id: 'label-landmark',
      type: 'symbol',
      source: BASEMAP_SOURCE,
      'source-layer': 'poi',
      filter: [
        'all',
        classIn('attraction', 'museum', 'stadium', 'castle', 'monument'),
        ['<=', ['get', 'rank'], 3],
      ],
      minzoom: 14.8,
      layout: {
        'text-field': placeName(opts.locale),
        'text-font': FONT_ITALIC,
        'text-size': ['interpolate', ['linear'], ['zoom'], 14, 11.5, 17, 13.5],
        'text-max-width': 9,
        'text-padding': 6,
        'symbol-sort-key': ['get', 'rank'],
      },
      paint: { 'text-color': p.labelPoi, 'text-halo-color': p.labelHalo, 'text-halo-width': 1.4 },
    },
    {
      id: 'label-neighbourhood',
      type: 'symbol',
      source: BASEMAP_SOURCE,
      'source-layer': 'place',
      filter: classIn('suburb', 'quarter'),
      minzoom: 11.5,
      maxzoom: 16,
      layout: {
        'text-field': placeName(opts.locale),
        'text-font': FONT_REGULAR,
        'text-size': ['interpolate', ['linear'], ['zoom'], 12, 12, 15, 16],
        'text-max-width': 7,
        'text-padding': 8,
      },
      paint: {
        'text-color': p.labelDistrict,
        'text-halo-color': p.labelHalo,
        'text-halo-width': 1.6,
      },
    },
    {
      id: 'label-village',
      type: 'symbol',
      source: BASEMAP_SOURCE,
      'source-layer': 'place',
      filter: classIn('village', 'hamlet'),
      minzoom: 10.5,
      layout: {
        'text-field': placeName(opts.locale),
        'text-font': FONT_REGULAR,
        'text-size': ['interpolate', ['linear'], ['zoom'], 10.5, 11, 14, 13],
        'text-max-width': 8,
      },
      paint: { 'text-color': p.labelPlace, 'text-halo-color': p.labelHalo, 'text-halo-width': 1.5 },
    },
    {
      id: 'label-town',
      type: 'symbol',
      source: BASEMAP_SOURCE,
      'source-layer': 'place',
      filter: classIn('town'),
      minzoom: 8.5,
      maxzoom: 15,
      layout: {
        'text-field': placeName(opts.locale),
        'text-font': FONT_REGULAR,
        'text-size': ['interpolate', ['linear'], ['zoom'], 8.5, 11, 13, 15],
        'text-max-width': 8,
      },
      paint: { 'text-color': p.labelPlace, 'text-halo-color': p.labelHalo, 'text-halo-width': 1.5 },
    },
    {
      id: 'label-city',
      type: 'symbol',
      source: BASEMAP_SOURCE,
      'source-layer': 'place',
      filter: classIn('city'),
      maxzoom: 13.5,
      layout: {
        'text-field': placeName(opts.locale),
        'text-font': FONT_BOLD,
        'text-size': ['interpolate', ['linear'], ['zoom'], 8, 14, 12, 21],
        // Spaced capitals: the city name is a title over the model, not a label on a street.
        'text-transform': 'uppercase',
        'text-letter-spacing': ['interpolate', ['linear'], ['zoom'], 8, 0.08, 12, 0.32],
      },
      paint: { 'text-color': p.labelPlace, 'text-halo-color': p.labelHalo, 'text-halo-width': 1.8 },
    },

    // Station symbols (MapEngine inserts them before these layers) and names sit above the city and
    // the basemap labels; names win placement because MapLibre places the last layers first.
    ...(net ? specialStopLayers() : []),
    ...(net ? stationLabelLayers() : []),
    ...(net ? routeStopLayers() : []),

    // User location (only drawn after an explicit request) -----------------------------------------
    {
      id: 'user-location-accuracy',
      type: 'circle',
      source: USER_LOCATION_SOURCE,
      paint: {
        'circle-color': p.userLocationHalo,
        'circle-pitch-alignment': 'map',
        // Accuracy (m) to pixels: ~0.0144 m/px at z22 and latitude 39.5°, halved per zoom level.
        'circle-radius': [
          'interpolate',
          ['exponential', 2],
          ['zoom'],
          0,
          0,
          22,
          ['/', ['get', 'accuracy'], 0.0144],
        ],
      },
    },
    {
      id: 'user-location-dot',
      type: 'circle',
      source: USER_LOCATION_SOURCE,
      paint: {
        'circle-color': p.userLocation,
        'circle-radius': 6,
        'circle-stroke-color': p.labelHalo,
        'circle-stroke-width': 2.5,
      },
    },
  ]

  return {
    version: 8,
    name: 'MetroVLC Explorer',
    glyphs: OPENFREEMAP_GLYPHS,
    sources: {
      [BASEMAP_SOURCE]: { type: 'vector', url: OPENFREEMAP_TILEJSON, attribution: ATTRIBUTION },
      ...(opts.network ? networkSources(opts.network) : {}),
      ...(opts.network ? routeSources(opts.route ?? EMPTY_ROUTE) : {}),
      [USER_LOCATION_SOURCE]: {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: loc
            ? [
                {
                  type: 'Feature',
                  properties: { accuracy: loc.accuracy },
                  geometry: { type: 'Point', coordinates: [loc.lng, loc.lat] },
                },
              ]
            : [],
        },
      },
    },
    light: {
      anchor: 'map',
      position: [1.5, 215, 52],
      color: p.lightColor,
      intensity: p.lightIntensity,
    },
    sky: {
      'sky-color': p.sky,
      'horizon-color': p.horizon,
      'fog-color': p.fog,
      'sky-horizon-blend': 0.6,
      'horizon-fog-blend': 0.7,
      'fog-ground-blend': 0.85,
      'atmosphere-blend': 0,
    },
    // Focus lives in the global state, so changing it is a paint update, not a style rebuild.
    state: {
      ...Object.fromEntries(
        Object.entries(focusState(opts.focus ?? NO_FOCUS)).map(([k, v]) => [k, { default: v }]),
      ),
      [PREVIEW_LEG]: { default: -1 },
    },
    transition: { duration: 300, delay: 0 },
    layers,
  }
}
