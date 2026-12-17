import { describe, expect, it } from 'vitest'
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec'
import {
  BUILDING_2D_LAYER,
  BUILDING_3D_LAYER,
  buildStyle,
  type StyleOptions,
} from '@/map/style/buildStyle'
import { PALETTE } from '@/map/style/palettes'
import { lineColours, stationFeatures, STATION_LABEL_LAYER } from '@/map/style/network'
import { LANE_SCALE, MODE_WIDTH, lineWidth } from '@/map/rail/scale'
import { stationRank } from '@/map/rail/marks'
import { contrast } from '@/map/style/color'
import { sampleNetwork } from './fixtures/network'

const base: StyleOptions = { locale: 'es', dimension: '3d', lowPower: false }

function layer(style: ReturnType<typeof buildStyle>, id: string) {
  const found = style.layers.find((l) => l.id === id)
  if (!found) throw new Error(`missing layer ${id}`)
  return found
}

describe('buildStyle', () => {
  it.each(['3d', '2d'] as const)('produces a valid MapLibre style (%s)', (dimension) => {
    const errors = validateStyleMin(buildStyle({ ...base, dimension }))
    expect(errors.map((e) => e.message)).toEqual([])
  })

  it('shows 3D buildings only in 3D mode', () => {
    const s3 = buildStyle(base)
    const s2 = buildStyle({ ...base, dimension: '2d' })
    expect(layer(s3, BUILDING_3D_LAYER).layout?.visibility).toBe('visible')
    expect(layer(s3, BUILDING_2D_LAYER).layout?.visibility).toBe('none')
    expect(layer(s2, BUILDING_3D_LAYER).layout?.visibility).toBe('none')
    expect(layer(s2, BUILDING_2D_LAYER).layout?.visibility).toBe('visible')
  })

  it('never extrudes buildings in low-power mode', () => {
    const style = buildStyle({ ...base, lowPower: true })
    expect(layer(style, BUILDING_3D_LAYER).layout?.visibility).toBe('none')
  })

  it('labels places in the interface language with a local-name fallback', () => {
    const style = buildStyle({ ...base, locale: 'ca-ES-valencia' })
    expect(JSON.stringify(layer(style, 'label-city').layout)).toContain('name:ca')
    expect(JSON.stringify(layer(style, 'label-road-major').layout)).not.toContain('name:ca')
  })

  it('credits OpenFreeMap, OpenMapTiles and OpenStreetMap on the basemap source', () => {
    const source = buildStyle(base).sources.openmaptiles
    expect(source && 'attribution' in source ? source.attribution : '').toMatch(
      /OpenFreeMap[\s\S]*OpenMapTiles[\s\S]*OpenStreetMap/,
    )
  })

  it('only draws the user location after one is provided', () => {
    const empty = buildStyle(base).sources['user-location']
    const located = buildStyle({ ...base, userLocation: { lng: -0.37, lat: 39.47, accuracy: 20 } })
      .sources['user-location']
    expect(empty && 'data' in empty ? empty.data : null).toMatchObject({ features: [] })
    expect(located && 'data' in located ? located.data : null).toMatchObject({
      features: [{ geometry: { coordinates: [-0.37, 39.47] } }],
    })
  })

  describe('railway network', () => {
    const network = sampleNetwork()
    const ids = (style: ReturnType<typeof buildStyle>) => style.layers.map((l) => l.id)

    it.each(['3d', '2d'] as const)('stays a valid style with the network (%s)', (dimension) => {
      const errors = validateStyleMin(buildStyle({ ...base, dimension, network }))
      expect(errors.map((e) => e.message)).toEqual([])
    })

    it('keeps station names over the city and the itinerary lines', () => {
      const order = ids(buildStyle({ ...base, network }))
      const at = (id: string) => order.indexOf(id)
      expect(at(STATION_LABEL_LAYER)).toBeGreaterThan(at('label-city'))
      expect(at('route-line')).toBeGreaterThan(at(BUILDING_3D_LAYER))
      expect(at('route-line')).toBeGreaterThan(at('label-road-minor'))
      expect(at(STATION_LABEL_LAYER)).toBeGreaterThan(at('route-line'))
    })

    it('dashes only the walking connections, in a neutral ink and thinner than any line', () => {
      const dashed = buildStyle({ ...base, network })
        .layers.filter((l) => /^(network|route)-/.test(l.id))
        .filter((l) => 'line-dasharray' in (l.paint ?? {}))
      expect(dashed.map((l) => l.id)).toEqual(['network-walk'])
      expect(dashed[0]!.paint).toMatchObject({ 'line-color': PALETTE.walk })
      // Under the itinerary, and only close enough to tell both stations apart.
      const ids = buildStyle({ ...base, network }).layers.map((l) => l.id)
      expect(ids.indexOf('network-walk')).toBeLessThan(ids.indexOf('route-casing'))
      expect(dashed[0]!.minzoom).toBeGreaterThanOrEqual(13)
    })

    it('only uses extrusion properties the MapLibre runtime implements', () => {
      // The standalone style-spec package declares roof colours and ambient occlusion that
      // maplibre-gl 6.22 does not implement; using them makes the runtime reject the style.
      const paint = layer(buildStyle({ ...base, network }), BUILDING_3D_LAYER).paint as Record<
        string,
        unknown
      >
      expect(Object.keys(paint).filter((k) => /roof|ambient-occlusion/.test(k))).toEqual([])
    })

    it('adds nothing until the network is loaded', () => {
      expect(ids(buildStyle(base)).some((id) => id.startsWith('network-'))).toBe(false)
    })

    it('keeps lane spacing wider than the lane, so parallel lanes never overlap', () => {
      for (const s of LANE_SCALE) {
        expect(s.spacing).toBeGreaterThan(s.width)
        // The halo fills the gap between neighbouring lanes.
        expect(2 * s.halo).toBeGreaterThanOrEqual(s.spacing - s.width)
        // Metro is clearly thicker than tram, and still fits its lane.
        expect(lineWidth(s, 'metro')).toBeLessThan(s.spacing)
        expect(lineWidth(s, 'tram') / lineWidth(s, 'metro')).toBeLessThan(0.75)
      }
      expect(MODE_WIDTH.tram).toBeGreaterThan(0.6)
    })

    it('gives every line a contour with at least 3:1 against the ground', () => {
      for (const hex of ['#FEC601', '#82CEE6', '#B7DD79', '#014A99', '#DD052C'])
        expect(
          contrast(lineColours({ color: hex }).contour, PALETTE.ground),
        ).toBeGreaterThanOrEqual(3)
    })

    it('keeps the approved colour as the lane fill', () => {
      expect(lineColours(network.lines[0]!).fill).toBe('#FEC601')
    })

    it('joins GTFS names and ranks to the OSM-derived station nodes', () => {
      const [node] = stationFeatures(network).features
      expect(node!.properties).toMatchObject({ station: 'S3', name: 'Tres', rank: 0 })
      // Same object for the same dataset: style changes do not re-upload the source.
      expect(stationFeatures(network)).toBe(stationFeatures(network))
    })

    it('ranks interchanges, then termini, then shared stations', () => {
      expect(stationRank('interchange', false)).toBe(0)
      expect(stationRank('single', true)).toBe(1)
      expect(stationRank('shared', false)).toBe(2)
      expect(stationRank('single', false)).toBe(3)
    })
  })
})
