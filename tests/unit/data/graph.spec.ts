// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  buildGraph,
  canFollow,
  components,
  isRoutable,
  routeThroughStops,
  type DirectedEdge,
} from '../../../scripts/network/graph.ts'
import { way, yNetwork } from './fixtures.ts'

const length = (e: DirectedEdge) => e.length
const set = (...n: number[]) => new Set(n)
/** Vía recta de 10 m, aislada, con las etiquetas dadas. */
const stub = (id: number, tags: Record<string, string>, y = 0) =>
  way(
    id,
    [
      [0, y],
      [10, y],
    ],
    tags,
  )

describe('topología del grafo ferroviario', () => {
  it('conecta vías solo a través de nodos compartidos', () => {
    const g = buildGraph(yNetwork())
    expect(g.coords.size).toBe(9)
    // cada tramo entre nodos consecutivos genera dos aristas dirigidas
    expect(g.edges).toHaveLength(2 * (2 + 2 + 2 + 1 + 1))
    expect(components(g)).toHaveLength(1)
    const separate = buildGraph([
      ...yNetwork(),
      stub(99, { railway: 'subway', gauge: '1000' }, 3000),
    ])
    expect(components(separate)).toHaveLength(2)
  })

  it('excluye vías de otro ancho y playas de vías salvo que una relación de la red las use', () => {
    const adif = stub(1, { railway: 'rail', gauge: '1668' })
    const yard = stub(2, { railway: 'subway', gauge: '1000', service: 'yard' })
    expect(isRoutable(adif, false)).toBe(false)
    expect(isRoutable(yard, false)).toBe(false)
    expect(isRoutable(stub(3, { railway: 'rail', gauge: '1000' }), false)).toBe(true)
    expect(isRoutable(stub(4, { railway: 'tram' }), false)).toBe(true)
    expect(isRoutable(adif, true)).toBe(true)
    expect(isRoutable(stub(5, { railway: 'platform' }), true)).toBe(false)
  })

  it('prohíbe invertir la marcha en un nodo', () => {
    const g = buildGraph(yNetwork())
    const ab = g.edges.find((e) => e.to === 2 && e.wayId === 10)!
    const back = g.edges.find((e) => e.from === 2 && e.wayId === 10)!
    const ahead = g.edges.find((e) => e.from === 2 && e.wayId === 11)!
    expect(canFollow(g, ab.index, back.index)).toBe(false)
    expect(canFollow(g, ab.index, ahead.index)).toBe(true)
  })
})

describe('enrutado por paradas', () => {
  const g = buildGraph(yNetwork())

  it('recorre el tronco y la rama en orden', () => {
    const r = routeThroughStops(g, [set(1), set(2), set(3)], length)!
    expect(r).not.toBeNull()
    expect(r.cost).toBeGreaterThan(1990)
    expect(r.cost).toBeLessThan(2010)
    expect(r.stopEdge).toHaveLength(3)
  })

  it('no pasa de una rama a la otra en la bifurcación (sería un cambio de sentido)', () => {
    expect(routeThroughStops(g, [set(3), set(4)], length)).toBeNull()
    expect(routeThroughStops(g, [set(4), set(1)], length)).not.toBeNull()
  })

  it('no admite volver a una parada ya pasada sin dar media vuelta', () => {
    expect(routeThroughStops(g, [set(1), set(3), set(1)], length)).toBeNull()
  })

  it('usa la vía paralela y la aguja cuando la otra vía está vetada', () => {
    const noWay10 = (e: DirectedEdge) => (e.wayId === 10 ? Infinity : e.length)
    const r = routeThroughStops(g, [set(1, 5), set(3)], noWay10)!
    expect(r).not.toBeNull()
    const ways = new Set(r.edges.map((e) => g.edges[e]!.wayId))
    expect([...ways].sort()).toEqual([11, 13, 14])
  })

  it('prefiere las vías más baratas según el coste', () => {
    const preferParallel = (e: DirectedEdge) => (e.wayId === 10 ? e.length * 3 : e.length)
    const r = routeThroughStops(g, [set(1, 5), set(3)], preferParallel)!
    expect(r.edges.some((e) => g.edges[e]!.wayId === 13)).toBe(true)
  })
})
