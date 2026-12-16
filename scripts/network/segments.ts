/**
 * Descompone los recorridos de las variantes en tramos reutilizables.
 *
 * Un tramo es una cadena máxima de aristas usadas que no atraviesa: un nodo de bifurcación, un
 * ancla de estación, un cambio en el conjunto de variantes que lo usan ni un cambio de túnel,
 * puente o modo. Así cada geometría se guarda una sola vez y cada variante es una lista de
 * referencias (tramo, sentido). El id depende solo de la secuencia de nodos OSM, así que se
 * mantiene entre ejecuciones mientras la topología OSM no cambie.
 */
import { createHash } from 'node:crypto'
import { lineLength, project, type LonLat } from '../lib/geo.ts'
import type { Graph } from './graph.ts'

export interface Segment {
  id: string
  /** Nodos OSM en orden canónico (el extremo de id menor primero). */
  nodes: number[]
  coords: LonLat[]
  wayIds: number[]
  length: number
  tunnel: boolean
  bridge: boolean
  mode: string
  quality: 'osm' | 'approximate'
  variants: string[]
}

export interface SegmentRef {
  segment: string
  /** 1 = sentido canónico del tramo, -1 = inverso. */
  dir: 1 | -1
}

export interface VariantPathInput {
  variantId: string
  /** Piezas en orden: aristas OSM dirigidas o un conector aproximado entre dos estaciones. */
  pieces: (
    | { kind: 'edges'; edges: number[] }
    | { kind: 'approximate'; from: string; to: string; coords: LonLat[] }
  )[]
}

const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`)

function wayAttrs(graph: Graph, wayId: number): string {
  const t = graph.ways.get(wayId)!.tags
  const tunnel = t.tunnel && t.tunnel !== 'no' ? 1 : 0
  const bridge = t.bridge && t.bridge !== 'no' ? 1 : 0
  return `${tunnel}|${bridge}|${t.railway}`
}

export function hashId(prefix: string, parts: (string | number)[]): string {
  return prefix + createHash('sha1').update(parts.join(',')).digest('hex').slice(0, 10)
}

export function buildSegments(
  graph: Graph,
  paths: VariantPathInput[],
  stationAnchorNodes: Set<number>,
): { segments: Segment[]; refs: Map<string, SegmentRef[]> } {
  // Uso de cada arista no dirigida.
  const usage = new Map<string, Set<string>>()
  const edgeWay = new Map<string, number>()
  for (const p of paths)
    for (const piece of p.pieces) {
      if (piece.kind !== 'edges') continue
      for (const e of piece.edges) {
        const edge = graph.edges[e]!
        const k = key(edge.from, edge.to)
        if (!usage.has(k)) usage.set(k, new Set())
        usage.get(k)!.add(p.variantId)
        edgeWay.set(k, edge.wayId)
      }
    }
  const neighbours = new Map<number, number[]>()
  for (const k of usage.keys()) {
    const [a, b] = k.split(',').map(Number) as [number, number]
    neighbours.set(a, [...(neighbours.get(a) ?? []), b])
    neighbours.set(b, [...(neighbours.get(b) ?? []), a])
  }
  const signature = (a: number, b: number) => {
    const k = key(a, b)
    return `${[...usage.get(k)!].sort().join(' ')}#${wayAttrs(graph, edgeWay.get(k)!)}`
  }
  const isBreak = (n: number) => {
    const nb = neighbours.get(n) ?? []
    if (nb.length !== 2 || stationAnchorNodes.has(n)) return true
    return signature(n, nb[0]!) !== signature(n, nb[1]!)
  }

  const segments: Segment[] = []
  const edgeToSegment = new Map<string, { segment: Segment; index: number }>()
  const done = new Set<string>()
  const walk = (start: number, next: number): number[] => {
    const chain = [start, next]
    let prev = start
    let cur = next
    while (!isBreak(cur)) {
      const nb = neighbours.get(cur)!
      const n = nb[0] === prev ? nb[1]! : nb[0]!
      if (done.has(key(cur, n)) || n === chain[0]) {
        if (n === chain[0]) chain.push(n)
        break
      }
      chain.push(n)
      prev = cur
      cur = n
    }
    return chain
  }
  const emit = (chain: number[]) => {
    let nodes = chain
    if (nodes[0]! > nodes.at(-1)!) nodes = [...nodes].reverse()
    const coords = nodes.map((n) => graph.coords.get(n)!)
    const k0 = key(nodes[0]!, nodes[1]!)
    const t = graph.ways.get(edgeWay.get(k0)!)!.tags
    const wayIds = new Set<number>()
    for (let i = 0; i + 1 < nodes.length; i++)
      wayIds.add(edgeWay.get(key(nodes[i]!, nodes[i + 1]!))!)
    const segment: Segment = {
      id: hashId('T', nodes),
      nodes,
      coords,
      wayIds: [...wayIds].sort((a, b) => a - b),
      length: lineLength(coords),
      tunnel: Boolean(t.tunnel && t.tunnel !== 'no'),
      bridge: Boolean(t.bridge && t.bridge !== 'no'),
      mode: t.railway ?? '',
      quality: 'osm',
      variants: [...usage.get(k0)!].sort(),
    }
    segments.push(segment)
    for (let i = 0; i + 1 < nodes.length; i++) {
      const k = key(nodes[i]!, nodes[i + 1]!)
      done.add(k)
      edgeToSegment.set(k, { segment, index: i })
    }
  }
  // Primero desde los nodos de corte; luego los ciclos sin cortes, si los hubiera.
  for (const [n, nb] of [...neighbours].sort((a, b) => a[0] - b[0]))
    if (isBreak(n)) for (const m of nb) if (!done.has(key(n, m))) emit(walk(n, m))
  for (const [n, nb] of [...neighbours].sort((a, b) => a[0] - b[0]))
    for (const m of nb) if (!done.has(key(n, m))) emit(walk(n, m))

  // Conectores aproximados (uno por par de estaciones, compartido entre variantes).
  const approximate = new Map<string, Segment>()
  const refs = new Map<string, SegmentRef[]>()
  for (const p of paths) {
    const list: SegmentRef[] = []
    const push = (ref: SegmentRef) => {
      const last = list.at(-1)
      if (!last || last.segment !== ref.segment || last.dir !== ref.dir) list.push(ref)
    }
    for (const piece of p.pieces) {
      if (piece.kind === 'approximate') {
        const [a, b] = [piece.from, piece.to].sort()
        const forward = a === piece.from
        const id = hashId('A', [a!, b!])
        let seg = approximate.get(id)
        if (!seg) {
          const coords = forward ? piece.coords : [...piece.coords].reverse()
          seg = {
            id,
            nodes: [],
            coords,
            wayIds: [],
            length: lineLength(coords),
            tunnel: false,
            bridge: false,
            mode: '',
            quality: 'approximate',
            variants: [],
          }
          approximate.set(id, seg)
        }
        seg.variants.push(p.variantId)
        push({ segment: id, dir: forward ? 1 : -1 })
        continue
      }
      for (const e of piece.edges) {
        const edge = graph.edges[e]!
        const hit = edgeToSegment.get(key(edge.from, edge.to))!
        const forward = hit.segment.nodes[hit.index] === edge.from
        push({ segment: hit.segment.id, dir: forward ? 1 : -1 })
      }
    }
    refs.set(p.variantId, list)
  }
  for (const seg of approximate.values()) seg.variants = [...new Set(seg.variants)].sort()
  segments.push(...approximate.values())
  segments.sort((a, b) => a.id.localeCompare(b.id))
  return { segments, refs }
}

/**
 * Agrupa en corredores los tramos que discurren en paralelo (las dos vías de una doble vía, o
 * vías de distintas líneas por la misma plataforma): la distancia media de un tramo al otro es
 * menor que `tolerance` metros en al menos el 80 % de la longitud del más corto.
 */
export function groupCorridors(segments: Segment[], tolerance = 15): Map<string, string> {
  const parent = new Map(segments.map((s) => [s.id, s.id]))
  const find = (x: string): string => {
    while (parent.get(x) !== x) x = parent.get(x)!
    return x
  }
  const osm = segments.filter((s) => s.quality === 'osm' && s.length > 0)
  const bbox = new Map(
    osm.map((s) => {
      const xs = s.coords.map((c) => c[0])
      const ys = s.coords.map((c) => c[1])
      return [s.id, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const]
    }),
  )
  const pad = 0.0003
  const sample = (s: Segment): LonLat[] => {
    const step = Math.max(1, Math.floor(s.coords.length / 12))
    return s.coords.filter((_, i) => i % step === 0)
  }
  for (let i = 0; i < osm.length; i++) {
    const a = osm[i]!
    const ba = bbox.get(a.id)!
    for (let j = i + 1; j < osm.length; j++) {
      const b = osm[j]!
      const bb = bbox.get(b.id)!
      if (ba[0] - pad > bb[2] || bb[0] - pad > ba[2] || ba[1] - pad > bb[3] || bb[1] - pad > ba[3])
        continue
      const [short, long] = a.length <= b.length ? [a, b] : [b, a]
      const pts = sample(short)
      const near = pts.filter((p) => project(p, long.coords).distance <= tolerance).length
      if (short.length >= 30 && near / pts.length >= 0.8) parent.set(find(a.id), find(b.id))
    }
  }
  // El id del corredor depende de sus tramos, no del orden de la unión.
  const members = new Map<string, string[]>()
  for (const s of osm) members.set(find(s.id), [...(members.get(find(s.id)) ?? []), s.id])
  const result = new Map<string, string>()
  for (const ids of members.values()) {
    const id = hashId('C', [...ids].sort())
    for (const s of ids) result.set(s, id)
  }
  return result
}
