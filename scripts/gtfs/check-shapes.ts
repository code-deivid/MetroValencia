/**
 * Comprueba la coherencia entre cada viaje y su shape: sentido y distancia de las paradas
 * al trazado. Uso: node scripts/gtfs/check-shapes.ts [directorio-gtfs]
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2] ?? 'data/raw/gtfs'
const rd = (f: string) => {
  const [h = '', ...l] = readFileSync(join(dir, f), 'utf8').trim().split(/\r?\n/)
  const k = h.split(',')
  return l.map((x) => {
    const c = x.split(',')
    return Object.fromEntries(k.map((kk, i) => [kk, c[i] ?? ''])) as Record<string, string>
  })
}
const toXY = (lat: number, lon: number) => [
  lon * 111320 * Math.cos((39.47 * Math.PI) / 180),
  lat * 110540,
]
const stops = new Map(rd('stops.txt').map((s) => [s.stop_id, toXY(+s.stop_lat!, +s.stop_lon!)]))
const shapes = new Map<string, { s: number; p: number[] }[]>()
for (const r of rd('shapes.txt')) {
  const list = shapes.get(r.shape_id!) ?? []
  list.push({ s: +r.shape_pt_sequence!, p: toXY(+r.shape_pt_lat!, +r.shape_pt_lon!) })
  shapes.set(r.shape_id!, list)
}
const lines = new Map<string, number[][]>()
for (const [id, l] of shapes)
  lines.set(
    id,
    l.sort((a, b) => a.s - b.s).map((x) => x.p),
  )

/** Distancia de un punto a la polilínea y posición (índice fraccional) de su proyección. */
function project(p: number[], line: number[][]) {
  let best = { d: Infinity, at: 0 }
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = line[i]!
    const [bx, by] = line[i + 1]!
    const dx = bx! - ax!
    const dy = by! - ay!
    const len2 = dx * dx + dy * dy || 1
    const t = Math.max(0, Math.min(1, ((p[0]! - ax!) * dx + (p[1]! - ay!) * dy) / len2))
    const d = Math.hypot(p[0]! - (ax! + t * dx), p[1]! - (ay! + t * dy))
    if (d < best.d) best = { d, at: i + t }
  }
  return best
}

const routes = new Map(rd('routes.txt').map((r) => [r.route_id, r.route_short_name]))
const trips = rd('trips.txt')
const stByTrip = new Map<string, string[]>()
for (const st of rd('stop_times.txt').sort((a, b) => +a.stop_sequence! - +b.stop_sequence!)) {
  const l = stByTrip.get(st.trip_id!) ?? []
  l.push(st.stop_id!)
  stByTrip.set(st.trip_id!, l)
}
const seen = new Map<
  string,
  { trips: number; reversed: boolean; maxOff: number; off100: number; n: number; line: string }
>()
for (const t of trips) {
  const seq = stByTrip.get(t.trip_id!) ?? []
  const key = `${t.shape_id}|${seq.join('>')}`
  const rec = seen.get(key)
  if (rec) {
    rec.trips++
    continue
  }
  const line = lines.get(t.shape_id!)!
  const proj = seq.map((s) => project(stops.get(s)!, line))
  const reversed = proj.length > 1 && proj.at(-1)!.at < proj[0]!.at
  const offs = proj.map((p) => p.d)
  seen.set(key, {
    trips: 1,
    reversed,
    maxOff: Math.round(Math.max(...offs)),
    off100: offs.filter((d) => d > 100).length,
    n: seq.length,
    line: routes.get(t.route_id!) ?? '?',
  })
}
let tripsReversed = 0
let tripsOffShape = 0
let total = 0
const byLine = new Map<
  string,
  { trips: number; reversed: number; offShape: number; worst: number }
>()
for (const r of seen.values()) {
  total += r.trips
  if (r.reversed) tripsReversed += r.trips
  if (r.off100 > 0) tripsOffShape += r.trips
  const b = byLine.get(r.line) ?? { trips: 0, reversed: 0, offShape: 0, worst: 0 }
  b.trips += r.trips
  if (r.reversed) b.reversed += r.trips
  if (r.off100 > 0) b.offShape += r.trips
  b.worst = Math.max(b.worst, r.maxOff)
  byLine.set(r.line, b)
}
console.log({
  trips: total,
  tripsWhoseShapeRunsBackwards: tripsReversed,
  tripsWithAStopOver100mFromShape: tripsOffShape,
})
console.table(Object.fromEntries([...byLine].sort((a, b) => +a[0] - +b[0])))
