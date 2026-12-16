/**
 * Análisis reproducible del GTFS de Metrovalencia (Fase 2.1).
 *
 * Uso: node scripts/gtfs/analyze.ts [directorio-gtfs] [salida.json]
 *   por defecto lee data/raw/gtfs/ y escribe data/reports/gtfs-analysis.json
 *
 * Solo lee y describe el feed: no corrige ni inventa datos. Sin dependencias externas
 * (el feed no usa comillas en ningún archivo; se comprueba y se aborta si aparecen).
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const dir = process.argv[2] ?? 'data/raw/gtfs'
const out = process.argv[3] ?? 'data/reports/gtfs-analysis.json'

type Row = Record<string, string>

function readCsv(name: string): Row[] {
  const path = join(dir, name)
  if (!existsSync(path)) return []
  const text = readFileSync(path, 'utf8').replace(/^﻿/, '')
  if (text.includes('"')) throw new Error(`${name}: contiene comillas; usar un parser CSV completo`)
  const lines = text.split(/\r?\n/).filter((l) => l.length > 0)
  const header = (lines.shift() ?? '').split(',').map((h) => h.trim())
  return lines.map((line) => {
    const cells = line.split(',')
    if (cells.length !== header.length)
      throw new Error(`${name}: fila con ${cells.length} columnas`)
    return Object.fromEntries(header.map((h, i) => [h, cells[i] ?? '']))
  })
}

function headerOf(name: string): string[] {
  const path = join(dir, name)
  if (!existsSync(path)) return []
  return (readFileSync(path, 'utf8').split(/\r?\n/)[0] ?? '').split(',').map((h) => h.trim())
}

/** Distancia en metros (haversine). */
function meters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371008.8
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return 2 * r * Math.asin(Math.sqrt(a))
}

function seconds(hms: string): number {
  const [h = 0, m = 0, s = 0] = hms.trim().split(':').map(Number)
  return h * 3600 + m * 60 + s
}

const countBy = <T>(items: T[], key: (t: T) => string) => {
  const m = new Map<string, number>()
  for (const it of items) m.set(key(it), (m.get(key(it)) ?? 0) + 1)
  return Object.fromEntries([...m].sort((a, b) => b[1] - a[1]))
}

// ---------- Carga ----------
const files = [
  'agency.txt',
  'stops.txt',
  'routes.txt',
  'trips.txt',
  'stop_times.txt',
  'calendar.txt',
  'calendar_dates.txt',
  'shapes.txt',
  'transfers.txt',
  'feed_info.txt',
  'frequencies.txt',
  'fare_attributes.txt',
  'pathways.txt',
  'levels.txt',
]
const zipPath = join(dir, 'metrovalencia.zip')
const integrity = {
  zipSha256: existsSync(zipPath)
    ? createHash('sha256').update(readFileSync(zipPath)).digest('hex')
    : null,
  present: files.filter((f) => existsSync(join(dir, f))),
  absent: files.filter((f) => !existsSync(join(dir, f))),
  headers: Object.fromEntries(
    files.filter((f) => existsSync(join(dir, f))).map((f) => [f, headerOf(f)]),
  ),
}

const agency = readCsv('agency.txt')
const stops = readCsv('stops.txt')
const routes = readCsv('routes.txt')
const trips = readCsv('trips.txt')
const stopTimes = readCsv('stop_times.txt')
const calendar = readCsv('calendar.txt').map((r) =>
  Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.trim()])),
)
const calendarDates = readCsv('calendar_dates.txt')
const shapes = readCsv('shapes.txt')

const stopById = new Map(stops.map((s) => [s.stop_id, s]))
const routeById = new Map(routes.map((r) => [r.route_id, r]))
const name = (id: string) => stopById.get(id)?.stop_name ?? `?${id}`

// ---------- Paradas ----------
const byName = new Map<string, string[]>()
for (const s of stops) byName.set(s.stop_name, [...(byName.get(s.stop_name) ?? []), s.stop_id])
let minDist = { d: Infinity, a: '', b: '' }
const closePairs: { a: string; b: string; meters: number }[] = []
for (let i = 0; i < stops.length; i++) {
  for (let j = i + 1; j < stops.length; j++) {
    const a = stops[i]!
    const b = stops[j]!
    const d = meters(+a.stop_lat, +a.stop_lon, +b.stop_lat, +b.stop_lon)
    if (d < minDist.d) minDist = { d, a: a.stop_name, b: b.stop_name }
    if (d < 150)
      closePairs.push({
        a: `${a.stop_name} (${a.stop_id})`,
        b: `${b.stop_name} (${b.stop_id})`,
        meters: Math.round(d),
      })
  }
}

// ---------- Rutas y líneas comerciales ----------
const lines = new Map<string, Row[]>()
for (const r of routes) lines.set(r.route_short_name, [...(lines.get(r.route_short_name) ?? []), r])
const routeIdPattern = /^V(\d+)-(\d+)-(\d+)$/
const routeIdMismatch = routes.filter((r) => {
  const m = routeIdPattern.exec(r.route_id)
  return !m || m[1] !== r.route_short_name
})

// ---------- Viajes y patrones ----------
const timesByTrip = new Map<string, Row[]>()
for (const st of stopTimes) {
  const list = timesByTrip.get(st.trip_id)
  if (list) list.push(st)
  else timesByTrip.set(st.trip_id, [st])
}
for (const list of timesByTrip.values()) list.sort((a, b) => +a.stop_sequence - +b.stop_sequence)

const issues = {
  tripsWithoutStopTimes: 0,
  tripsWithOneStop: 0,
  nonMonotonicTimes: 0,
  arrivalAfterDeparture: 0,
  repeatedStopInTrip: 0,
  sequenceGaps: 0,
  unknownStopIds: new Set<string>(),
  unknownRouteIds: new Set<string>(),
  unknownServiceIds: new Set<string>(),
  unknownShapeIds: new Set<string>(),
  headsignNotLastStop: 0,
}
const serviceIds = new Set([
  ...calendar.map((c) => c.service_id),
  ...calendarDates.map((c) => c.service_id),
])
const shapeIds = new Set(shapes.map((s) => s.shape_id))
let maxTime = 0
let minTime = Infinity

type Pattern = {
  line: string
  stops: string[]
  trips: number
  routeIds: Set<string>
  headsigns: Set<string>
  shapes: Set<string>
}
const patterns = new Map<string, Pattern>()
const stopLines = new Map<string, Set<string>>()

for (const t of trips) {
  if (!routeById.has(t.route_id)) issues.unknownRouteIds.add(t.route_id)
  if (!serviceIds.has(t.service_id)) issues.unknownServiceIds.add(t.service_id)
  if (t.shape_id && !shapeIds.has(t.shape_id)) issues.unknownShapeIds.add(t.shape_id)
  const st = timesByTrip.get(t.trip_id)
  if (!st) {
    issues.tripsWithoutStopTimes++
    continue
  }
  if (st.length < 2) issues.tripsWithOneStop++
  const line = routeById.get(t.route_id)?.route_short_name ?? '?'
  const seen = new Set<string>()
  let prev = -1
  st.forEach((s, i) => {
    if (!stopById.has(s.stop_id)) issues.unknownStopIds.add(s.stop_id)
    if (seen.has(s.stop_id)) issues.repeatedStopInTrip++
    seen.add(s.stop_id)
    const arr = seconds(s.arrival_time)
    const dep = seconds(s.departure_time)
    if (arr > dep) issues.arrivalAfterDeparture++
    if (arr < prev) issues.nonMonotonicTimes++
    prev = dep
    maxTime = Math.max(maxTime, dep)
    minTime = Math.min(minTime, arr)
    if (i > 0 && +s.stop_sequence !== +st[i - 1]!.stop_sequence + 1) issues.sequenceGaps++
    const set = stopLines.get(s.stop_id) ?? new Set()
    set.add(line)
    stopLines.set(s.stop_id, set)
  })
  const last = st.at(-1)
  if (last && name(last.stop_id) !== t.trip_headsign) issues.headsignNotLastStop++
  const key = `${line}|${st.map((s) => s.stop_id).join('>')}`
  const p = patterns.get(key) ?? {
    line,
    stops: st.map((s) => s.stop_id),
    trips: 0,
    routeIds: new Set(),
    headsigns: new Set(),
    shapes: new Set(),
  }
  p.trips++
  p.routeIds.add(t.route_id)
  p.headsigns.add(t.trip_headsign)
  p.shapes.add(t.shape_id)
  patterns.set(key, p)
}

const usedStops = new Set(stopTimes.map((s) => s.stop_id))
const fmt = (sec: number) =>
  `${String(Math.floor(sec / 3600)).padStart(2, '0')}:${String(Math.floor((sec % 3600) / 60)).padStart(2, '0')}`

// Patrones agrupados por línea comercial
const linesReport = [...lines.entries()]
  .sort((a, b) => Number(a[0]) - Number(b[0]))
  .map(([line, rs]) => {
    const pats = [...patterns.values()]
      .filter((p) => p.line === line)
      .sort((a, b) => b.trips - a.trips)
    const lineTrips = trips.filter((t) => routeById.get(t.route_id)?.route_short_name === line)
    const lineStops = new Set(pats.flatMap((p) => p.stops))
    return {
      line,
      routeIds: rs.length,
      colors: countBy(rs, (r) => `${r.route_color}/${r.route_text_color}`),
      routeTypes: countBy(rs, (r) => r.route_type),
      longNames: [...new Set(rs.map((r) => r.route_long_name))],
      trips: lineTrips.length,
      stops: lineStops.size,
      headsigns: countBy(lineTrips, (t) => t.trip_headsign),
      shapes: [...new Set(lineTrips.map((t) => t.shape_id))].sort((a, b) => +a - +b),
      patterns: pats.map((p) => ({
        trips: p.trips,
        from: name(p.stops[0]!),
        to: name(p.stops.at(-1)!),
        stops: p.stops.length,
        headsigns: [...p.headsigns],
        shapes: [...p.shapes],
      })),
    }
  })

// ---------- Correspondencias (paradas servidas por varias líneas) ----------
const interchanges = [...stopLines.entries()]
  .filter(([, ls]) => ls.size > 1)
  .map(([id, ls]) => ({ stop: name(id), stopId: id, lines: [...ls].sort((a, b) => +a - +b) }))
  .sort((a, b) => b.lines.length - a.lines.length || a.stop.localeCompare(b.stop))

// ---------- Calendario ----------
const allDates = new Set<string>()
for (const c of calendar) {
  allDates.add(c.start_date)
  allDates.add(c.end_date)
}
for (const c of calendarDates) allDates.add(c.date)
const sortedDates = [...allDates].sort()
const weekdayFlags = calendar.map((c) =>
  ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
    .map((d) => c[d])
    .join(''),
)
const tripsPerService = countBy(trips, (t) => t.service_id)
const datesPerService = new Map<string, string[]>()
for (const c of calendarDates)
  if (c.exception_type === '1')
    datesPerService.set(c.service_id, [...(datesPerService.get(c.service_id) ?? []), c.date])
const services = [...serviceIds].map((id) => {
  const cal = calendar.find((c) => c.service_id === id)
  const added = datesPerService.get(id) ?? []
  const removed = calendarDates
    .filter((c) => c.service_id === id && c.exception_type === '2')
    .map((c) => c.date)
  return {
    serviceId: id,
    trips: tripsPerService[id] ?? 0,
    calendar: cal
      ? { days: weekdayFlags[calendar.indexOf(cal)], from: cal.start_date, to: cal.end_date }
      : null,
    addedDates: added.length,
    firstAdded: added.sort()[0] ?? null,
    lastAdded: added.at(-1) ?? null,
    removedDates: removed.length,
  }
})
const weekdayOf = (ymd: string) =>
  ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][
    new Date(`${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6)}T12:00:00Z`).getUTCDay()
  ]
const datesCovered = [
  ...new Set(calendarDates.filter((c) => c.exception_type === '1').map((c) => c.date)),
].sort()
const servicesByDate = new Map<string, string[]>()
for (const c of calendarDates.filter((c) => c.exception_type === '1'))
  servicesByDate.set(c.date, [...(servicesByDate.get(c.date) ?? []), c.service_id])
const tripsByDate = Object.fromEntries(
  datesCovered.map((d) => [
    `${d} ${weekdayOf(d)}`,
    (servicesByDate.get(d) ?? []).reduce((n, s) => n + (tripsPerService[s] ?? 0), 0),
  ]),
)

// ---------- Geometría (shapes.txt) ----------
const shapePts = new Map<string, { lat: number; lon: number; seq: number }[]>()
for (const s of shapes) {
  const list = shapePts.get(s.shape_id) ?? []
  list.push({ lat: +s.shape_pt_lat, lon: +s.shape_pt_lon, seq: +s.shape_pt_sequence })
  shapePts.set(s.shape_id, list)
}
const shapeReport = [...shapePts.entries()]
  .sort((a, b) => +a[0] - +b[0])
  .map(([id, pts]) => {
    pts.sort((a, b) => a.seq - b.seq)
    let length = 0
    let maxSeg = 0
    let nearStop = 0
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!
      if (i > 0) {
        const d = meters(pts[i - 1]!.lat, pts[i - 1]!.lon, p.lat, p.lon)
        length += d
        maxSeg = Math.max(maxSeg, d)
      }
      const nearest = Math.min(...stops.map((s) => meters(p.lat, p.lon, +s.stop_lat, +s.stop_lon)))
      if (nearest < 15) nearStop++
    }
    const usedBy = trips.filter((t) => t.shape_id === id)
    const tripStops = usedBy[0] ? (timesByTrip.get(usedBy[0].trip_id)?.length ?? 0) : 0
    return {
      shapeId: id,
      points: pts.length,
      stopsOnTrip: tripStops,
      pointsNearAStop: nearStop,
      lengthKm: +(length / 1000).toFixed(2),
      longestSegmentM: Math.round(maxSeg),
      lines: [...new Set(usedBy.map((t) => routeById.get(t.route_id)?.route_short_name))],
      trips: usedBy.length,
    }
  })

const report = {
  generatedAt: new Date().toISOString(),
  source: dir,
  integrity,
  agency,
  counts: {
    commercialLines: lines.size,
    gtfsRoutes: routes.length,
    stops: stops.length,
    stopsUsed: usedStops.size,
    distinctStopNames: byName.size,
    trips: trips.length,
    stopTimes: stopTimes.length,
    tripPatterns: patterns.size,
    services: serviceIds.size,
    shapes: shapePts.size,
    shapePoints: shapes.length,
  },
  stopsDetail: {
    fields: integrity.headers['stops.txt'],
    duplicateNames: [...byName.entries()].filter(([, ids]) => ids.length > 1),
    unused: stops
      .filter((s) => !usedStops.has(s.stop_id))
      .map((s) => `${s.stop_name} (${s.stop_id})`),
    zones: countBy(stops, (s) => s.zone_id),
    closestPair: { ...minDist, d: Math.round(minDist.d) },
    pairsUnder150m: closePairs,
  },
  routesDetail: {
    routeTypes: countBy(routes, (r) => r.route_type),
    routeIdPatternMismatches: routeIdMismatch.map((r) => r.route_id),
    routesWithoutTrips: routes
      .filter((r) => !trips.some((t) => t.route_id === r.route_id))
      .map((r) => r.route_id),
  },
  lines: linesReport,
  interchanges,
  calendar: {
    feedDates: { first: sortedDates[0], last: sortedDates.at(-1) },
    calendarRows: calendar.length,
    calendarAllZeroWeekdays: weekdayFlags.filter((f) => f === '0000000').length,
    calendarDatesRows: calendarDates.length,
    exceptionTypes: countBy(calendarDates, (c) => c.exception_type),
    datesWithService: datesCovered.length,
    tripsByDate,
    services,
    serviceDayRange: { firstDeparture: fmt(minTime), lastDeparture: fmt(maxTime) },
  },
  shapes: shapeReport,
  issues: {
    ...issues,
    unknownStopIds: [...issues.unknownStopIds],
    unknownRouteIds: [...issues.unknownRouteIds],
    unknownServiceIds: [...issues.unknownServiceIds],
    unknownShapeIds: [...issues.unknownShapeIds],
    tripsWithoutShape: trips.filter((t) => !t.shape_id).length,
    timepointValues: countBy(stopTimes, (s) => s.timepoint),
  },
}

mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, JSON.stringify(report, null, 2) + '\n')
console.log(`Informe escrito en ${out}`)
console.log(JSON.stringify(report.counts, null, 2))
