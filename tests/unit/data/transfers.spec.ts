// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  buildTransfers,
  chainWays,
  type FootWay,
  type ManualTransfer,
  type ManualTransfers,
} from '../../../scripts/network/transfers.ts'

const entry: ManualTransfer = {
  id: 'a-b',
  stations: ['1', '2'],
  names: ['Uno', 'Dos'],
  status: 'operational',
  setting: 'underground',
  leavesNetwork: false,
  revalidateMinutes: null,
  distance: { meters: 260, basis: 'official' },
  walk: { seconds: 180, basis: 'official' },
  osmWays: [7],
  availability: { hours: null, closures: [], unconfirmed: [] },
  openedOn: '2025-12-18',
  confirmedOn: '2026-12-04',
  verifiedOn: '2026-12-17',
  sources: [{ publisher: 'FGV', date: '2025-12-18', title: 'T', url: 'https://x', finding: 'F' }],
}
const register = (...transfers: Partial<ManualTransfer>[]): ManualTransfers => ({
  walkingSpeed: { metersPerSecond: 1.2 },
  transferMargin: { seconds: 120 },
  transfers: transfers.map((t) => ({ ...entry, ...t })),
})
const names: Record<string, string> = { 1: 'Uno', 2: 'Dos' }
const points: Record<string, [number, number]> = { S1: [0, 0], S2: [0, 0.003] }
const ways = new Map<number, FootWay>([
  [
    7,
    {
      id: 7,
      // Dibujada en OSM desde la segunda estación hacia la primera.
      coords: [
        [0.0005, 0.0025],
        [0.0005, 0.0005],
      ],
    },
  ],
])
const build = (m: ManualTransfers) =>
  buildTransfers(
    m,
    (id) => names[id],
    (s) => points[s],
    ways,
  )

describe('conexiones a pie', () => {
  it('separa el tiempo caminando (oficial) del mínimo de transbordo', () => {
    const [r] = build(register({})).records
    expect(r).toMatchObject({
      from: 'S1',
      to: 'S2',
      walkSeconds: 180,
      walkBasis: 'official',
      minTransferSeconds: 300,
    })
  })

  it('sin tiempo oficial lo estima por distancia, hacia arriba, y lo dice', () => {
    const [r] = build(
      register({ walk: null, distance: { meters: 150, basis: 'official' } }),
    ).records
    expect(r).toMatchObject({ walkSeconds: 180, walkBasis: 'estimated' })
  })

  it('orienta el pasillo y lo une a los símbolos de las estaciones', () => {
    const [g] = build(register({})).geometries
    expect(g).toMatchObject({ geometry: 'mapped' })
    expect(g!.coords).toEqual([
      [0, 0],
      [0.0005, 0.0005],
      [0.0005, 0.0025],
      [0, 0.003],
    ])
  })

  it('sin pasillo cartografiado es una recta marcada como esquemática', () => {
    const [g] = build(register({ osmWays: null })).geometries
    expect(g).toMatchObject({ geometry: 'schematic' })
    expect(g!.coords).toHaveLength(2)
  })

  it('no publica conexiones cerradas o previstas', () => {
    expect(build(register({ status: 'planned' }, { status: 'closed' })).records).toEqual([])
  })

  it('falla si cambia la estación, falta el pasillo o no hay fuente', () => {
    expect(() => build(register({ names: ['Uno', 'Tres'] }))).toThrow('«Tres»')
    expect(() => build(register({ osmWays: [8] }))).toThrow('no está en el extracto')
    expect(() => build(register({ sources: [] }))).toThrow('sin fuente')
  })

  it('encadena vías en cualquier sentido y rechaza las que no se tocan', () => {
    const w = (id: number, ...coords: [number, number][]) => ({ id, coords })
    expect(chainWays([w(1, [0, 0], [1, 0]), w(2, [2, 0], [1, 0])])).toEqual([
      [0, 0],
      [1, 0],
      [2, 0],
    ])
    expect(() => chainWays([w(1, [0, 0], [1, 0]), w(2, [5, 5], [6, 6])])).toThrow('no continúa')
  })

  it('el registro real excluye la unión Pl. Espanya–Bailén, que solo está prevista', () => {
    const real = JSON.parse(
      readFileSync('data/manual/transfers.json', 'utf8'),
    ) as ManualTransfers & { excluded: { names: string[]; status: string }[] }
    expect(real.transfers.map((t) => t.stations.join('-'))).toEqual(['71-190', '108-190', '24-190'])
    expect(real.excluded).toMatchObject([{ names: ['Pl. Espanya', 'Bailén'], status: 'planned' }])
  })
})
