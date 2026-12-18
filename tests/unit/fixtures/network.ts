import type { NetworkData, NetworkStation } from '@/data/network'

/** Length of the only track: 0.01° of longitude at 39.47° N (m). */
const LENGTH = 858.4

/** Two lines sharing one lane pair and a capsule station: enough to exercise the map style. */
export function sampleNetwork(): NetworkData {
  return {
    version: 'gtest-o20260101',
    baseUrl: '/data/gtest-o20260101/',
    manifest: {
      version: 'gtest-o20260101',
      sources: {
        gtfs: {
          napUpdated: '2026-12-14',
          validFrom: '2026-12-01',
          validTo: '2027-06-30',
          attribution: 'Powered by MITRAMS',
          attributionUrl: 'https://www.transportes.gob.es',
        },
        osm: {
          dataTimestamp: '2026-12-15T21:21:14Z',
          license: 'ODbL 1.0',
          url: 'https://www.openstreetmap.org/copyright',
        },
      },
      files: { 'geometry/render-lanes.geojson': { bytes: 1, license: 'ODbL-1.0' } },
    },
    lines: [
      {
        id: 'L1',
        ref: '1',
        name: 'Línia 1',
        mode: 'metro',
        color: '#FEC601',
        textColor: '#1A1A1A',
        destinations: [['S1'], ['S3']],
      },
      {
        id: 'L4',
        ref: '4',
        name: 'Línia 4',
        mode: 'tram',
        color: '#014A99',
        textColor: '#FFFFFF',
        destinations: [['S2'], ['S3']],
      },
    ],
    stations: new Map([
      [
        'S1',
        {
          id: 'S1',
          name: 'Uno',
          kind: 'single',
          lines: ['L1'],
          position: [-0.39, 39.47],
          zone: 'A',
        },
      ],
      [
        'S2',
        {
          id: 'S2',
          name: 'Dos',
          kind: 'single',
          lines: ['L4'],
          position: [-0.37, 39.48],
          zone: 'B',
        },
      ],
      [
        'S3',
        {
          id: 'S3',
          name: 'Tres',
          kind: 'interchange',
          lines: ['L1', 'L4'],
          position: [-0.37, 39.47],
          zone: 'AB',
        },
      ],
    ] as const satisfies ReadonlyArray<readonly [string, NetworkStation]>),
    variants: [],
    transfers: [],
    lanes: {
      type: 'FeatureCollection',
      features: (['L1', 'L4'] as const).map((line, i) => ({
        type: 'Feature',
        properties: {
          id: `${line}.0`,
          line,
          length: LENGTH,
          draw: [0, LENGTH],
          lanes: [[0, i - 0.5]],
          beside: [],
          tunnels: i === 1 ? [[200, 400]] : [],
        },
        geometry: {
          type: 'LineString',
          coordinates: [
            [-0.38, 39.47],
            [-0.37, 39.47],
          ],
        },
      })),
    },
    stationGeometry: {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            station: 'S3',
            groups: [
              [
                { line: 'L1', path: 'L1.0', at: LENGTH },
                { line: 'L4', path: 'L4.0', at: LENGTH },
              ],
            ],
          },
          geometry: { type: 'Point', coordinates: [-0.37, 39.47] },
        },
      ],
    },
  }
}
