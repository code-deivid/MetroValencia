/**
 * Fase 2.1 — construye la red ferroviaria normalizada a partir del GTFS y de la extracción OSM.
 *
 * Uso: node scripts/network/build.ts
 * Entradas: data/raw/gtfs/metrovalencia.zip, data/interim/osm-rail.json (scripts/osm/extract.py),
 *           data/manual/lines.json, data/manual/stations.json, data/manual/transfers.json
 * Salidas:  data/build/web/<versión>/  (archivos para la aplicación; ver docs/data/red-ferroviaria.md)
 *           data/reports/network-build.json (detalle de la resolución, para revisión)
 */
import { createHash } from 'node:crypto'
import { readFileSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { meters, round, simplify } from '../lib/geo.ts'
import { loadGtfs } from '../lib/gtfs.ts'
import { readJson, writeJson } from '../lib/provenance.ts'
import {
  buildGraph,
  components,
  isRoutable,
  routeThroughStops,
  type DirectedEdge,
  type WayInput,
} from './graph.ts'
import { buildRender, type RenderSegment } from './render.ts'
import { licenseOf } from './licenses.ts'
import { buildSegments, groupCorridors, type VariantPathInput } from './segments.ts'
import {
  buildCalendar,
  buildVariants,
  classifyStations,
  type LineDef,
  type Variant,
} from './service.ts'
import {
  matchStations,
  type ManualStations,
  type OsmStopNode,
  type RouteRelation,
} from './stations.ts'
import { checkPlatforms, type PlatformRegister } from './platforms.ts'
import { buildTimetables, type TimetableIndex } from './timetable.ts'
import { buildTrips } from './trips.ts'
import { buildTransfers, type FootWay, type ManualTransfers } from './transfers.ts'

const started = performance.now()
const GTFS_ZIP = 'data/raw/gtfs/metrovalencia.zip'
const OSM_JSON = 'data/interim/osm-rail.json'
const OUT_ROOT = 'data/build/web'

interface OsmExtract {
  source: string
  dataTimestamp: string | null
  extractedAt: string
  relations: {
    id: number
    tags: Record<string, string>
    members: { type: string; ref: number; role: string }[]
    kind: string
  }[]
  ways: (WayInput & { member: boolean })[]
  futureWays: (WayInput & { member: boolean })[]
  stops: Record<string, OsmStopNode>
  footWays?: FootWay[]
}

// ── Entradas ────────────────────────────────────────────────────────────────────────────────
const gtfs = loadGtfs(GTFS_ZIP)
const osm = readJson<OsmExtract>(OSM_JSON)
const osmSource = readJson<{ sha256: string; md5: string; source: string; bytes: number }>(
  'data/raw/osm/SOURCE.json',
)
const { lines } = readJson<{ lines: LineDef[] }>('data/manual/lines.json')
const manualStations = readJson<ManualStations>('data/manual/stations.json')
const manualTransfers = readJson<ManualTransfers>('data/manual/transfers.json')
const gtfsSource = readJson<{
  gtfs: { dataset: string; license: string; napUpdated: string; sha256: string }
}>('data/manual/sources.json').gtfs
if (gtfsSource.sha256 !== gtfs.sha256)
  throw new Error(
    `El GTFS no coincide con data/manual/sources.json (${gtfs.sha256}). Si es una actualización, registra su procedencia allí.`,
  )
const lineByRef = new Map(lines.map((l) => [l.ref, l]))
for (const ref of new Set(gtfs.patterns.map((p) => p.line)))
  if (!lineByRef.has(ref))
    throw new Error(`Línea ${ref} del GTFS sin definir en data/manual/lines.json`)

const isNetwork = (tags: Record<string, string>) => /metrovalencia/i.test(tags.network ?? '')
const relations: RouteRelation[] = osm.relations
  .filter((r) => r.kind === 'route' && r.tags.type === 'route' && isNetwork(r.tags))
  .map((r) => ({
    id: r.id,
    ref: r.tags.ref ?? '',
    name: r.tags.name ?? '',
    stops: r.members.filter((m) => m.type === 'n' && m.role.startsWith('stop')).map((m) => m.ref),
    ways: r.members.filter((m) => m.type === 'w' && m.role === '').map((m) => m.ref),
  }))

// Las relaciones de Metrovalencia deben estar completas en el extracto (vías miembro presentes).
const extractedWays = new Set(osm.ways.map((w) => w.id))
const missingMembers = relations.flatMap((r) =>
  r.ways.filter((w) => !extractedWays.has(w)).map((w) => `${r.id}/${w}`),
)
if (missingMembers.length)
  throw new Error(
    `Vías de relaciones de Metrovalencia ausentes en el extracto: ${missingMembers.join(', ')}`,
  )

// ── Servicio (solo GTFS) ────────────────────────────────────────────────────────────────────
const gtfsPositions = new Map(
  [...gtfs.stops.values()].map((s) => [s.id, [s.lon, s.lat] as [number, number]]),
)
const { variants, ownStations } = buildVariants(gtfs, lines, gtfsPositions)
const stationIds = [...gtfs.stops.keys()].sort((a, b) => Number(a) - Number(b))
const stationClass = classifyStations(variants, stationIds)
const calendar = buildCalendar(gtfs)
const platformErrors = checkPlatforms(readJson<PlatformRegister>('data/manual/platforms.json'), {
  stations: new Set(stationIds.map((id) => `S${id}`)),
  variants: variants.map((v) => ({ ...v, stops: v.stops.map((s) => `S${s}`) })),
})
if (platformErrors.length)
  throw new Error(`Registro de vías no válido:\n${platformErrors.join('\n')}`)

// ── Estaciones ↔ OSM ────────────────────────────────────────────────────────────────────────
const linesOfStation = new Map<string, Set<string>>()
for (const v of variants)
  for (const s of v.stops)
    linesOfStation.set(s, (linesOfStation.get(s) ?? new Set()).add(v.line.slice(1)))
const lineSequences = new Map<string, string[][]>()
for (const v of variants)
  lineSequences.set(v.line.slice(1), [...(lineSequences.get(v.line.slice(1)) ?? []), v.stops])
const matches = matchStations(
  stationIds.map((id) => {
    const s = gtfs.stops.get(id)!
    return { id, name: s.name, lon: s.lon, lat: s.lat, lines: [...(linesOfStation.get(id) ?? [])] }
  }),
  relations,
  osm.stops,
  manualStations,
  lineSequences,
)

// ── Grafo ───────────────────────────────────────────────────────────────────────────────────
const memberWays = new Set(relations.flatMap((r) => r.ways))
const routable = osm.ways.filter((w) => isRoutable(w, memberWays.has(w.id)))
const graph = buildGraph(routable)
const comps = components(graph)
const relationsOfWay = new Map<number, number[]>()
for (const r of relations)
  for (const w of r.ways) relationsOfWay.set(w, [...(relationsOfWay.get(w) ?? []), r.id])
const relationById = new Map(relations.map((r) => [r.id, r]))
for (const m of matches.values()) {
  const missing = m.anchors.filter((a) => !graph.coords.has(a))
  if (missing.length) m.notes.push(`Anclas fuera del grafo: ${missing.join(',')}`)
  m.anchors = m.anchors.filter((a) => graph.coords.has(a))
}

/**
 * Coste de una arista para una variante: longitud × factor. Se prefieren, por este orden, las vías
 * de una relación de la propia línea en el mismo sentido, las del sentido contrario, las de otra
 * línea de la red y, por último, vías de ancho métrico sin relación (enlaces, agujas). Las vías de
 * servicio (apartaderos, ramales) se penalizan mucho; las playas de vías ni siquiera están en el grafo.
 */
function costFor(v: Variant): {
  cost: (e: DirectedEdge) => number
  sameDir: Set<number>
  ownRel: Set<number>
} {
  const ref = v.line.slice(1)
  const ownRel = new Set(relations.filter((r) => r.ref === ref).map((r) => r.id))
  const sameDir = new Set<number>()
  for (const id of ownRel) {
    const r = relationById.get(id)!
    const order = r.stops.map((n) => [...matches.values()].find((m) => m.anchors.includes(n))?.id)
    const idx = v.stops.map((s) => order.indexOf(s)).filter((i) => i >= 0)
    if (idx.length >= 2 && idx[0]! < idx.at(-1)!) sameDir.add(id)
  }
  const cost = (e: DirectedEdge) => {
    const rels = relationsOfWay.get(e.wayId) ?? []
    const way = graph.ways.get(e.wayId)!
    let factor: number
    if (rels.some((r) => sameDir.has(r))) factor = 1
    else if (rels.some((r) => ownRel.has(r))) factor = 1.25
    else if (rels.length) factor = 1.5
    else if (way.tags.service === 'crossover') factor = 2
    else if (way.tags.service) factor = 8
    else factor = 2.5
    return e.length * factor
  }
  return { cost, sameDir, ownRel }
}

// ── Resolución de variantes ─────────────────────────────────────────────────────────────────
type LegQuality = 'own-line' | 'network' | 'inferred' | 'approximate'
interface LegReport {
  from: string
  to: string
  straight: number
  length: number
  ratio: number
  quality: LegQuality
  /** Metros por vías de relaciones de la propia línea, de otras líneas de la red y sin relación. */
  ownLineMeters: number
  otherLineMeters: number
  nonNetworkMeters: number
  /** Velocidad comercial media del tramo (km/h) = longitud por vía / tiempo GTFS. */
  speed: number | null
}
interface VariantReport {
  id: string
  status: 'resolved' | 'partial-approximate' | 'unresolved'
  method: 'continuous' | 'per-leg'
  length: number
  legs: LegReport[]
  warnings: string[]
}

const MAX_RATIO = 2.5 // longitud por vía / distancia en línea recta por encima de la cual se rechaza un tramo
const anchorsOf = (id: string) => new Set(matches.get(id)!.anchors)
const position = (id: string) => matches.get(id)!.position
const paths: VariantPathInput[] = []
const reports: VariantReport[] = []

function legReport(
  from: string,
  to: string,
  edges: number[],
  ctx: ReturnType<typeof costFor>,
  seconds: number,
): LegReport {
  const length = edges.reduce((s, e) => s + graph.edges[e]!.length, 0)
  const straight = meters(position(from), position(to))
  let own = 0
  let network = 0
  let none = 0
  for (const e of edges) {
    const edge = graph.edges[e]!
    const rels = relationsOfWay.get(edge.wayId) ?? []
    if (rels.some((r) => ctx.ownRel.has(r))) own += edge.length
    else if (rels.length) network += edge.length
    else none += edge.length
  }
  const quality: LegQuality = none > 50 ? 'inferred' : network > 50 ? 'network' : 'own-line'
  const speed = seconds > 0 ? (length / seconds) * 3.6 : null
  return {
    from,
    to,
    straight,
    length,
    ratio: straight > 0 ? length / straight : 1,
    quality,
    ownLineMeters: Math.round(own),
    otherLineMeters: Math.round(network),
    nonNetworkMeters: Math.round(none),
    speed,
  }
}

for (const v of variants) {
  const ctx = costFor(v)
  const anchorSets = v.stops.map(anchorsOf)
  const report: VariantReport = {
    id: v.id,
    status: 'resolved',
    method: 'continuous',
    length: 0,
    legs: [],
    warnings: [],
  }
  const straightTotal = v.stops
    .slice(1)
    .reduce((s, id, i) => s + meters(position(v.stops[i]!), position(id)), 0)
  const missing = v.stops.filter((s) => !anchorSets[v.stops.indexOf(s)]!.size)
  let pieces: VariantPathInput['pieces'] = []

  const whole = missing.length
    ? null
    : routeThroughStops(graph, anchorSets, ctx.cost, straightTotal * 4 + 5000)
  if (whole) {
    const legs = v.stops.slice(1).map((to, i) => {
      const a = whole.stopEdge[i]! + 1
      const b = whole.stopEdge[i + 1]! + 1
      return legReport(v.stops[i]!, to, whole.edges.slice(a, b), ctx, v.legSeconds[i]!)
    })
    const bad = legs.filter((l) => l.ratio > MAX_RATIO && l.straight > 200)
    if (!bad.length) {
      pieces = [{ kind: 'edges', edges: whole.edges }]
      report.legs = legs
    } else
      report.warnings.push(
        `Recorrido continuo rechazado: ${bad.map((l) => `${l.from}→${l.to} ×${l.ratio.toFixed(1)}`).join(', ')}`,
      )
  } else if (!missing.length)
    report.warnings.push('Sin recorrido continuo en el grafo con continuidad de marcha')

  if (!pieces.length) {
    // Tramo a tramo: cada par de estaciones por separado; donde no hay vía fiable, conector aproximado.
    report.method = 'per-leg'
    for (let i = 0; i + 1 < v.stops.length; i++) {
      const from = v.stops[i]!
      const to = v.stops[i + 1]!
      const straight = meters(position(from), position(to))
      const leg =
        anchorSets[i]!.size && anchorSets[i + 1]!.size
          ? routeThroughStops(
              graph,
              [anchorSets[i]!, anchorSets[i + 1]!],
              ctx.cost,
              straight * 4 + 3000,
            )
          : null
      const lr = leg ? legReport(from, to, leg.edges, ctx, v.legSeconds[i]!) : null
      if (leg && lr && (lr.ratio <= MAX_RATIO || straight <= 200)) {
        pieces.push({ kind: 'edges', edges: leg.edges })
        report.legs.push(lr)
      } else {
        const a = position(from)
        const b = position(to)
        pieces.push({ kind: 'approximate', from, to, coords: [a, b] })
        report.legs.push({
          from,
          to,
          straight,
          length: straight,
          ratio: 1,
          quality: 'approximate',
          ownLineMeters: 0,
          otherLineMeters: 0,
          nonNetworkMeters: 0,
          speed: null,
        })
      }
    }
  }
  report.length = report.legs.reduce((s, l) => s + l.length, 0)
  const approx = report.legs.filter((l) => l.quality === 'approximate').length
  report.status =
    approx === 0 ? 'resolved' : approx === report.legs.length ? 'unresolved' : 'partial-approximate'
  paths.push({ variantId: v.id, pieces })
  reports.push(report)
}

// ── Tramos, corredores y estadísticas ───────────────────────────────────────────────────────
const anchorNodes = new Set([...matches.values()].flatMap((m) => m.anchors))
const { segments, refs } = buildSegments(graph, paths, anchorNodes)
const corridorOf = groupCorridors(segments)
const variantById = new Map(variants.map((v) => [v.id, v]))
const linesOf = (ids: string[], onlyOverview: boolean) =>
  [
    ...new Set(
      ids
        .map((id) => variantById.get(id)!)
        .filter((v) => !onlyOverview || v.overview)
        .map((v) => v.line),
    ),
  ].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))

// Kilómetros compartidos por combinación de líneas (vista general). Para no contar dos veces la
// doble vía, un tramo cuenta solo si lo recorre en sentido 0 una variante completa de la primera
// línea de la combinación; en vía única ambos sentidos usan el mismo tramo y cuenta una vez.
const sharedKm: Record<string, number> = {}
for (const s of segments) {
  if (s.quality !== 'osm') continue
  const ls = linesOf(s.variants, true)
  if (ls.length < 2) continue
  const counted = s.variants.some((id) => {
    const v = variantById.get(id)!
    return v.overview && v.line === ls[0] && v.direction === 0
  })
  if (counted) sharedKm[ls.join('+')] = (sharedKm[ls.join('+')] ?? 0) + s.length / 1000
}
const lineKm: Record<string, number> = {}
for (const s of segments) {
  if (s.quality !== 'osm') continue
  for (const l of linesOf(s.variants, true)) {
    const counted = s.variants.some((id) => {
      const v = variantById.get(id)!
      return v.overview && v.line === l && v.direction === 0
    })
    if (counted) lineKm[l] = (lineKm[l] ?? 0) + s.length / 1000
  }
}

// ── Salidas ─────────────────────────────────────────────────────────────────────────────────
const osmDate = (osm.dataTimestamp ?? osm.extractedAt).slice(0, 10).replace(/-/g, '')
/**
 * Formato de los archivos (r4: horarios por estación; r5: viajes por variante para el planificador). Los archivos publicados son inmutables (caché de un
 * año): si cambia su forma sin cambiar las fuentes, la versión tiene que cambiar también.
 */
const RENDER_FORMAT = 'r5'
const version = `g${gtfs.sha256.slice(0, 8)}-o${osmDate}-${RENDER_FORMAT}`
const outDir = join(OUT_ROOT, version)
rmSync(outDir, { recursive: true, force: true })
const PRECISION = 6 // ≈ 0,1 m
const SIMPLIFY_TOLERANCE = 0.5 // m; conserva extremos (continuidad) y la forma de las curvas

const lineOut = lines.map((l) => {
  const lv = variants.filter((v) => v.line === l.id)
  return {
    id: l.id,
    ref: l.ref,
    name: `Línia ${l.ref}`,
    mode: l.mode,
    color: l.color,
    textColor: textColorFor(l.color),
    termini: [
      ...new Set(lv.filter((v) => v.overview).flatMap((v) => [v.origin, v.destination])),
    ].sort((a, b) => Number(a) - Number(b)),
    destinations: mainDestinations(lv),
    ownStations: [...ownStations.get(l.id)!].sort((a, b) => Number(a) - Number(b)),
    variants: lv.map((v) => v.id),
  }
})

/**
 * Destinos principales de una línea, en dos extremos: [lado del eje 0, lado del eje 1]. Son los
 * extremos de sus variantes completas que no son parada intermedia de otra variante completa
 * (así una salida desde una estación de paso no se presenta como destino), por número de viajes.
 */
function mainDestinations(lv: Variant[]): [string[], string[]] {
  const full = lv.filter((v) => v.overview)
  const intermediate = new Set(full.flatMap((v) => v.stops.slice(1, -1)))
  const side = (ends: [string, number][]) => {
    const trips = new Map<string, number>()
    for (const [id, n] of ends) if (!intermediate.has(id)) trips.set(id, (trips.get(id) ?? 0) + n)
    return [...trips].sort((a, b) => b[1] - a[1] || Number(a[0]) - Number(b[0])).map(([id]) => id)
  }
  return [
    side(full.map((v) => [v.direction === 0 ? v.origin : v.destination, v.trips])),
    side(full.map((v) => [v.direction === 0 ? v.destination : v.origin, v.trips])),
  ]
}

function textColorFor(hex: string): string {
  const lum = (c: number) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  const n = parseInt(hex.slice(1), 16)
  const L = 0.2126 * lum((n >> 16) & 255) + 0.7152 * lum((n >> 8) & 255) + 0.0722 * lum(n & 255)
  const onWhite = 1.05 / (L + 0.05)
  const onBlack = (L + 0.05) / 0.05
  return onBlack >= onWhite ? '#1A1A1A' : '#FFFFFF'
}

const service = {
  lines: lineOut,
  stations: stationIds.map((id) => {
    const s = gtfs.stops.get(id)!
    const c = stationClass.get(id)!
    return {
      id: `S${id}`,
      gtfsStopId: id,
      name: s.name,
      zone: s.zone,
      lon: s.lon,
      lat: s.lat,
      kind: c.kind,
      lines: c.lines,
      occasionalLines: c.occasionalLines,
      reasons: c.reasons,
    }
  }),
  variants: variants.map((v) => ({
    ...v,
    stops: v.stops.map((s) => `S${s}`),
    origin: `S${v.origin}`,
    destination: `S${v.destination}`,
    foreignStops: v.foreignStops.map((s) => `S${s}`),
  })),
  calendar: { validFrom: gtfs.validFrom, validTo: gtfs.validTo, services: calendar },
}

const segmentFeatures = segments.map((s) => {
  const coords = round(
    s.quality === 'osm' ? simplify(s.coords, SIMPLIFY_TOLERANCE) : s.coords,
    PRECISION,
  )
  return {
    type: 'Feature',
    id: s.id,
    properties: {
      id: s.id,
      corridor: corridorOf.get(s.id) ?? null,
      lines: linesOf(s.variants, false),
      overviewLines: linesOf(s.variants, true),
      variants: s.variants.length,
      quality: s.quality,
      mode: s.mode,
      tunnel: s.tunnel,
      bridge: s.bridge,
      length: Math.round(s.length),
      osmWays: s.wayIds,
    },
    geometry: { type: 'LineString', coordinates: coords },
  }
})
const geometryFiles = {
  'geometry/segments.geojson': { type: 'FeatureCollection', features: segmentFeatures },
  'geometry/variant-paths.json': Object.fromEntries(
    [...refs].map(([id, list]) => [
      id,
      list.map((r) => (r.dir === 1 ? r.segment : `-${r.segment}`)),
    ]),
  ),
  'geometry/station-positions.json': Object.fromEntries(
    [...matches.values()].map((m) => {
      // Posición por línea (centro de sus paradas OSM en relaciones de esa línea): base de las cápsulas de correspondencia.
      const byLine: Record<string, number[]> = {}
      for (const l of lines) {
        const own = m.anchors.filter((a) =>
          relations.some((r) => r.ref === l.ref && r.stops.includes(a)),
        )
        if (!own.length) continue
        const pts = own.map((a) => [osm.stops[a]!.lon, osm.stops[a]!.lat] as [number, number])
        byLine[l.id] = round(
          [
            [
              pts.reduce((s, p) => s + p[0], 0) / pts.length,
              pts.reduce((s, p) => s + p[1], 0) / pts.length,
            ],
          ],
          PRECISION,
        )[0]!
      }
      return [
        `S${m.id}`,
        {
          position: round([m.position], PRECISION)[0],
          source: m.positionSource,
          status: m.status,
          byLine,
        },
      ]
    }),
  ),
}
// Geometría de representación de la vista general (carriles, transiciones, nodos de estación).
const stationPositions = geometryFiles['geometry/station-positions.json'] as unknown as Record<
  string,
  { position: [number, number]; byLine: Record<string, [number, number]> }
>
const render = buildRender({
  segments: new Map(
    segmentFeatures.map((f) => [
      f.id,
      {
        coords: f.geometry.coordinates as [number, number][],
        tunnel: f.properties.tunnel,
        mode: f.properties.mode,
      } satisfies RenderSegment,
    ]),
  ),
  paths: new Map(Object.entries(geometryFiles['geometry/variant-paths.json'])),
  variants: variants.map((v) => ({ ...v, stops: v.stops.map((s) => `S${s}`) })),
  stationPoint: (s, l) => stationPositions[s]!.byLine[l] ?? stationPositions[s]!.position,
  lineOrder: lines.map((l) => l.id),
})
const renderFiles = {
  'geometry/render-lanes.geojson': {
    type: 'FeatureCollection',
    features: render.paths.map(({ coords, ...properties }) => ({
      type: 'Feature',
      properties,
      geometry: { type: 'LineString', coordinates: round(coords, PRECISION) },
    })),
  },
  'geometry/render-stations.geojson': {
    type: 'FeatureCollection',
    features: render.stations.map(({ coords, ...properties }) => ({
      type: 'Feature',
      properties,
      geometry: { type: 'Point', coordinates: round([coords], PRECISION)[0] },
    })),
  },
}
Object.assign(geometryFiles, renderFiles)

// ── Conexiones a pie (registro manual con fuente oficial; pasillos de OSM) ──────────────────
const symbolPoint = new Map(render.stations.map((s) => [s.station, s.coords]))
const transfers = buildTransfers(
  manualTransfers,
  (id) => gtfs.stops.get(id)?.name,
  (station) => symbolPoint.get(station),
  new Map((osm.footWays ?? []).map((w) => [w.id, w])),
)
Object.assign(geometryFiles, {
  'geometry/transfers.geojson': {
    type: 'FeatureCollection',
    features: transfers.geometries.map(({ coords, ...properties }) => ({
      type: 'Feature',
      id: properties.id,
      properties,
      geometry: { type: 'LineString', coordinates: round(coords, PRECISION) },
    })),
  },
})

// ── Horarios por estación ───────────────────────────────────────────────────────────────────
// Su índice va aparte: el manifiesto se descarga al abrir la aplicación y los horarios, no.
const timetableIndex: TimetableIndex = { files: {} }
for (const [station, timetable] of buildTimetables(gtfs)) {
  const name = `timetable/${station}.json`
  writeJson(join(outDir, name), timetable, false)
  const buffer = readFileSync(join(outDir, name))
  timetableIndex.files[name] = {
    bytes: buffer.length,
    sha256: createHash('sha256').update(buffer).digest('hex'),
  }
}

const serviceFiles = {
  'service/lines.json': service.lines,
  'service/stations.json': service.stations,
  'service/variants.json': service.variants,
  'service/calendar.json': service.calendar,
  // Cada viaje con su hora en todas sus paradas: el planificador con horarios (Entrega F).
  'service/trips.json': buildTrips(gtfs).file,
  'service/transfers.json': transfers.records,
  'timetable/index.json': timetableIndex,
}

const fileInfo: Record<string, { bytes: number; sha256: string; license: string }> = {}
for (const [name, data] of Object.entries({ ...serviceFiles, ...geometryFiles })) {
  const path = join(outDir, name)
  writeJson(path, data, false)
  const buffer = readFileSync(path)
  fileInfo[name] = {
    bytes: statSync(path).size,
    sha256: createHash('sha256').update(buffer).digest('hex'),
    license: licenseOf(name),
  }
}
const manifest = {
  version,
  generatedAt: new Date().toISOString(),
  sources: {
    gtfs: {
      file: 'metrovalencia.zip',
      dataset: gtfsSource.dataset,
      license: gtfsSource.license,
      napUpdated: gtfsSource.napUpdated,
      sha256: gtfs.sha256,
      validFrom: gtfs.validFrom,
      validTo: gtfs.validTo,
      attribution:
        'Datos: MITRAMS — Punto de Acceso Nacional (NAP), datos procesados. Powered by MITRAMS',
      attributionUrl: 'https://www.transportes.gob.es',
    },
    osm: {
      source: osmSource.source,
      sha256: osmSource.sha256,
      dataTimestamp: osm.dataTimestamp,
      attribution: '© colaboradores de OpenStreetMap',
      license: 'ODbL 1.0',
      url: 'https://www.openstreetmap.org/copyright',
    },
    manual: [
      'data/manual/lines.json',
      'data/manual/stations.json',
      'data/manual/transfers.json',
      'data/manual/platforms.json',
      'data/manual/sources.json',
    ],
  },
  licenses: {
    'service/*':
      'Derivado del GTFS de Metrovalencia publicado en el NAP (MITRAMS), con colores del registro manual. Sin datos de OSM.',
    'service/transfers.json':
      'Registro propio de conexiones a pie a partir de información pública de FGV y la Generalitat; cada registro cita sus fuentes. Sin datos del GTFS salvo identificadores.',
    'timetable/*':
      'Derivado del GTFS de Metrovalencia publicado en el NAP (MITRAMS): salidas programadas por estación. timetable/index.json enumera los archivos. Sin datos de OSM.',
    'geometry/*':
      'Base de datos derivada de OpenStreetMap, ODbL 1.0. Contiene identificadores de estaciones y variantes del GTFS solo como claves de unión.',
  },
  files: fileInfo,
}
writeJson(join(outDir, 'manifest.json'), manifest)
writeJson(join(OUT_ROOT, 'latest.json'), { version })

// ── Informe ─────────────────────────────────────────────────────────────────────────────────
const elapsed = (performance.now() - started) / 1000
const routeKm = segments.filter((s) => s.quality === 'osm').reduce((s, x) => s + x.length, 0) / 1000
const lons = segments.flatMap((s) => s.coords.map((c) => c[0]))
const lats = segments.flatMap((s) => s.coords.map((c) => c[1]))
const summary = {
  version,
  elapsedSeconds: Number(elapsed.toFixed(1)),
  inputs: {
    gtfsBytes: statSync(GTFS_ZIP).size,
    osmPbfBytes: osmSource.bytes,
    osmInterimBytes: statSync(OSM_JSON).size,
  },
  osm: {
    routeRelations: relations.length,
    memberWays: new Set(relations.flatMap((r) => r.ways)).size,
    missingMemberWays: 0,
  },
  graph: {
    ways: routable.length,
    nodes: graph.coords.size,
    directedEdges: graph.edges.length,
    components: comps.length,
    largestComponentNodes: comps[0]?.length ?? 0,
  },
  stations: {
    total: matches.size,
    byStatus: count([...matches.values()].map((m) => m.status)),
    byMethod: count([...matches.values()].map((m) => m.method ?? 'none')),
    byKind: count([...stationClass.values()].map((c) => c.kind)),
  },
  variants: {
    total: variants.length,
    byStatus: count(reports.map((r) => r.status)),
    byMethod: count(reports.map((r) => r.method)),
    byRole: count(variants.map((v) => v.role)),
    overview: variants.filter((v) => v.overview).length,
    legsByQuality: count(reports.flatMap((r) => r.legs.map((l) => l.quality))),
  },
  segments: {
    total: segments.length,
    osm: segments.filter((s) => s.quality === 'osm').length,
    approximate: segments.filter((s) => s.quality === 'approximate').length,
    corridors: new Set(corridorOf.values()).size,
    trackKm: Number(routeKm.toFixed(2)),
    lineKmDirection0: Object.fromEntries(
      Object.entries(lineKm).map(([k, v]) => [k, Number(v.toFixed(2))]),
    ),
    tunnelKm: Number(
      (segments.filter((s) => s.tunnel).reduce((s, x) => s + x.length, 0) / 1000).toFixed(2),
    ),
    bridgeKm: Number(
      (segments.filter((s) => s.bridge).reduce((s, x) => s + x.length, 0) / 1000).toFixed(2),
    ),
    sharedKm: Object.fromEntries(
      Object.entries(sharedKm)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => [k, Number(v.toFixed(2))]),
    ),
  },
  coverage: { bbox: [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)] },
  timetables: {
    files: Object.keys(timetableIndex.files).length,
    bytes: Object.values(timetableIndex.files).reduce((s, f) => s + f.bytes, 0),
  },
  outputs: Object.fromEntries(Object.entries(fileInfo).map(([k, v]) => [k, v.bytes])),
}
function count(values: string[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const v of values) out[v] = (out[v] ?? 0) + 1
  return out
}
writeJson('data/reports/network-build.json', {
  summary,
  stations: [...matches.values()].filter(
    (m) => m.status !== 'matched' || m.method !== 'name' || (m.offset ?? 0) > 50,
  ),
  stationOffsets: [...matches.values()].map((m) => ({
    id: m.id,
    name: gtfs.stops.get(m.id)!.name,
    offset: m.offset === null ? null : Math.round(m.offset),
    status: m.status,
    anchors: m.anchors,
  })),
  variants: reports.map((r) => ({
    ...r,
    legs: r.legs.map((l) => ({
      ...l,
      straight: Math.round(l.straight),
      length: Math.round(l.length),
      ratio: Number(l.ratio.toFixed(2)),
      speed: l.speed === null ? null : Number(l.speed.toFixed(1)),
    })),
  })),
})
console.log(JSON.stringify(summary, null, 2))
