// @vitest-environment node
/**
 * Horarios publicados (public/data) contra el GTFS original. El archivo original no está en el
 * repositorio: sin él, solo se ejecutan las pruebas sobre lo publicado.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeTimetable, type ServiceCalendar } from '@/data/timetable'
import { clockAt, dateAt, serviceDayStart } from '@/domain/serviceTime'
import {
  dayDepartures,
  dayKind,
  firstDepartureAfter,
  upcomingDepartures,
  type Departure,
} from '@/domain/timetable'
import { buildTimetables } from '../../../scripts/network/timetable.ts'
import {
  checkTimetables,
  checkTrips,
  loadOutput,
  type NetworkOutput,
} from '../../../scripts/network/checks.ts'
import { parseCsv } from '../../../scripts/lib/gtfs.ts'
import { readZip } from '../../../scripts/lib/zip.ts'
import type { Gtfs } from '../../../scripts/lib/gtfs.ts'
import { published, publishedNetwork } from '../domain/published'

const GTFS_ZIP = 'data/raw/gtfs/metrovalencia.zip'

describe('construcción de horarios', () => {
  const trip = (id: string, serviceId: string, stops: string[], departures: number[]) => ({
    id,
    serviceId,
    stops,
    departures,
    routeId: 'r',
    headsign: '',
    line: '1',
  })
  const gtfs = (...trips: ReturnType<typeof trip>[]) =>
    ({ trips, stops: new Map(['1', '2', '3'].map((id) => [id, {}])) }) as unknown as Gtfs

  it('guarda la hora de cada viaje y no cuenta la llegada final como salida', () => {
    const out = buildTimetables(
      gtfs(
        trip('b', 's', ['1', '2', '3'], [36_000, 36_300, 36_600]),
        trip('a', 's', ['1', '2', '3'], [32_400, 32_640, 33_000]),
        trip('c', 's', ['1', '2'], [90_000, 90_300]),
      ),
    )
    const minutes = (station: string) =>
      decodeTimetable(out.get(station)!)
        .services.get('s')
        ?.map((d) => d.minute)
    expect(minutes('S1')).toEqual([540, 600, 1500])
    // Cada viaje conserva su propia hora: 4 min uno, 5 min el otro.
    expect(minutes('S2')).toEqual([544, 605])
    expect(out.get('S3')?.services).toEqual({})
  })

  it('rechaza horas que el formato no puede guardar', () => {
    expect(() => buildTimetables(gtfs(trip('a', 's', ['1', '2'], [30, 90])))).toThrow(/segundos/)
    expect(() => buildTimetables(gtfs(trip('a', 's', ['1', '2'], [600, 540])))).toThrow(
      /retroceden/,
    )
  })
})

describe.skipIf(!published)('horarios publicados', () => {
  const network = publishedNetwork()
  const variants = new Map(network.variants.map((v) => [v.id, v]))
  const read = (file: string) => JSON.parse(readFileSync(join(published!, file), 'utf8'))
  const calendar = read('service/calendar.json') as ServiceCalendar
  const id = (name: string) => [...network.stations.values()].find((s) => s.name === name)!.id
  const timetable = (name: string) => decodeTimetable(read(`timetable/${id(name)}.json`))
  const day = (name: string, date: string) =>
    dayDepartures(timetable(name), calendar, variants, date)
  const label = (d: Departure) =>
    `${clockAt(d.at)} ${d.line} ${network.stations.get(d.destination)!.name}`
  const now = (name: string, iso: string) =>
    upcomingDepartures(timetable(name), calendar, variants, Date.parse(iso))

  it('cubren las 143 estaciones y cuadran con los viajes de cada variante', () => {
    const out = loadOutput(published!)
    expect(out.timetables).toHaveLength(143)
    expect(checkTimetables(out)).toEqual([])
    // La comprobación detecta una salida perdida.
    const broken: NetworkOutput = structuredClone(out)
    Object.values(broken.timetables[0]!.services)[0]![0]!.pop()
    expect(checkTimetables(broken).length).toBeGreaterThan(0)
  })

  it('los viajes por variante reproducen salida a salida los horarios por estación', () => {
    const out = loadOutput(published!)
    expect(checkTrips(out)).toEqual([])
    // Un minuto de más en un patrón se detecta.
    const broken: NetworkOutput = structuredClone(out)
    const first = Object.values(broken.trips!.variants)[0]!
    first.patterns[0]![1]! += 1
    expect(checkTrips(broken).length).toBeGreaterThan(0)
  })

  it('reconocen festivos, laborables reducidos y días especiales', () => {
    const kinds = {
      '20261217': 'usual', // jueves
      '20261218': 'usual', // viernes
      '20261220': 'usual', // domingo
      '20261224': 'special', // Nochebuena
      '20261225': 'special', // Navidad
      '20270106': 'holiday', // Reyes
      '20270317': 'special', // Fallas
      '20270319': 'special', // San José
      '20261212': 'before',
      '20270701': 'after',
    }
    for (const [date, kind] of Object.entries(kinds))
      expect([date, dayKind(calendar, date)]).toEqual([date, kind])
  })

  it('las terminales solo ofrecen los trenes que salen', () => {
    for (const name of ['Aeroport', 'Rafelbunyol', 'Bétera', 'Llíria', 'Castelló', 'Natzaret']) {
      const list = day(name, '20261217')
      expect(list.length).toBeGreaterThan(0)
      expect(list.every((d) => d.destination !== id(name))).toBe(true)
    }
  })

  it('distinguen servicios parciales de los que llegan al final de la línea', () => {
    const l3 = new Set(
      day('Benimaclet', '20261217')
        .filter((d) => d.line === 'L3')
        .map((d) => network.stations.get(d.destination)!.name),
    )
    expect(l3).toContain('Aeroport')
    expect(l3).toContain('Av. del Cid') // termina antes
  })

  it('cada línea sale de sus estaciones compartidas', () => {
    const lines = (name: string) => new Set(day(name, '20261217').map((d) => d.line))
    expect(lines('Colón')).toEqual(new Set(['L3', 'L5', 'L7', 'L9']))
    expect(lines('Empalme')).toEqual(new Set(['L1', 'L2', 'L4']))
    expect(lines('Alacant')).toEqual(new Set(['L10']))
    expect(lines('Marítim')).toEqual(new Set(['L5', 'L6', 'L7', 'L8']))
  })

  it('los viernes hay trenes de madrugada, que son del día anterior', () => {
    const late = now('Xàtiva', '2026-12-19T01:00:00+01:00')
    expect(late[0]).toMatchObject({ serviceDate: '20261218' })
    // Entre semana, no.
    const weekday = now('Xàtiva', '2026-12-17T01:30:00+01:00')
    expect(weekday[0]).toMatchObject({ serviceDate: '20261217' })
    expect(clockAt(weekday[0]!.at) > '04:00').toBe(true)
  })

  it('una estación sin servicio un día lo dice y ofrece el siguiente', () => {
    const t = timetable('Font del Barranc')
    expect(dayDepartures(t, calendar, variants, '20261225')).toEqual([])
    expect(firstDepartureAfter(t, calendar, variants, '20261225')?.serviceDate).toBe('20261226')
    expect(now('Colón', '2027-07-15T10:00:00+02:00')).toEqual([])
  })

  it.skipIf(!existsSync(GTFS_ZIP))(
    'coinciden, salida a salida, con el GTFS original en una muestra de estaciones y fechas',
    () => {
      // Lectura directa del ZIP, sin pasar por loadGtfs ni por los archivos generados.
      const files = readZip(readFileSync(GTFS_ZIP))
      const csv = (name: string) => parseCsv(name, files.get(name)!.toString('utf8'))
      const names = new Map(csv('stops.txt').map((s) => [s.stop_id!, s.stop_name!]))
      const refs = new Map(csv('routes.txt').map((r) => [r.route_id!, r.route_short_name!]))
      const trips = new Map(csv('trips.txt').map((t) => [t.trip_id!, t]))
      const services = new Map(csv('calendar_dates.txt').map((c) => [c.date!, c.service_id!]))
      const calls = new Map<string, Record<string, string>[]>()
      const end = new Map<string, number>()
      for (const st of csv('stop_times.txt')) {
        const name = names.get(st.stop_id!)!
        calls.set(name, [])
        end.set(st.trip_id!, Math.max(end.get(st.trip_id!) ?? 0, Number(st.stop_sequence)))
      }
      const sample = [
        'Colón',
        'Alboraia Palmaret',
        'Benimaclet',
        'Xàtiva',
        'Alacant',
        'Empalme',
        'Marítim',
        'Aeroport',
        'Castelló',
        'Tossal del Rei',
      ]
      for (const st of csv('stop_times.txt')) {
        const name = names.get(st.stop_id!)!
        if (sample.includes(name) && Number(st.stop_sequence) < end.get(st.trip_id!)!)
          calls.get(name)!.push(st)
      }
      // Laborable, viernes noche, sábado, domingo, Navidad, Fin de Año, Reyes, Fallas, cambio de hora.
      const dates = ['1217', '1218', '1219', '1220', '1225', '1231']
        .map((d) => `2026${d}`)
        .concat(['0101', '0106', '0317', '0319', '0327', '0328', '0630'].map((d) => `2027${d}`))
      let compared = 0
      for (const name of sample)
        for (const date of dates) {
          const start = serviceDayStart(date)
          const expected = calls
            .get(name)!
            .filter((st) => trips.get(st.trip_id!)!.service_id === services.get(date))
            .map((st) => {
              const [h, m] = st.departure_time!.split(':').map(Number) as [number, number]
              const trip = trips.get(st.trip_id!)!
              const at = start + (h * 60 + m) * 60_000
              return `${dateAt(at)} ${clockAt(at)} L${refs.get(trip.route_id!)} ${trip.trip_headsign}`
            })
            .sort()
          const actual = day(name, date)
            .map((d) => `${dateAt(d.at)} ${label(d)}`)
            .sort()
          expect([name, date, actual]).toEqual([name, date, expected])
          compared += actual.length
        }
      expect(compared).toBeGreaterThan(20_000)
    },
    60_000,
  )
})
