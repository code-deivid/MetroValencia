import { describe, expect, it } from 'vitest'
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec'
import {
  BUILDING_2D_LAYER,
  BUILDING_3D_LAYER,
  buildStyle,
  type StyleOptions,
} from '@/map/style/buildStyle'
import { PALETTES } from '@/map/style/palettes'
import {
  LANE_SCALE,
  lineColours,
  parseStationImageName,
  stationFeatures,
  stationImageName,
  stationRank,
} from '@/map/style/network'
import { contrast } from '@/map/style/color'
import { sampleNetwork } from './fixtures/network'

const base: StyleOptions = { theme: 'light', locale: 'es', dimension: '3d', lowPower: false }

function layer(style: ReturnType<typeof buildStyle>, id: string) {
  const found = style.layers.find((l) => l.id === id)
  if (!found) throw new Error(`missing layer ${id}`)
  return found
}

describe('buildStyle', () => {
  it.each([
    ['light', '3d'],
    ['dark', '3d'],
    ['light', '2d'],
    ['dark', '2d'],
  ] as const)('produces a valid MapLibre style (%s, %s)', (theme, dimension) => {
    const errors = validateStyleMin(buildStyle({ ...base, theme, dimension }))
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

  it('uses a distinct night cartography for the dark theme', () => {
    const light = buildStyle(base)
    const dark = buildStyle({ ...base, theme: 'dark' })
    expect(layer(dark, 'background').paint).toEqual({ 'background-color': PALETTES.dark.ground })
    expect(layer(light, 'water').paint).not.toEqual(layer(dark, 'water').paint)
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

    it.each([
      ['light', '3d'],
      ['dark', '2d'],
    ] as const)('stays a valid style with the network (%s, %s)', (theme, dimension) => {
      const errors = validateStyleMin(buildStyle({ ...base, theme, dimension, network }))
      expect(errors.map((e) => e.message)).toEqual([])
    })

    it('draws lanes once, over the 3D city and street names, with stations on top', () => {
      const order = ids(buildStyle({ ...base, network }))
      const at = (id: string) => order.indexOf(id)
      expect(at('network-lane')).toBeGreaterThan(at(BUILDING_3D_LAYER))
      expect(at('network-lane')).toBeGreaterThan(at('label-road-minor'))
      // A single drawing of each lane: no translucent copy that could read as a doubled line.
      expect(order.filter((id) => id.startsWith('network-') && id.includes('xray'))).toEqual([])
      expect(at('network-station-node')).toBeGreaterThan(at('label-city'))
      expect(at('network-station-label')).toBeGreaterThan(at('label-city'))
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
      }
    })

    it.each(['light', 'dark'] as const)(
      'gives every line a contour with at least 3:1 against the %s ground',
      (theme) => {
        const palette = PALETTES[theme]
        for (const hex of ['#FEC601', '#82CEE6', '#B7DD79', '#014A99', '#DD052C']) {
          const line = { ...network.lines[0]!, color: hex }
          expect(
            contrast(lineColours(line, palette).contour, palette.ground),
          ).toBeGreaterThanOrEqual(3)
        }
      },
    )

    it('keeps the approved colour as the lane fill', () => {
      const colours = lineColours(network.lines[0]!, PALETTES.light)
      expect(colours.fill).toBe('#FEC601')
      expect(colours.tunnel).not.toBe('#FEC601')
    })

    it('joins GTFS names and ranks to the OSM-derived station nodes', () => {
      const [node] = stationFeatures(network).features
      expect(node!.properties).toMatchObject({ name: 'Tres', stationKind: 'interchange', rank: 0 })
      // Same object for the same dataset: theme changes do not re-upload the source.
      expect(stationFeatures(network)).toBe(stationFeatures(network))
    })

    it('ranks interchanges, then termini, then shared stations', () => {
      expect(stationRank('interchange', false)).toBe(0)
      expect(stationRank('single', true)).toBe(1)
      expect(stationRank('shared', false)).toBe(2)
      expect(stationRank('single', false)).toBe(3)
    })

    it('round-trips station image names, including negative lane centres', () => {
      const spec = { theme: 'dark' as const, strong: true, ring: null, span: 1.5, center: -0.25 }
      const ringed = { ...spec, strong: false, ring: 'fec601' }
      expect(parseStationImageName(stationImageName(ringed))).toEqual(ringed)
      expect(parseStationImageName(stationImageName(spec))).toEqual(spec)
      expect(parseStationImageName('other-image')).toBeNull()
    })
  })
})
