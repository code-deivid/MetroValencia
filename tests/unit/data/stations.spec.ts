// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  comparableName,
  matchStations,
  type ManualStations,
  type OsmStopNode,
  type RouteRelation,
} from '../../../scripts/network/stations.ts'
import { at } from './fixtures.ts'

function node(x: number, y: number, name: string): OsmStopNode {
  const [lon, lat] = at(x, y)
  return { lon, lat, tags: { public_transport: 'stop_position', name } }
}

const stopNodes: Record<string, OsmStopNode> = {
  1: node(0, 0, 'Alfa'),
  2: node(1000, 0, 'Plaça Espanya'),
  3: node(2000, 0, 'Nom Desconegut'),
  4: node(3000, 0, 'Delta'),
  5: node(4000, 0, 'Èpsilon'),
}
const relation: RouteRelation = {
  id: 100,
  ref: '1',
  name: 'Línia 1',
  stops: [1, 2, 3, 4, 5],
  ways: [],
}
const station = (id: string, name: string, x: number, y = 0) => {
  const [lon, lat] = at(x, y)
  return { id, name, lon, lat, lines: ['1'] }
}
const sequences = new Map([['1', [['a', 'b', 'c', 'd', 'e']]]])
const empty: ManualStations = { aliases: {}, reviews: [] }

describe('nombres de estación', () => {
  it('normaliza abreviaturas, tildes y artículos', () => {
    expect(comparableName('Pl. Espanya')).toBe(comparableName('Plaça Espanya'))
    expect(comparableName('Av. del Cid')).toBe(comparableName('Avinguda del Cid'))
    expect(comparableName('Ll. Llarga - Terramelar')).toBe(
      comparableName('Lloma Llarga Terramelar'),
    )
    expect(comparableName('Les Carolines - Fira')).toBe(comparableName('Les Carolines-Fira'))
    expect(comparableName('Torrent')).not.toBe(comparableName('Torrent Avinguda'))
  })
})

describe('asociación GTFS ↔ OSM', () => {
  const stations = [
    station('a', 'Alfa', 10),
    station('b', 'Pl. Espanya', 1000),
    station('c', 'Gamma', 2050),
    station('d', 'Delta', 3000, 400),
    station('e', 'Epsilon', 4000),
  ]

  it('asocia por nombre, abreviatura y orden, nunca por la vía más cercana', () => {
    const m = matchStations(stations, [relation], stopNodes, empty, sequences)
    expect(m.get('a')!.anchors).toEqual([1])
    expect(m.get('a')!.method).toBe('name')
    expect(m.get('b')!.anchors).toEqual([2])
    // «Gamma» no coincide con ningún nombre: se asocia por orden (única parada entre b y d)
    expect(m.get('c')!.anchors).toEqual([3])
    expect(m.get('c')!.method).toBe('order')
    expect(m.get('e')!.method).toBe('name')
  })

  it('deja pendiente de revisión una coordenada lejana sin revisión manual', () => {
    const m = matchStations(stations, [relation], stopNodes, empty, sequences)
    expect(m.get('d')!.status).toBe('needs-review')
    expect(m.get('d')!.offset).toBeGreaterThan(390)
  })

  it('acepta la revisión manual solo si los nodos OSM no han cambiado', () => {
    const review = {
      gtfsStopId: 'd',
      name: 'Delta',
      decision: 'use-osm' as const,
      osmStopNodes: [4],
      reviewedAt: '2026-12-16',
      evidence: [],
      summary: 'ok',
    }
    const ok = matchStations(
      stations,
      [relation],
      stopNodes,
      { aliases: {}, reviews: [review] },
      sequences,
    )
    expect(ok.get('d')!.status).toBe('reviewed')
    expect(ok.get('d')!.positionSource).toBe('osm')
    const changed = matchStations(
      stations,
      [relation],
      stopNodes,
      { aliases: {}, reviews: [{ ...review, osmStopNodes: [99] }] },
      sequences,
    )
    expect(changed.get('d')!.status).toBe('needs-review')
  })

  it('conserva la coordenada GTFS si la revisión lo decide', () => {
    const review = {
      gtfsStopId: 'd',
      name: 'Delta',
      decision: 'use-gtfs' as const,
      osmStopNodes: [],
      reviewedAt: '2026-12-16',
      evidence: [],
      summary: 'GTFS correcto',
    }
    const m = matchStations(
      stations,
      [relation],
      stopNodes,
      { aliases: {}, reviews: [review] },
      sequences,
    )
    expect(m.get('d')!.positionSource).toBe('gtfs')
    expect(m.get('d')!.position).toEqual([stations[3]!.lon, stations[3]!.lat])
  })

  it('usa los alias registrados', () => {
    const renamed = [station('x', 'Alpha Oficial', 0)]
    const m = matchStations(
      renamed,
      [relation],
      stopNodes,
      { aliases: { x: ['Alfa'] }, reviews: [] },
      new Map(),
    )
    expect(m.get('x')!.method).toBe('alias')
    expect(m.get('x')!.anchors).toEqual([1])
  })

  it('deja sin asociar una estación sin nombre ni orden reconocibles', () => {
    const m = matchStations([station('z', 'Zeta', 9000)], [relation], stopNodes, empty, new Map())
    expect(m.get('z')!.status).toBe('unmatched')
    expect(m.get('z')!.positionSource).toBe('gtfs')
  })
})
