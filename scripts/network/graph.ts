/**
 * Grafo de infraestructura ferroviaria construido a partir de las vías de OSM.
 *
 * - Nodos = nodos OSM; aristas = cada par de nodos consecutivos de una vía, en ambos sentidos.
 * - Dos vías quedan conectadas solo si comparten un nodo OSM: no se «sueldan» vías próximas.
 * - El enrutado trabaja sobre aristas dirigidas e impone continuidad: en un nodo no se permite
 *   dar media vuelta ni girar más de MAX_TURN grados (no hay cambios de vía imposibles).
 */
import { angleBetween, bearing, meters, type LonLat } from '../lib/geo.ts'

export interface WayInput {
  id: number
  tags: Record<string, string>
  nodes: number[]
  coords: LonLat[]
}

export interface DirectedEdge {
  index: number
  from: number
  to: number
  wayId: number
  length: number
  bearing: number
  /** true si recorre la vía en el sentido de digitalización de OSM. */
  forward: boolean
}

export interface Graph {
  coords: Map<number, LonLat>
  edges: DirectedEdge[]
  /** Aristas que salen de cada nodo. */
  out: Map<number, number[]>
  ways: Map<number, WayInput>
}

/** Giro máximo admitido entre dos aristas consecutivas (grados). Un desvío real ronda 5–15°. */
export const MAX_TURN = 60

const ROUTABLE = new Set(['subway', 'light_rail', 'tram', 'rail', 'narrow_gauge'])

/**
 * Decide si una vía entra en el grafo. Metrovalencia es de ancho métrico (1000 mm): se excluyen
 * las vías de otro ancho (Adif/Renfe, 1668/1435) salvo que una relación de Metrovalencia las use,
 * y las playas de vías (service=yard), que no forman parte de ningún recorrido comercial.
 */
export function isRoutable(way: WayInput, memberOfNetwork: boolean): boolean {
  if (memberOfNetwork) return way.tags.railway !== 'platform'
  if (!ROUTABLE.has(way.tags.railway ?? '')) return false
  if (way.tags.service === 'yard') return false
  const gauges = (way.tags.gauge ?? '').split(';').filter(Boolean)
  return gauges.length === 0
    ? way.tags.railway === 'subway' || way.tags.railway === 'tram'
    : gauges.includes('1000')
}

export function buildGraph(ways: WayInput[]): Graph {
  const coords = new Map<number, LonLat>()
  const edges: DirectedEdge[] = []
  const out = new Map<number, number[]>()
  const wayMap = new Map<number, WayInput>()
  const add = (from: number, to: number, wayId: number, a: LonLat, b: LonLat, forward: boolean) => {
    const edge: DirectedEdge = {
      index: edges.length,
      from,
      to,
      wayId,
      length: meters(a, b),
      bearing: bearing(a, b),
      forward,
    }
    edges.push(edge)
    const list = out.get(from)
    if (list) list.push(edge.index)
    else out.set(from, [edge.index])
  }
  for (const way of ways) {
    wayMap.set(way.id, way)
    for (let i = 0; i < way.nodes.length; i++) coords.set(way.nodes[i]!, way.coords[i]!)
    for (let i = 0; i + 1 < way.nodes.length; i++) {
      const a = way.nodes[i]!
      const b = way.nodes[i + 1]!
      if (a === b) continue
      add(a, b, way.id, way.coords[i]!, way.coords[i + 1]!, true)
      add(b, a, way.id, way.coords[i + 1]!, way.coords[i]!, false)
    }
  }
  return { coords, edges, out, ways: wayMap }
}

/** ¿Puede un tren pasar de la arista a a la arista b sin invertir la marcha ni girar en exceso? */
export function canFollow(graph: Graph, a: number, b: number): boolean {
  const ea = graph.edges[a]!
  const eb = graph.edges[b]!
  if (eb.to === ea.from) return false
  return angleBetween(ea.bearing, eb.bearing) <= MAX_TURN
}

/** Componentes conexas (no dirigidas) del grafo, por número de nodos, de mayor a menor. */
export function components(graph: Graph): number[][] {
  const seen = new Set<number>()
  const result: number[][] = []
  for (const start of graph.coords.keys()) {
    if (seen.has(start)) continue
    const stack = [start]
    const comp: number[] = []
    seen.add(start)
    while (stack.length) {
      const n = stack.pop()!
      comp.push(n)
      for (const e of graph.out.get(n) ?? []) {
        const to = graph.edges[e]!.to
        if (!seen.has(to)) {
          seen.add(to)
          stack.push(to)
        }
      }
    }
    result.push(comp)
  }
  return result.sort((a, b) => b.length - a.length)
}

/** Grado no dirigido de cada nodo (número de vecinos distintos). */
export function degrees(graph: Graph): Map<number, number> {
  const deg = new Map<number, number>()
  for (const [node, list] of graph.out)
    deg.set(node, new Set(list.map((e) => graph.edges[e]!.to)).size)
  return deg
}

class MinHeap {
  private keys: number[] = []
  private values: number[] = []
  get size() {
    return this.keys.length
  }
  push(key: number, value: number) {
    const k = this.keys
    const v = this.values
    k.push(key)
    v.push(value)
    let i = k.length - 1
    while (i > 0) {
      const p = (i - 1) >> 1
      if (k[p]! <= k[i]!) break
      ;[k[p], k[i]] = [k[i]!, k[p]!]
      ;[v[p], v[i]] = [v[i]!, v[p]!]
      i = p
    }
  }
  pop(): [number, number] {
    const k = this.keys
    const v = this.values
    const top: [number, number] = [k[0]!, v[0]!]
    const lastK = k.pop()!
    const lastV = v.pop()!
    if (k.length) {
      k[0] = lastK
      v[0] = lastV
      let i = 0
      for (;;) {
        const l = 2 * i + 1
        const r = l + 1
        let m = i
        if (l < k.length && k[l]! < k[m]!) m = l
        if (r < k.length && k[r]! < k[m]!) m = r
        if (m === i) break
        ;[k[m], k[i]] = [k[i]!, k[m]!]
        ;[v[m], v[i]] = [v[i]!, v[m]!]
        i = m
      }
    }
    return top
  }
}

export interface RouteResult {
  /** Aristas dirigidas recorridas, en orden. */
  edges: number[]
  /** Índice (en edges) de la arista con la que se alcanza cada parada; -1 para la primera. */
  stopEdge: number[]
  cost: number
}

/**
 * Recorrido continuo que pasa, en orden, por un nodo ancla de cada parada.
 *
 * Dijkstra por capas: el estado es (parada siguiente, arista dirigida de llegada). Al llegar a un
 * ancla de la parada esperada se avanza de capa. Como el estado guarda la arista de llegada, el
 * recorrido nunca invierte la marcha ni da giros imposibles, tampoco al pasar por una estación.
 * La primera arista puede salir en cualquier sentido (el tren empieza su servicio en la estación).
 *
 * @param anchors  nodos ancla de cada parada (conjuntos no vacíos)
 * @param cost     coste de recorrer una arista (≥ su longitud; Infinity la prohíbe)
 * @param maxCost  corte de seguridad
 */
export function routeThroughStops(
  graph: Graph,
  anchors: Set<number>[],
  cost: (edge: DirectedEdge) => number,
  maxCost = Infinity,
): RouteResult | null {
  const n = anchors.length
  if (n < 2) return null
  const E = graph.edges.length
  const dist = new Map<number, number>()
  const prev = new Map<number, number>()
  const heap = new MinHeap()

  // capa(arista) = índice de la siguiente parada que falta por alcanzar tras recorrer la arista
  const advance = (layer: number, node: number) => {
    let k = layer
    while (k < n && anchors[k]!.has(node)) k++
    return k
  }
  const relax = (state: number, d: number, from: number) => {
    if (d < (dist.get(state) ?? Infinity)) {
      dist.set(state, d)
      prev.set(state, from)
      heap.push(d, state)
    }
  }
  for (const a of anchors[0]!) {
    for (const e of graph.out.get(a) ?? []) {
      const c = cost(graph.edges[e]!)
      if (!Number.isFinite(c)) continue
      const layer = advance(1, graph.edges[e]!.to)
      relax(layer * E + e, c, -1)
    }
  }

  let goal = -1
  while (heap.size) {
    const [d, state] = heap.pop()
    if (d > (dist.get(state) ?? Infinity)) continue
    if (d > maxCost) break
    const layer = Math.floor(state / E)
    if (layer >= n) {
      goal = state
      break
    }
    const e = state % E
    const edge = graph.edges[e]!
    for (const next of graph.out.get(edge.to) ?? []) {
      if (!canFollow(graph, e, next)) continue
      const c = cost(graph.edges[next]!)
      if (!Number.isFinite(c)) continue
      const nextLayer = advance(layer, graph.edges[next]!.to)
      relax(nextLayer * E + next, d + c, state)
    }
  }
  if (goal < 0) return null

  const states: number[] = []
  for (let s = goal; s !== -1; s = prev.get(s)!) states.push(s)
  states.reverse()
  const edges = states.map((s) => s % E)
  const stopEdge = [-1]
  let lastLayer = 1
  states.forEach((s, i) => {
    const layer = Math.floor(s / E)
    for (let k = lastLayer; k < layer; k++) stopEdge.push(i)
    lastLayer = layer
  })
  return { edges, stopEdge, cost: dist.get(goal)! }
}

/** Coordenadas de un recorrido de aristas dirigidas. */
export function pathCoords(graph: Graph, edges: number[]): LonLat[] {
  if (!edges.length) return []
  const first = graph.edges[edges[0]!]!
  const coords: LonLat[] = [graph.coords.get(first.from)!]
  for (const e of edges) coords.push(graph.coords.get(graph.edges[e]!.to)!)
  return coords
}
