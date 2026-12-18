/**
 * Validación de los archivos generados por build.ts. Funciones puras sobre los datos ya cargados,
 * compartidas por scripts/network/validate.ts y por las pruebas de Vitest.
 */
import { createHash } from 'node:crypto'
import { PARALLEL_METERS, pointAt, type RenderPath, type RenderStation } from './render.ts'
import { licenseOf } from './licenses.ts'
import { rowMinutes, type StationTimetable, type TimetableIndex } from './timetable.ts'
import type { TripsFile } from './trips.ts'
import type { TransferGeometry, TransferRecord } from './transfers.ts'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { meters, project, type LonLat } from '../lib/geo.ts'

export interface NetworkOutput {
  manifest: {
    version: string
    files: Record<string, { bytes: number; sha256: string; license: string }>
  }
  lines: {
    id: string
    color: string
    textColor: string
    variants: string[]
    ownStations: string[]
  }[]
  stations: {
    id: string
    gtfsStopId: string
    name: string
    kind: string
    lines: string[]
    lon: number
    lat: number
  }[]
  variants: {
    id: string
    line: string
    stops: string[]
    role: string
    overview: boolean
    direction: number
    legSeconds: number[]
    trips: number
    tripsByService: Record<string, number>
  }[]
  calendar: {
    validFrom: string
    validTo: string
    services: { id: string; dates: string[]; trips: number }[]
  }
  timetableIndex: TimetableIndex
  timetables: StationTimetable[]
  /** Viajes por variante (r5); ausente en versiones anteriores. */
  trips?: TripsFile
  segments: {
    type: string
    features: {
      id: string
      properties: {
        id: string
        quality: string
        lines: string[]
        overviewLines: string[]
        variants: number
        length: number
        tunnel: boolean
        bridge: boolean
      }
      geometry: { type: string; coordinates: LonLat[] }
    }[]
  }
  paths: Record<string, string[]>
  positions: Record<string, { position: LonLat; source: string; status: string }>
  lanes: {
    features: {
      properties: Omit<RenderPath, 'coords'>
      geometry: { coordinates: LonLat[] }
    }[]
  }
  renderStations: {
    features: {
      properties: Omit<RenderStation, 'coords'>
      geometry: { type: string; coordinates: LonLat }
    }[]
  }
  transfers: TransferRecord[]
  transferLines: {
    features: {
      properties: Omit<TransferGeometry, 'coords'>
      geometry: { coordinates: LonLat[] }
    }[]
  }
}

/** Distancia máxima entre un nodo dibujado y la posición de su estación (m). */
export const NODE_TOLERANCE = 75
/** Separación máxima entre los andenes de una misma estación (m). */
export const LINK_MAX = 200

export function loadOutput(dir: string): NetworkOutput {
  const read = (name: string) => JSON.parse(readFileSync(join(dir, name), 'utf8'))
  const timetableIndex = read('timetable/index.json') as TimetableIndex
  return {
    manifest: read('manifest.json'),
    lines: read('service/lines.json'),
    stations: read('service/stations.json'),
    variants: read('service/variants.json'),
    calendar: read('service/calendar.json'),
    timetableIndex,
    timetables: Object.keys(timetableIndex.files).map((name) => read(name) as StationTimetable),
    trips: existsSync(join(dir, 'service/trips.json'))
      ? (read('service/trips.json') as TripsFile)
      : undefined,
    segments: read('geometry/segments.geojson'),
    paths: read('geometry/variant-paths.json'),
    positions: read('geometry/station-positions.json'),
    lanes: read('geometry/render-lanes.geojson'),
    renderStations: read('geometry/render-stations.geojson'),
    transfers: read('service/transfers.json'),
    transferLines: read('geometry/transfers.geojson'),
  }
}

function lengthOf(coords: LonLat[]): number {
  let m = 0
  for (let i = 1; i < coords.length; i++) m += meters(coords[i - 1]!, coords[i]!)
  return m
}

/** Directorio de la última construcción, o null si no hay ninguna. */
export function latestOutputDir(root = 'data/build/web'): string | null {
  const pointer = join(root, 'latest.json')
  if (!existsSync(pointer)) return null
  const { version } = JSON.parse(readFileSync(pointer, 'utf8')) as { version: string }
  const dir = join(root, version)
  return existsSync(join(dir, 'manifest.json')) ? dir : null
}

export interface CheckResult {
  errors: string[]
  warnings: string[]
}

/** Distancia máxima entre la posición de una estación y el recorrido que la sirve. */
export const STATION_PATH_TOLERANCE = 75
/** Velocidad media por tramo a partir de la cual el recorrido se considera sospechoso. */
export const MAX_LEG_SPEED = 110

const contrast = (a: string, b: string) => {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16)
    const ch = (c: number) => {
      const s = c / 255
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    }
    return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255)
  }
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number]
  return (x + 0.05) / (y + 0.05)
}

export function variantIdFor(line: string, gtfsStops: string[]): string {
  const hash = createHash('sha1')
    .update(`${line}|${gtfsStops.join('>')}`)
    .digest('hex')
    .slice(0, 6)
  return `${line}-${gtfsStops[0]}-${gtfsStops.at(-1)}-${hash}`
}

/** Geometría completa de una variante, encadenando sus tramos en el sentido indicado. */
export function variantGeometry(
  out: NetworkOutput,
  variantId: string,
): { coords: LonLat[]; gaps: number[]; approximate: number } {
  const byId = new Map(out.segments.features.map((f) => [f.id, f]))
  const coords: LonLat[] = []
  const gaps: number[] = []
  let approximate = 0
  let prevApprox = false
  for (const ref of out.paths[variantId] ?? []) {
    const reverse = ref.startsWith('-')
    const seg = byId.get(reverse ? ref.slice(1) : ref)
    if (!seg) {
      gaps.push(Infinity)
      continue
    }
    const isApprox = seg.properties.quality === 'approximate'
    if (isApprox) approximate++
    const c = reverse ? [...seg.geometry.coordinates].reverse() : seg.geometry.coordinates
    if (coords.length) {
      const d = meters(coords.at(-1)!, c[0]!)
      if (d > 0.01 && !isApprox && !prevApprox) gaps.push(d)
      coords.push(...c.slice(d <= 0.01 ? 1 : 0))
    } else coords.push(...c)
    prevApprox = isApprox
  }
  return { coords, gaps, approximate }
}

export function checkOutput(out: NetworkOutput): CheckResult {
  const errors: string[] = []
  const warnings: string[] = []
  const stationById = new Map(out.stations.map((s) => [s.id, s]))
  const segmentIds = new Set(out.segments.features.map((f) => f.id))

  // Líneas y colores
  for (const l of out.lines) {
    if (!/^#[0-9A-F]{6}$/i.test(l.color)) errors.push(`${l.id}: color no válido ${l.color}`)
    if (contrast(l.color, l.textColor) < 3)
      errors.push(`${l.id}: contraste del texto sobre el color de línea < 3:1`)
    for (const v of l.variants)
      if (!out.variants.some((x) => x.id === v)) errors.push(`${l.id}: variante inexistente ${v}`)
  }

  // Estaciones
  for (const s of out.stations) {
    const p = out.positions[s.id]
    if (!p) errors.push(`${s.id} ${s.name}: sin posición`)
    else if (p.status === 'needs-review' || p.status === 'unmatched')
      errors.push(`${s.id} ${s.name}: asociación con OSM ${p.status}`)
    if ((s.kind === 'shared' || s.kind === 'interchange') && s.lines.length < 2)
      errors.push(`${s.id}: ${s.kind} con menos de dos líneas`)
  }

  // Variantes: id estable, recorrido continuo que pasa por sus estaciones en orden
  const segmentUse = new Map<string, number>()
  for (const v of out.variants) {
    const expected = variantIdFor(
      v.line,
      v.stops.map((s) => s.slice(1)),
    )
    if (expected !== v.id) errors.push(`${v.id}: el id no corresponde a su secuencia (${expected})`)
    for (const s of v.stops)
      if (!stationById.has(s)) errors.push(`${v.id}: estación inexistente ${s}`)
    const refs = out.paths[v.id]
    if (!refs?.length) {
      errors.push(`${v.id}: sin geometría`)
      continue
    }
    for (const r of new Set(refs.map((x) => x.replace(/^-/, '')))) {
      if (!segmentIds.has(r)) errors.push(`${v.id}: tramo inexistente ${r}`)
      segmentUse.set(r, (segmentUse.get(r) ?? 0) + 1)
    }
    const geom = variantGeometry(out, v.id)
    if (geom.gaps.length) errors.push(`${v.id}: ${geom.gaps.length} discontinuidades en tramos OSM`)
    let lastAlong = -1
    let walked = 0
    const cumulative = [0]
    for (let i = 1; i < geom.coords.length; i++)
      cumulative.push((walked += meters(geom.coords[i - 1]!, geom.coords[i]!)))
    const legAlong: number[] = []
    v.stops.forEach((sid, i) => {
      const pos = out.positions[sid]?.position
      if (!pos) return
      // proyección sobre la parte del recorrido aún no recorrida (respeta el orden)
      const startIdx = Math.max(0, cumulative.findIndex((c) => c >= lastAlong) - 1)
      const pr = project(pos, geom.coords.slice(startIdx))
      const along = cumulative[startIdx]! + pr.along
      if (pr.distance > STATION_PATH_TOLERANCE)
        errors.push(
          `${v.id}: la estación ${sid} (parada ${i + 1}) queda a ${Math.round(pr.distance)} m del recorrido`,
        )
      if (along + 1 < lastAlong) errors.push(`${v.id}: la estación ${sid} aparece fuera de orden`)
      lastAlong = along
      legAlong.push(along)
    })
    v.legSeconds.forEach((sec, i) => {
      const len = (legAlong[i + 1] ?? 0) - (legAlong[i] ?? 0)
      const speed = sec > 0 ? (len / sec) * 3.6 : 0
      if (speed > MAX_LEG_SPEED)
        warnings.push(
          `${v.id}: ${v.stops[i]}→${v.stops[i + 1]} a ${speed.toFixed(0)} km/h (${Math.round(len)} m en ${sec} s)`,
        )
    })
    if (geom.approximate) warnings.push(`${v.id}: ${geom.approximate} conectores aproximados`)
  }
  for (const f of out.segments.features) {
    if (f.properties.quality !== 'osm' && f.properties.quality !== 'approximate')
      errors.push(`${f.id}: calidad desconocida`)
    if ((segmentUse.get(f.id) ?? 0) !== f.properties.variants)
      errors.push(
        `${f.id}: usado por ${segmentUse.get(f.id) ?? 0} variantes, declara ${f.properties.variants}`,
      )
    if (f.geometry.coordinates.length < 2) errors.push(`${f.id}: geometría vacía`)
  }

  // Representación: cada línea dibujada, cada estación de la vista general con un nodo principal
  const overviewStops = new Map<string, Set<string>>()
  for (const v of out.variants.filter((x) => x.overview))
    for (const s of v.stops) {
      if (!overviewStops.has(s)) overviewStops.set(s, new Set())
      overviewStops.get(s)!.add(v.line)
    }
  const pathById = new Map(out.lanes.features.map((f) => [f.properties.id, f]))
  for (const l of out.lines) {
    const km = out.lanes.features
      .filter((f) => f.properties.line === l.id)
      .reduce((s, f) => s + (f.properties.draw[1] - f.properties.draw[0]) / 1000, 0)
    if (km === 0) errors.push(`${l.id}: sin carriles en la vista general`)
  }
  for (const f of out.lanes.features) {
    const { id, line, length, draw, lanes, beside } = f.properties
    const real = lengthOf(f.geometry.coordinates)
    if (!out.lines.some((l) => l.id === line)) errors.push(`carril de línea desconocida ${line}`)
    // Las distancias de estaciones, carriles y túneles se miden sobre esta geometría.
    if (Math.abs(real - length) > Math.max(1, length * 0.0005))
      errors.push(`${id}: longitud ${length} m, la geometría mide ${Math.round(real)} m`)
    if (draw[0] < 0 || draw[1] > length + 0.5 || draw[1] - draw[0] < 1)
      errors.push(`${id}: tramo dibujado fuera de rango`)
    if (lanes.some(([, o]) => Math.abs(o) > 2)) errors.push(`${id}: carril fuera de rango`)
    if (beside.some((b) => Math.abs(b.shift) > 2.5 || b.gap.some(([, g]) => g > PARALLEL_METERS)))
      errors.push(`${id}: paralelismo fuera de rango`)
  }
  for (const [sid, lines] of overviewStops) {
    const own = out.renderStations.features.filter((f) => f.properties.station === sid)
    if (own.length !== 1) errors.push(`${sid}: debe tener exactamente un símbolo`)
    const stops = own.flatMap((f) => f.properties.groups.flat())
    const drawn = new Set(stops.map((s) => s.line))
    for (const l of lines) if (!drawn.has(l)) errors.push(`${sid}: ${l} para aquí y no se dibuja`)
    const pos = out.positions[sid]?.position
    const points = stops.map((s) => pointAt(pathById.get(s.path)!.geometry.coordinates, s.at))
    for (const [i, p] of points.entries()) {
      const d = pos ? meters(pos, p) : Infinity
      if (d > NODE_TOLERANCE)
        errors.push(`${sid}: ${stops[i]!.line} dibujada a ${Math.round(d)} m de la estación`)
      const spread = Math.max(...points.map((q) => meters(p, q)))
      if (spread > LINK_MAX) errors.push(`${sid}: andenes separados ${Math.round(spread)} m`)
    }
  }

  // Conexiones a pie: estaciones reales y distintas, con fuente oficial, tiempos y dibujo coherentes
  const stationLines = new Map(out.stations.map((s) => [s.id, s.lines]))
  const symbolOf = new Map(
    out.renderStations.features.map((f) => [f.properties.station, f.geometry.coordinates]),
  )
  const seenPairs = new Set<string>()
  for (const t of out.transfers) {
    const pair = [t.from, t.to].sort().join('|')
    if (t.from === t.to || seenPairs.has(pair)) errors.push(`${t.id}: pareja repetida o inválida`)
    seenPairs.add(pair)
    const [a, b] = [stationLines.get(t.from), stationLines.get(t.to)]
    if (!a || !b) {
      errors.push(`${t.id}: estación inexistente`)
      continue
    }
    if (!t.sources.length || t.sources.some((s) => !s.url.startsWith('https://')))
      errors.push(`${t.id}: sin fuente`)
    if (![t.openedOn, t.confirmedOn, t.verifiedOn].every((d) => /^\d{4}-\d\d-\d\d$/.test(d)))
      errors.push(`${t.id}: fechas de verificación incompletas`)
    const speed = t.meters / t.walkSeconds
    if (speed < 0.8 || speed > 1.6)
      errors.push(`${t.id}: ${t.meters} m en ${t.walkSeconds} s no es un paso razonable`)
    if (t.minTransferSeconds <= t.walkSeconds)
      errors.push(`${t.id}: el mínimo de transbordo no supera al tiempo caminando`)
    const line = out.transferLines.features.find((f) => f.properties.id === t.id)
    if (!line) {
      errors.push(`${t.id}: sin representación`)
      continue
    }
    const ends = [line.geometry.coordinates[0]!, line.geometry.coordinates.at(-1)!]
    for (const [i, id] of [t.from, t.to].entries())
      if (meters(ends[i]!, symbolOf.get(id) ?? [0, 0]) > 1)
        errors.push(`${t.id}: el dibujo no llega a ${id}`)
  }
  if (out.transferLines.features.length !== out.transfers.length)
    errors.push('Conexiones a pie y representaciones no coinciden')

  errors.push(...checkTimetables(out))
  errors.push(...checkTrips(out))

  // Licencias: los archivos de servicio no llevan geometría derivada de OSM
  for (const [name, info] of Object.entries(out.manifest.files)) {
    const expected = licenseOf(name)
    if (info.license !== expected)
      errors.push(`${name}: licencia ${info.license}, se esperaba ${expected}`)
  }
  return { errors, warnings }
}

/**
 * Horarios: cada viaje del GTFS sale exactamente una vez de cada una de sus paradas menos la última,
 * en orden y con un destino real. El recuento se contrasta con `tripsByService`, que se calcula aparte.
 */
export function checkTimetables(
  out: Pick<NetworkOutput, 'stations' | 'variants' | 'calendar' | 'timetables'>,
): string[] {
  const errors: string[] = []
  const variants = new Map(out.variants.map((v) => [v.id, v]))
  const services = new Set(out.calendar.services.map((s) => s.id))
  const published = new Set(out.timetables.map((t) => t.station))
  for (const s of out.stations) if (!published.has(s.id)) errors.push(`${s.id}: sin horario`)
  const dates = out.calendar.services.flatMap((s) => s.dates)
  if (new Set(dates).size !== dates.length)
    errors.push('Calendario: hay fechas con más de un servicio; revisa el tipo de día de la ficha')

  const counted = new Map<string, number>()
  for (const t of out.timetables) {
    for (const [id, index] of t.calls) {
      const v = variants.get(id)
      if (!v) errors.push(`${t.station}: variante inexistente ${id}`)
      else if (v.stops[index] !== t.station || index >= v.stops.length - 1)
        errors.push(`${t.station}: ${id} no sale de aquí en la posición ${index}`)
    }
    for (const [service, rows] of Object.entries(t.services)) {
      if (!services.has(service)) errors.push(`${t.station}: servicio inexistente ${service}`)
      for (const row of rows) {
        const call = t.calls[row[0]!]
        const minutes = rowMinutes(row)
        if (!call || !minutes.length) {
          errors.push(`${t.station}: fila de horario vacía en el servicio ${service}`)
          continue
        }
        if (minutes.some((m, i) => m < 0 || m >= 48 * 60 || (i > 0 && m < minutes[i - 1]!)))
          errors.push(`${t.station}: horas desordenadas o fuera de rango en ${call[0]}`)
        const key = `${call[0]}|${call[1]}|${service}`
        counted.set(key, (counted.get(key) ?? 0) + minutes.length)
      }
    }
  }
  for (const v of out.variants)
    for (const [service, trips] of Object.entries(v.tripsByService))
      for (let i = 0; i < v.stops.length - 1; i++) {
        const n = counted.get(`${v.id}|${i}|${service}`) ?? 0
        if (n !== trips)
          errors.push(
            `${v.id}: ${n} salidas en ${v.stops[i]} (servicio ${service}), hay ${trips} viajes`,
          )
      }
  return errors
}

/**
 * Viajes: reproducen salida a salida los horarios por estación (que ya se contrastan con el GTFS) y
 * cada patrón tiene una hora por parada, sin retrocesos.
 */
export function checkTrips(
  out: Pick<NetworkOutput, 'variants' | 'calendar' | 'timetables' | 'trips'>,
): string[] {
  const errors: string[] = []
  if (!out.trips) return ['Falta service/trips.json']
  const variants = new Map(out.variants.map((v) => [v.id, v]))
  const fromTrips = new Map<string, number>()
  let trips = 0
  for (const [id, { patterns, services }] of Object.entries(out.trips.variants)) {
    const v = variants.get(id)
    if (!v) {
      errors.push(`viajes: variante inexistente ${id}`)
      continue
    }
    for (const p of patterns)
      if (p.length !== v.stops.length || p[0] !== 0 || p.some((m, i) => i > 0 && m < p[i - 1]!))
        errors.push(`${id}: patrón de horas no válido`)
    for (const [service, rows] of Object.entries(services))
      for (const row of rows) {
        const pattern = patterns[row[0]!]
        if (!pattern) {
          errors.push(`${id}: patrón inexistente`)
          continue
        }
        for (const start of rowMinutes(row)) {
          trips++
          for (let i = 0; i < pattern.length - 1; i++) {
            const key = `${id}|${i}|${service}|${start + pattern[i]!}`
            fromTrips.set(key, (fromTrips.get(key) ?? 0) + 1)
          }
        }
      }
  }
  const total = out.calendar.services.reduce((s, x) => s + x.trips, 0)
  if (trips !== total)
    errors.push(`viajes: ${trips} en service/trips.json, el calendario suma ${total}`)
  const fromStations = new Map<string, number>()
  for (const t of out.timetables)
    for (const [service, rows] of Object.entries(t.services))
      for (const row of rows) {
        const [variant, index] = t.calls[row[0]!] ?? []
        for (const minute of rowMinutes(row)) {
          const key = `${variant}|${index}|${service}|${minute}`
          fromStations.set(key, (fromStations.get(key) ?? 0) + 1)
        }
      }
  let differ = 0
  for (const key of new Set([...fromTrips.keys(), ...fromStations.keys()]))
    if (fromTrips.get(key) !== fromStations.get(key)) differ++
  if (differ) errors.push(`viajes: ${differ} salidas no coinciden con los horarios por estación`)
  return errors
}

// ── Línea base para detectar regresiones ────────────────────────────────────────────────────

export interface Baseline {
  version: string
  counts: { stations: number; variants: number; segments: number; approximateSegments: number }
  stations: Record<string, { status: string; source: string }>
  variants: Record<string, { length: number; segments: number; approximate: number }>
}

export function makeBaseline(out: NetworkOutput): Baseline {
  return {
    version: out.manifest.version,
    counts: {
      stations: out.stations.length,
      variants: out.variants.length,
      segments: out.segments.features.length,
      approximateSegments: out.segments.features.filter(
        (f) => f.properties.quality === 'approximate',
      ).length,
    },
    stations: Object.fromEntries(
      Object.entries(out.positions)
        .sort()
        .map(([id, p]) => [id, { status: p.status, source: p.source }]),
    ),
    variants: Object.fromEntries(
      out.variants.map((v) => {
        const g = variantGeometry(out, v.id)
        let len = 0
        for (let i = 1; i < g.coords.length; i++) len += meters(g.coords[i - 1]!, g.coords[i]!)
        return [
          v.id,
          {
            length: Math.round(len),
            segments: out.paths[v.id]?.length ?? 0,
            approximate: g.approximate,
          },
        ]
      }),
    ),
  }
}

/** Compara con la línea base: errores si cambia el conjunto de variantes o una longitud > 2 %. */
export function compareBaseline(current: Baseline, base: Baseline): CheckResult {
  const errors: string[] = []
  const warnings: string[] = []
  const added = Object.keys(current.variants).filter((id) => !base.variants[id])
  const removed = Object.keys(base.variants).filter((id) => !current.variants[id])
  if (added.length) errors.push(`Variantes nuevas respecto a la línea base: ${added.join(', ')}`)
  if (removed.length)
    errors.push(`Variantes desaparecidas respecto a la línea base: ${removed.join(', ')}`)
  for (const [id, cur] of Object.entries(current.variants)) {
    const old = base.variants[id]
    if (!old) continue
    const change = Math.abs(cur.length - old.length) / Math.max(1, old.length)
    if (change > 0.02)
      errors.push(
        `${id}: longitud ${old.length} → ${cur.length} m (${(change * 100).toFixed(1)} %)`,
      )
    else if (change > 0.005)
      warnings.push(
        `${id}: longitud ${old.length} → ${cur.length} m (${(change * 100).toFixed(1)} %)`,
      )
    if (cur.approximate > old.approximate)
      errors.push(`${id}: conectores aproximados ${old.approximate} → ${cur.approximate}`)
  }
  for (const [id, cur] of Object.entries(current.stations)) {
    const old = base.stations[id]
    if (!old) errors.push(`${id}: estación nueva respecto a la línea base`)
    else if (old.status !== cur.status || old.source !== cur.source)
      errors.push(`${id}: asociación ${old.status}/${old.source} → ${cur.status}/${cur.source}`)
  }
  for (const id of Object.keys(base.stations))
    if (!current.stations[id]) errors.push(`${id}: estación desaparecida`)
  const segChange =
    Math.abs(current.counts.segments - base.counts.segments) / Math.max(1, base.counts.segments)
  if (segChange > 0.05)
    warnings.push(`Número de tramos ${base.counts.segments} → ${current.counts.segments}`)
  return { errors, warnings }
}
