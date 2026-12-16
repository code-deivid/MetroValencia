// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { buildGraph, routeThroughStops, type DirectedEdge } from '../../../scripts/network/graph.ts'
import {
  buildSegments,
  groupCorridors,
  type VariantPathInput,
} from '../../../scripts/network/segments.ts'
import { at, yNetwork } from './fixtures.ts'

const g = buildGraph(yNetwork())
const length = (e: DirectedEdge) => e.length
const route = (...stops: number[][]) =>
  routeThroughStops(
    g,
    stops.map((s) => new Set(s)),
    length,
  )!.edges

function paths(order: string[]): VariantPathInput[] {
  const all: Record<string, VariantPathInput> = {
    AB: { variantId: 'AB', pieces: [{ kind: 'edges', edges: route([1], [3]) }] },
    AC: { variantId: 'AC', pieces: [{ kind: 'edges', edges: route([1], [4]) }] },
    BA: { variantId: 'BA', pieces: [{ kind: 'edges', edges: route([3], [1]) }] },
  }
  return order.map((k) => all[k]!)
}

describe('tramos compartidos', () => {
  it('guarda una sola geometría para el tronco común y corta en la bifurcación', () => {
    const { segments, refs } = buildSegments(g, paths(['AB', 'AC', 'BA']), new Set([1, 3, 4]))
    expect(segments).toHaveLength(3)
    const trunk = segments.find((s) => s.variants.length === 3)!
    expect(trunk.nodes[0]).toBe(1)
    expect(trunk.nodes.at(-1)).toBe(2)
    expect(refs.get('AB')!.map((r) => r.dir)).toEqual([1, 1])
    expect(refs.get('BA')!.map((r) => r.dir)).toEqual([-1, -1])
    expect(refs.get('BA')![1]!.segment).toBe(trunk.id)
  })

  it('genera identificadores estables, independientes del orden de las variantes', () => {
    const a = buildSegments(g, paths(['AB', 'AC', 'BA']), new Set([1, 3, 4])).segments.map(
      (s) => s.id,
    )
    const b = buildSegments(g, paths(['BA', 'AC', 'AB']), new Set([1, 3, 4])).segments.map(
      (s) => s.id,
    )
    expect(a).toEqual(b)
  })

  it('corta los tramos en las anclas de estación', () => {
    // Con una sola variante J no es bifurcación del subgrafo usado: un tramo de A a B…
    expect(buildSegments(g, paths(['AB']), new Set([1, 3])).segments).toHaveLength(1)
    // …que se parte en dos si hay una estación en un nodo intermedio.
    const mid = g.edges.find((e) => e.wayId === 10 && e.from === 1)!.to
    expect(buildSegments(g, paths(['AB']), new Set([1, 3, mid])).segments).toHaveLength(2)
  })

  it('marca los conectores aproximados como tales y los comparte', () => {
    const approx: VariantPathInput[] = [
      {
        variantId: 'X',
        pieces: [{ kind: 'approximate', from: '7', to: '8', coords: [at(0, 0), at(0, 500)] }],
      },
      {
        variantId: 'Y',
        pieces: [{ kind: 'approximate', from: '8', to: '7', coords: [at(0, 500), at(0, 0)] }],
      },
    ]
    const { segments, refs } = buildSegments(g, approx, new Set())
    expect(segments).toHaveLength(1)
    expect(segments[0]!.quality).toBe('approximate')
    expect(segments[0]!.id.startsWith('A')).toBe(true)
    expect(refs.get('X')![0]!.dir).toBe(-refs.get('Y')![0]!.dir)
  })
})

describe('corredores', () => {
  it('agrupa las dos vías paralelas de una doble vía', () => {
    const ps: VariantPathInput[] = [
      { variantId: 'main', pieces: [{ kind: 'edges', edges: route([1], [2]) }] },
      {
        variantId: 'parallel',
        pieces: [
          {
            kind: 'edges',
            edges: routeThroughStops(g, [new Set([5]), new Set([6])], length)!.edges,
          },
        ],
      },
      { variantId: 'branch', pieces: [{ kind: 'edges', edges: route([2], [4]) }] },
    ]
    const { segments } = buildSegments(g, ps, new Set([1, 2, 4, 5, 6]))
    const corridors = groupCorridors(segments)
    const main = segments.find((s) => s.variants.includes('main'))!
    const parallel = segments.find((s) => s.variants.includes('parallel'))!
    const branch = segments.find((s) => s.variants.includes('branch'))!
    expect(corridors.get(main.id)).toBe(corridors.get(parallel.id))
    expect(corridors.get(branch.id)).not.toBe(corridors.get(main.id))
  })
})
