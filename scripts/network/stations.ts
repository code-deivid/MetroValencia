/**
 * Asociación de las estaciones del GTFS con la infraestructura de OSM.
 *
 * Criterio (por orden): nombre (con variantes registradas), red y línea (relaciones de ruta de
 * Metrovalencia), orden de paradas dentro de la relación y, solo como control, la distancia.
 * Nunca se asocia una estación a la vía más cercana por proximidad: el ancla es siempre un nodo
 * de parada (stop_position) de una relación de ruta de Metrovalencia, situado sobre la vía.
 *
 * Una asociación con distancia GTFS↔OSM > REVIEW_DISTANCE solo se acepta si figura revisada en el
 * registro manual (data/manual/stations.json) con los mismos nodos OSM; si no, queda pendiente.
 */
import { meters, normalizeName, type LonLat } from '../lib/geo.ts'

export const REVIEW_DISTANCE = 150

export interface OsmStopNode {
  lon: number
  lat: number
  tags: Record<string, string>
}

export interface RouteRelation {
  id: number
  ref: string
  name: string
  /** Nodos de parada (rol stop*), en el orden de la relación. */
  stops: number[]
  /** Vías (rol vacío), en el orden de la relación. */
  ways: number[]
}

export interface StationInput {
  id: string
  name: string
  lon: number
  lat: number
  lines: string[]
}

export interface ManualReview {
  gtfsStopId: string
  name: string
  decision: 'use-osm' | 'use-gtfs'
  /** Nodos stop_position de OSM aceptados como ancla tras la revisión. */
  osmStopNodes: number[]
  reviewedAt: string
  evidence: { source: string; url?: string; finding: string }[]
  summary: string
}

export interface ManualStations {
  aliases: Record<string, string[]>
  reviews: ManualReview[]
}

export type MatchMethod = 'name' | 'alias' | 'order'

export interface StationMatch {
  id: string
  anchors: number[]
  method: MatchMethod | null
  /** Distancia entre la coordenada GTFS y el centro de las anclas OSM. */
  offset: number | null
  position: LonLat
  positionSource: 'osm' | 'gtfs'
  status: 'matched' | 'reviewed' | 'needs-review' | 'unmatched'
  relations: number[]
  notes: string[]
}

const ABBREVIATIONS: [RegExp, string][] = [
  [/\bpl\b/g, 'placa'],
  [/\bav\b/g, 'avinguda'],
  [/\bavda\b/g, 'avinguda'],
  [/\bll\b/g, 'lloma'],
  [/\bc\b/g, 'carrer'],
]

export function comparableName(s: string): string {
  let n = normalizeName(s)
  for (const [re, full] of ABBREVIATIONS) n = n.replace(re, full)
  return n
    .replace(/\b(de|del|la|les|el|d|l)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function osmNames(tags: Record<string, string>): string[] {
  return ['name', 'name:ca', 'name:es', 'official_name', 'alt_name', 'old_name']
    .flatMap((k) => (tags[k] ?? '').split(';'))
    .filter(Boolean)
}

export function namesMatch(gtfsNames: string[], tags: Record<string, string>): boolean {
  const wanted = new Set(gtfsNames.map(comparableName))
  return osmNames(tags).some((n) => wanted.has(comparableName(n)))
}

function centroid(points: LonLat[]): LonLat {
  const lon = points.reduce((s, p) => s + p[0], 0) / points.length
  const lat = points.reduce((s, p) => s + p[1], 0) / points.length
  return [lon, lat]
}

export function matchStations(
  stations: StationInput[],
  relations: RouteRelation[],
  stopNodes: Record<string, OsmStopNode>,
  manual: ManualStations,
  /** Línea → id de estaciones en el orden de alguna variante, para el emparejamiento por orden. */
  lineSequences: Map<string, string[][]>,
): Map<string, StationMatch> {
  const reviews = new Map(manual.reviews.map((r) => [r.gtfsStopId, r]))
  const result = new Map<string, StationMatch>()
  const point = (node: number): LonLat => {
    const s = stopNodes[node]!
    return [s.lon, s.lat]
  }

  // 1. Nombre (y variantes registradas) dentro de cualquier relación de la red.
  for (const st of stations) {
    const aliases = manual.aliases[st.id] ?? []
    const anchors = new Set<number>()
    const rels = new Set<number>()
    let method: MatchMethod | null = null
    for (const rel of relations) {
      for (const node of rel.stops) {
        const tags = stopNodes[node]?.tags
        if (!tags) continue
        if (namesMatch([st.name], tags)) method ??= 'name'
        else if (aliases.length && namesMatch(aliases, tags))
          method = method === 'name' ? 'name' : 'alias'
        else continue
        anchors.add(node)
        rels.add(rel.id)
      }
    }
    result.set(st.id, {
      id: st.id,
      anchors: [...anchors].sort((a, b) => a - b),
      method: anchors.size ? method : null,
      offset: null,
      position: [st.lon, st.lat],
      positionSource: 'gtfs',
      status: anchors.size ? 'matched' : 'unmatched',
      relations: [...rels].sort((a, b) => a - b),
      notes: [],
    })
  }

  // 2. Orden: una estación sin nombre coincidente se asocia a la única parada de la relación
  //    situada entre sus dos vecinas ya asociadas (misma línea, mismo orden).
  const stationOfNode = new Map<number, string>()
  for (const m of result.values()) for (const a of m.anchors) stationOfNode.set(a, m.id)
  for (const st of stations) {
    const m = result.get(st.id)!
    if (m.status !== 'unmatched') continue
    for (const line of st.lines) {
      for (const seq of lineSequences.get(line) ?? []) {
        const i = seq.indexOf(st.id)
        if (i <= 0 || i >= seq.length - 1) continue
        const before = result.get(seq[i - 1]!)!
        const after = result.get(seq[i + 1]!)!
        for (const rel of relations.filter((r) => r.ref === line)) {
          const ia = rel.stops.findIndex((n) => before.anchors.includes(n))
          const ib = rel.stops.findIndex((n) => after.anchors.includes(n))
          if (ia < 0 || ib < 0) continue
          const between = rel.stops
            .slice(Math.min(ia, ib) + 1, Math.max(ia, ib))
            .filter((n) => !stationOfNode.has(n))
          if (between.length !== 1) continue
          const node = between[0]!
          if (meters([st.lon, st.lat], point(node)) > 400) continue
          if (!m.anchors.includes(node)) m.anchors.push(node)
          if (!m.relations.includes(rel.id)) m.relations.push(rel.id)
          m.method = 'order'
          m.status = 'matched'
          m.notes.push(`Asociada por orden en la relación ${rel.id} (${rel.name})`)
        }
      }
    }
  }

  // 3. Posición, distancia de control y registro manual.
  for (const st of stations) {
    const m = result.get(st.id)!
    const review = reviews.get(st.id)
    if (m.anchors.length) {
      m.position = centroid(m.anchors.map(point))
      m.positionSource = 'osm'
      m.offset = meters([st.lon, st.lat], m.position)
    }
    if (review) {
      const expected = [...review.osmStopNodes].sort((a, b) => a - b)
      const same =
        expected.length === m.anchors.length && expected.every((n, i) => n === m.anchors[i])
      if (review.decision === 'use-osm' && same) {
        m.status = 'reviewed'
        m.notes.push(`Revisión manual ${review.reviewedAt}: ${review.summary}`)
      } else if (review.decision === 'use-gtfs') {
        m.status = 'reviewed'
        m.position = [st.lon, st.lat]
        m.positionSource = 'gtfs'
        m.notes.push(`Revisión manual ${review.reviewedAt}: ${review.summary}`)
      } else {
        m.status = 'needs-review'
        m.notes.push(
          `Los nodos OSM han cambiado desde la revisión manual (${expected.join(',')} → ${m.anchors.join(',')}): revisar de nuevo`,
        )
      }
    } else if (m.status === 'matched' && (m.offset ?? 0) > REVIEW_DISTANCE) {
      m.status = 'needs-review'
      m.notes.push(
        `Coordenada GTFS a ${Math.round(m.offset!)} m de las paradas OSM y sin revisión manual`,
      )
    }
  }
  return result
}
