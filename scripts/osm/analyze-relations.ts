/**
 * Investigación (Fase 2.1): cobertura de las relaciones de OpenStreetMap de Metrovalencia
 * frente al GTFS oficial. No genera datos para la aplicación.
 *
 * Uso: node scripts/osm/analyze-relations.ts <overpass.json> [directorio-gtfs] [salida.json]
 *   <overpass.json>: respuesta de Overpass con `relation(...); out body; way(r); out tags geom; node(r); out;`
 *   (consulta en scripts/osm/relations.overpassql). Datos © colaboradores de OpenStreetMap, ODbL.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const [input, gtfsDir = 'data/raw/gtfs', out = 'data/reports/osm-relations.json'] =
  process.argv.slice(2)
if (!input) throw new Error('Falta el JSON de Overpass')

type Tags = Record<string, string>
type Member = { type: 'node' | 'way' | 'relation'; ref: number; role: string }
type El =
  | { type: 'relation'; id: number; tags: Tags; members: Member[] }
  | {
      type: 'way'
      id: number
      tags: Tags
      geometry: { lat: number; lon: number }[]
      nodes?: number[]
    }
  | { type: 'node'; id: number; lat: number; lon: number; tags?: Tags }

const data = JSON.parse(readFileSync(input, 'utf8')) as {
  osm3s?: { timestamp_osm_base?: string }
  elements: El[]
}
const rels = data.elements.filter(
  (e): e is Extract<El, { type: 'relation' }> => e.type === 'relation',
)
const ways = new Map(
  data.elements
    .filter((e): e is Extract<El, { type: 'way' }> => e.type === 'way')
    .map((w) => [w.id, w]),
)
const nodes = new Map(
  data.elements
    .filter((e): e is Extract<El, { type: 'node' }> => e.type === 'node')
    .map((n) => [n.id, n]),
)

const meters = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const rad = Math.PI / 180
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad)
  const y = (b.lat - a.lat) * rad
  return Math.hypot(x, y) * 6371008.8
}
const wayLength = (w: { geometry: { lat: number; lon: number }[] }) =>
  w.geometry.reduce((s, p, i, g) => (i ? s + meters(g[i - 1]!, p) : 0), 0)
const ends = (w: { geometry: { lat: number; lon: number }[] }) => [
  w.geometry[0]!,
  w.geometry.at(-1)!,
]
const same = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => meters(a, b) < 1

/** Distancia de un punto a una vía (mínimo sobre sus segmentos, proyección plana local). */
function distToWay(
  p: { lat: number; lon: number },
  w: { geometry: { lat: number; lon: number }[] },
) {
  let best = Infinity
  const k = Math.cos((p.lat * Math.PI) / 180)
  for (let i = 0; i < w.geometry.length - 1; i++) {
    const a = w.geometry[i]!
    const b = w.geometry[i + 1]!
    const ax = a.lon * k,
      ay = a.lat,
      bx = b.lon * k,
      by = b.lat,
      px = p.lon * k,
      py = p.lat
    const dx = bx - ax,
      dy = by - ay
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, meters(p, { lat: ay + t * dy, lon: (ax + t * dx) / k }))
  }
  return best
}

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

// ---------- Por relación ----------
const relReport = rels.map((r) => {
  const wayMembers = r.members.filter((m) => m.type === 'way' && !/platform/.test(m.role))
  const chain = wayMembers.map((m) => ways.get(m.ref)).filter((w) => w !== undefined)
  let gaps = 0
  for (let i = 1; i < chain.length; i++) {
    const [a0, a1] = ends(chain[i - 1]!)
    const [b0, b1] = ends(chain[i]!)
    if (!(same(a1!, b0!) || same(a1!, b1!) || same(a0!, b0!) || same(a0!, b1!))) gaps++
  }
  const railway: Record<string, number> = {}
  let length = 0
  let tunnel = 0
  let bridge = 0
  for (const w of chain) {
    const l = wayLength(w)
    length += l
    railway[w.tags.railway ?? '—'] =
      Math.round(((railway[w.tags.railway ?? '—'] ?? 0) + l / 1000) * 100) / 100
    if (w.tags.tunnel === 'yes' || w.tags.tunnel === 'building_passage' || w.tags.covered === 'yes')
      tunnel += l
    if (w.tags.bridge === 'yes') bridge += l
  }
  const stopsRole = r.members.filter((m) => m.type === 'node' && /^stop/.test(m.role))
  return {
    id: r.id,
    ref: r.tags.ref,
    route: r.tags.route,
    name: r.tags.name,
    colour: r.tags.colour ?? null,
    ptv: r.tags['public_transport:version'] ?? null,
    ways: chain.length,
    missingWays: wayMembers.length - chain.length,
    gaps,
    lengthKm: +(length / 1000).toFixed(2),
    tunnelKm: +(tunnel / 1000).toFixed(2),
    bridgeKm: +(bridge / 1000).toFixed(2),
    railwayKm: railway,
    stops: stopsRole.length,
    stopNames: stopsRole.map((m) => nodes.get(m.ref)?.tags?.name ?? `?${m.ref}`),
  }
})

// ---------- Infraestructura compartida ----------
const linesByWay = new Map<number, Set<string>>()
for (const r of rels)
  for (const m of r.members)
    if (m.type === 'way' && !/platform/.test(m.role)) {
      const s = linesByWay.get(m.ref) ?? new Set()
      s.add(r.tags.ref ?? '?')
      linesByWay.set(m.ref, s)
    }
const shared: Record<string, number> = {}
for (const [id, ls] of linesByWay) {
  if (ls.size < 2) continue
  const w = ways.get(id)
  if (!w) continue
  const key = [...ls].sort((a, b) => +a - +b).join('+')
  shared[key] = +((shared[key] ?? 0) + wayLength(w) / 1000).toFixed(2)
}

// ---------- Correspondencia con el GTFS ----------
const csv = (f: string) => {
  const [h = '', ...l] = readFileSync(join(gtfsDir, f), 'utf8').trim().split(/\r?\n/)
  const k = h.split(',')
  return l.map(
    (x) =>
      Object.fromEntries(k.map((kk, i) => [kk, x.split(',')[i] ?? ''])) as Record<string, string>,
  )
}
const gStops = csv('stops.txt')
const gRoutes = new Map(csv('routes.txt').map((r) => [r.route_id, r.route_short_name]))
const tripLine = new Map(csv('trips.txt').map((t) => [t.trip_id, gRoutes.get(t.route_id!) ?? '?']))
const stopLines = new Map<string, Set<string>>()
for (const st of csv('stop_times.txt')) {
  const s = stopLines.get(st.stop_id!) ?? new Set()
  s.add(tripLine.get(st.trip_id!) ?? '?')
  stopLines.set(st.stop_id!, s)
}

const osmStops = rels.flatMap((r) =>
  r.members
    .filter((m) => m.type === 'node' && /^stop/.test(m.role))
    .map((m) => ({ line: r.tags.ref ?? '?', node: nodes.get(m.ref) }))
    .filter((x) => x.node),
)
const stopMatch = gStops.map((s) => {
  const p = { lat: +s.stop_lat!, lon: +s.stop_lon! }
  const lines = [...(stopLines.get(s.stop_id!) ?? [])].sort((a, b) => +a - +b)
  let best: { name: string; d: number; id: number } | null = null
  for (const o of osmStops) {
    if (!lines.includes(o.line)) continue
    const d = meters(p, o.node!)
    if (!best || d < best.d) best = { name: o.node!.tags?.name ?? '', d, id: o.node!.id }
  }
  // Distancia al trazado de cada línea que la sirve
  const trackDist = Object.fromEntries(
    lines.map((l) => {
      const lw = rels
        .filter((r) => r.tags.ref === l)
        .flatMap((r) => r.members.filter((m) => m.type === 'way'))
      const d = Math.min(
        ...lw
          .map((m) => ways.get(m.ref))
          .filter((w) => w)
          .map((w) => distToWay(p, w!)),
      )
      return [l, Math.round(d)]
    }),
  )
  return {
    stopId: s.stop_id,
    gtfsName: s.stop_name,
    lines,
    osmStopName: best?.name ?? null,
    osmStopNode: best?.id ?? null,
    distanceM: best ? Math.round(best.d) : null,
    nameMatches: best ? norm(best.name) === norm(s.stop_name!) : false,
    trackDistanceM: trackDist,
  }
})
const unmatched = stopMatch.filter((m) => m.distanceM === null || m.distanceM > 150)
const nameMismatch = stopMatch.filter(
  (m) => m.distanceM !== null && m.distanceM <= 150 && !m.nameMatches,
)
const offTrack = stopMatch.filter((m) => Object.values(m.trackDistanceM).some((d) => d > 60))

const report = {
  generatedAt: new Date().toISOString(),
  osmDataTimestamp: data.osm3s?.timestamp_osm_base ?? null,
  license: 'Datos © colaboradores de OpenStreetMap, ODbL 1.0',
  relations: relReport,
  sharedTrackKm: shared,
  gtfsStopMatching: {
    gtfsStops: gStops.length,
    matchedWithin50m: stopMatch.filter((m) => m.distanceM !== null && m.distanceM <= 50).length,
    matchedWithin150m: stopMatch.filter((m) => m.distanceM !== null && m.distanceM <= 150).length,
    unmatched: unmatched.map((m) => ({
      stop: m.gtfsName,
      lines: m.lines,
      nearest: m.osmStopName,
      d: m.distanceM,
    })),
    nameMismatches: nameMismatch.map((m) => ({
      gtfs: m.gtfsName,
      osm: m.osmStopName,
      d: m.distanceM,
    })),
    stopsOver60mFromTheirLineTrack: offTrack.map((m) => ({
      stop: m.gtfsName,
      track: m.trackDistanceM,
    })),
  },
  stops: stopMatch,
}
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, JSON.stringify(report, null, 2) + '\n')
console.log(`Informe escrito en ${out}`)
