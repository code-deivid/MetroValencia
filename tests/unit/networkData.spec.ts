import { describe, expect, it, vi } from 'vitest'
import { loadNetwork } from '@/data/network'
import { contrastingShade, contrast, mix } from '@/map/style/color'

function fakeFetch(files: Record<string, unknown>) {
  return vi.fn(async (url: string) => {
    const key = url.replace('/data/', '')
    if (!(key in files)) return new Response('not found', { status: 404 })
    return new Response(JSON.stringify(files[key]), { status: 200 })
  }) as unknown as typeof fetch
}

const files = {
  'latest.json': { version: 'v1' },
  'v1/manifest.json': { version: 'v1', sources: {}, files: {} },
  'v1/service/lines.json': [
    {
      id: 'L1',
      ref: '1',
      name: 'Línia 1',
      mode: 'metro',
      color: '#FEC601',
      textColor: '#1A1A1A',
      termini: ['1', '39'],
      destinations: [['39'], ['1']],
    },
  ],
  'v1/service/stations.json': [
    {
      id: 'S1',
      gtfsStopId: '1',
      name: 'Castelló',
      kind: 'single',
      lines: ['L1'],
      lon: -0.5,
      lat: 39,
    },
  ],
  'v1/service/variants.json': [
    {
      id: 'L1-1-39-abc',
      line: 'L1',
      stops: ['S1', 'S39'],
      origin: 'S1',
      destination: 'S39',
      headsigns: ['Bétera'],
      direction: 1,
      role: 'full',
      trips: 10,
      legSeconds: [120],
      tripsByService: { '1': 10 },
      firstDeparture: 0,
      lastDeparture: 1,
    },
  ],
  'v1/geometry/render-lanes.geojson': { type: 'FeatureCollection', features: [] },
  'v1/geometry/render-stations.geojson': { type: 'FeatureCollection', features: [] },
  'v1/service/transfers.json': [{ id: 'a-b', from: 'S1', to: 'S39', walkSeconds: 180 }],
  'v1/geometry/transfers.geojson': {
    type: 'FeatureCollection',
    features: [
      {
        properties: { id: 'a-b', geometry: 'schematic' },
        geometry: {
          type: 'LineString',
          coordinates: [
            [0, 0],
            [1, 1],
          ],
        },
      },
    ],
  },
}

describe('loadNetwork', () => {
  it('follows latest.json to the versioned files and joins them by id', async () => {
    const network = await loadNetwork('/data/', fakeFetch(files))
    expect(network.version).toBe('v1')
    expect(network.baseUrl).toBe('/data/v1/')
    // GTFS stop ids become station ids (S…).
    expect(network.lines[0]!.destinations).toEqual([['S39'], ['S1']])
    expect(network.stations.get('S1')!.name).toBe('Castelló')
    expect(network.stations.get('S1')!.position).toEqual([-0.5, 39])
    // Only the fields the app uses are kept.
    expect(network.variants[0]).not.toHaveProperty('tripsByService')
    expect(network.variants[0]!.legSeconds).toEqual([120])
    // A walking connection joins its facts and its drawing.
    expect(network.transfers).toMatchObject([
      {
        id: 'a-b',
        walkSeconds: 180,
        geometry: 'schematic',
        coordinates: [
          [0, 0],
          [1, 1],
        ],
      },
    ])
  })

  it('fails loudly when a file is missing', async () => {
    const partial: Record<string, unknown> = { ...files }
    delete partial['v1/service/lines.json']
    await expect(loadNetwork('/data/', fakeFetch(partial))).rejects.toThrow('404')
  })
})

describe('colour helpers', () => {
  it('computes WCAG contrast', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 0)
    expect(contrast('#777777', '#777777')).toBe(1)
  })

  it('mixes in sRGB', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080')
  })

  it('keeps colours that already contrast and shades the ones that do not', () => {
    expect(contrastingShade('#014A99', '#eeebe3', 3)).toBe('#014A99')
    const shade = contrastingShade('#FEC601', '#eeebe3', 3)
    expect(shade).not.toBe('#FEC601')
    expect(contrast(shade, '#eeebe3')).toBeGreaterThanOrEqual(3)
  })
})
