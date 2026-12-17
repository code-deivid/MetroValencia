import type { SymbolLayerSpecification } from 'maplibre-gl'
import { WALK_PLATE_IMAGE } from '../walkPlate'

/**
 * Sign on a walking connection: a pedestrian and the minutes on foot, on the same white plate as
 * the station names. It stands on one point halfway along: placed on the line itself, MapLibre would
 * repeat it in every tile and drop it where the passage bends. Used by the network and by the itinerary.
 */
export const WALK_LABEL_LAYOUT: NonNullable<SymbolLayerSpecification['layout']> = {
  'text-field': ['concat', '≈ ', ['to-string', ['get', 'minutes']], ' min'],
  'text-font': ['literal', ['Noto Sans Bold']],
  'text-size': ['interpolate', ['linear'], ['zoom'], 13, 11, 16, 13],
  'icon-image': WALK_PLATE_IMAGE,
  'icon-text-fit': 'both',
  'icon-text-fit-padding': [3, 7, 3, 3],
}
