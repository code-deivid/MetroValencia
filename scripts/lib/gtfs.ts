/**
 * Carga y normalización del GTFS de Metrovalencia.
 *
 * Decisiones (docs/data/gtfs-analisis.md):
 *  - Las líneas comerciales salen de route_short_name; los colores, de data/manual/lines.json
 *    (route_color no es fiable).
 *  - El servicio se define solo con calendar_dates.txt (calendar.txt tiene todos los días a 0).
 *  - No hay direction_id: el sentido se deriva más adelante del orden sobre la línea.
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { readZip } from './zip.ts'

export type Row = Record<string, string>

export interface GtfsStop {
  id: string
  name: string
  lat: number
  lon: number
  zone: string
}

export interface GtfsTrip {
  id: string
  routeId: string
  serviceId: string
  headsign: string
  line: string
  stops: string[]
  /** Segundos desde el inicio del día de servicio, uno por parada (admite > 86 400). */
  departures: number[]
}

export interface GtfsPattern {
  /** Clave interna: línea + secuencia de paradas. */
  key: string
  line: string
  stops: string[]
  tripIds: string[]
  routeIds: string[]
  headsigns: string[]
  serviceIds: string[]
}

export interface Gtfs {
  sha256: string
  files: string[]
  agency: Row[]
  stops: Map<string, GtfsStop>
  routes: Map<string, Row>
  trips: GtfsTrip[]
  patterns: GtfsPattern[]
  /** Fecha AAAAMMDD → service_id activos (solo exception_type = 1). */
  servicesByDate: Map<string, string[]>
  validFrom: string
  validTo: string
}

export const REQUIRED_FILES = [
  'agency.txt',
  'stops.txt',
  'routes.txt',
  'trips.txt',
  'stop_times.txt',
  'calendar_dates.txt',
]

/** CSV sin comillas (verificado para este feed); falla si aparecen, para no leer mal un feed futuro. */
export function parseCsv(name: string, text: string): Row[] {
  const clean = text.replace(/^﻿/, '')
  if (clean.includes('"'))
    throw new Error(`${name}: contiene comillas; hace falta un parser CSV completo`)
  const lines = clean.split(/\r?\n/).filter((l) => l.length > 0)
  const header = (lines.shift() ?? '').split(',').map((h) => h.trim())
  return lines.map((line, i) => {
    const cells = line.split(',')
    if (cells.length !== header.length)
      throw new Error(`${name}:${i + 2}: ${cells.length} columnas, se esperaban ${header.length}`)
    return Object.fromEntries(header.map((h, j) => [h, (cells[j] ?? '').trim()]))
  })
}

export function seconds(hms: string): number {
  const [h = 0, m = 0, s = 0] = hms.split(':').map(Number)
  return h * 3600 + m * 60 + s
}

export function loadGtfs(zipPath: string): Gtfs {
  const buffer = readFileSync(zipPath)
  const sha256 = createHash('sha256').update(buffer).digest('hex')
  const files = readZip(buffer)
  for (const f of REQUIRED_FILES) if (!files.has(f)) throw new Error(`Falta ${f} en el GTFS`)
  const csv = (name: string) => {
    const data = files.get(name)
    return data ? parseCsv(name, data.toString('utf8')) : []
  }

  const stops = new Map<string, GtfsStop>(
    csv('stops.txt').map((s) => [
      s.stop_id!,
      {
        id: s.stop_id!,
        name: s.stop_name!,
        lat: Number(s.stop_lat),
        lon: Number(s.stop_lon),
        zone: s.zone_id ?? '',
      },
    ]),
  )
  const routes = new Map(csv('routes.txt').map((r) => [r.route_id!, r]))

  const timesByTrip = new Map<string, Row[]>()
  for (const st of csv('stop_times.txt')) {
    const list = timesByTrip.get(st.trip_id!)
    if (list) list.push(st)
    else timesByTrip.set(st.trip_id!, [st])
  }

  const trips: GtfsTrip[] = csv('trips.txt').map((t) => {
    const route = routes.get(t.route_id!)
    if (!route) throw new Error(`Viaje ${t.trip_id} con ruta desconocida ${t.route_id}`)
    const st = (timesByTrip.get(t.trip_id!) ?? []).sort(
      (a, b) => Number(a.stop_sequence) - Number(b.stop_sequence),
    )
    if (st.length < 2) throw new Error(`Viaje ${t.trip_id} con menos de dos paradas`)
    for (const s of st)
      if (!stops.has(s.stop_id!)) throw new Error(`Parada desconocida ${s.stop_id}`)
    return {
      id: t.trip_id!,
      routeId: t.route_id!,
      serviceId: t.service_id!,
      headsign: t.trip_headsign ?? '',
      line: route.route_short_name!,
      stops: st.map((s) => s.stop_id!),
      departures: st.map((s) => seconds(s.departure_time!)),
    }
  })

  const byKey = new Map<string, GtfsPattern>()
  for (const t of trips) {
    const key = `${t.line}|${t.stops.join('>')}`
    let p = byKey.get(key)
    if (!p) {
      p = {
        key,
        line: t.line,
        stops: t.stops,
        tripIds: [],
        routeIds: [],
        headsigns: [],
        serviceIds: [],
      }
      byKey.set(key, p)
    }
    p.tripIds.push(t.id)
    if (!p.routeIds.includes(t.routeId)) p.routeIds.push(t.routeId)
    if (!p.headsigns.includes(t.headsign)) p.headsigns.push(t.headsign)
    if (!p.serviceIds.includes(t.serviceId)) p.serviceIds.push(t.serviceId)
  }

  const servicesByDate = new Map<string, string[]>()
  for (const c of csv('calendar_dates.txt')) {
    if (c.exception_type !== '1') continue
    const list = servicesByDate.get(c.date!) ?? []
    list.push(c.service_id!)
    servicesByDate.set(c.date!, list)
  }
  const dates = [...servicesByDate.keys()].sort()

  return {
    sha256,
    files: [...files.keys()].sort(),
    agency: csv('agency.txt'),
    stops,
    routes,
    trips,
    patterns: [...byKey.values()],
    servicesByDate,
    validFrom: dates[0] ?? '',
    validTo: dates.at(-1) ?? '',
  }
}
