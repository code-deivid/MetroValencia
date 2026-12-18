// @vitest-environment node
/**
 * Planificador con horarios (Entrega F) sobre la versión publicada: viajes reales del GTFS, días de
 * servicio, transbordos y conexiones a pie. Cada hora que devuelve se contrasta con los horarios
 * por estación, que ya se comprueban contra el GTFS original (tests/unit/data/timetable.spec.ts).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeTimetable, type ServiceCalendar, type TripsData } from '@/data/timetable'
import type { NetworkVariant } from '@/data/network'
import { rideLegs, type Journey, type PlanResult } from '@/domain/planner'
import { CHANGE_MINUTES, MAX_TRANSFER_WAIT, planScheduled } from '@/domain/schedulePlanner'
import { clockAt, dateAt, MINUTE } from '@/domain/serviceTime'
import { dayDepartures } from '@/domain/timetable'
import { rideDirection } from '@/domain/signage'
import { published, publishedNetwork, publishedSchedule } from './published'

const network = publishedNetwork()
const data = publishedSchedule()
const variants = new Map(network.variants.map((v) => [v.id, v]))
const id = (name: string) => {
  const station = [...network.stations.values()].find((s) => s.name === name)
  if (!station) throw new Error(`Sin estación ${name}`)
  return station.id
}
const plan = (from: string, to: string, iso: string) =>
  planScheduled(id(from), id(to), Date.parse(iso), network, data)

function journeys(result: PlanResult): Journey[] {
  if (result.status !== 'ok') throw new Error(`Sin itinerario: ${JSON.stringify(result)}`)
  return result.journeys
}

/** Departures of one station on one service day, from the published timetable file. */
function departures(station: string, date: string) {
  const raw: unknown = JSON.parse(
    readFileSync(join(published!, `timetable/${station}.json`), 'utf8'),
  )
  return dayDepartures(decodeTimetable(raw as never), data.calendar, variants, date)
}

/** Every ride leaves and arrives when a real train of its variant calls there. */
function expectRealTrains(j: Journey) {
  const s = j.schedule!
  j.legs.forEach((leg, i) => {
    if (leg.kind !== 'ride') return
    const ride = leg.options[0]!
    const times = s.legs[i]!
    expect(leg.options).toHaveLength(1)
    // The train boarded: a departure of this very variant at this time, on some service day.
    const boarded = [s.serviceDate, dateAt(times.depart)].flatMap((d) => departures(leg.from, d))
    expect(boarded.some((d) => d.at === times.depart && d.variant === ride.variant)).toBe(true)
    // Each stop of the ride is called in order.
    expect(times.stops).toHaveLength(ride.stops.length)
    expect(times.stops!.every((t, k) => k === 0 || t >= times.stops![k - 1]!)).toBe(true)
    expect(times.stops![0]).toBe(times.depart)
    expect(times.stops!.at(-1)).toBe(times.arrive)
  })
}

/** Legs follow each other in time, with the change margin between two trains. */
function expectConsistent(j: Journey) {
  const s = j.schedule!
  expect(s.depart).toBeGreaterThanOrEqual(s.requested)
  expect(s.arrive).toBeGreaterThan(s.depart)
  s.legs.forEach((leg, i) => {
    const before = s.legs[i - 1]
    if (!before) return
    expect(leg.depart).toBeGreaterThanOrEqual(before.arrive)
    if (j.legs[i]?.kind === 'ride' && j.legs[i - 1]?.kind === 'ride') {
      expect(leg.depart - before.arrive).toBeGreaterThanOrEqual(CHANGE_MINUTES * MINUTE)
      expect(leg.wait).toBeLessThanOrEqual(MAX_TRANSFER_WAIT)
    }
  })
}

describe('planificador con horarios (red publicada)', () => {
  it('Àngel Guimerà → Marítim un viernes a las 09:00: trenes reales y alternativas', () => {
    const list = journeys(plan('Àngel Guimerà', 'Marítim', '2026-12-18T09:00:00+01:00'))
    expect(list.length).toBeGreaterThanOrEqual(2)
    for (const j of list) {
      expectRealTrains(j)
      expectConsistent(j)
      expect(j.schedule!.serviceDate).toBe('20261218')
    }
    // Directo en L5 y con transbordo en Colón, las dos.
    const signatures = list.map((j) =>
      rideLegs(j)
        .map((l) => l.options[0]!.line)
        .join('+'),
    )
    expect(signatures).toContain('L5')
    expect(signatures.some((s) => s.split('+').length === 2)).toBe(true)
  })

  it('Navidad: circula el horario festivo y se cuenta la espera hasta el primer tren', () => {
    const [first] = journeys(plan('Llíria', 'Dr. Lluch', '2026-12-25T10:00:00+01:00'))
    expectRealTrains(first!)
    expectConsistent(first!)
    const service = data.calendar.services.find((s) => s.dates.includes('20261225'))!
    const usual = data.calendar.services.find((s) => s.dates.includes('20261218'))!
    expect(service.id).not.toBe(usual.id)
    // La primera salida de Llíria tras las 10:00 de ese día es la del itinerario.
    const next = departures(id('Llíria'), '20261225').find(
      (d) => d.at >= Date.parse('2026-12-25T10:00:00+01:00'),
    )!
    expect(first!.schedule!.depart).toBe(next.at)
    expect(first!.schedule!.legs[0]!.wait).toBe(
      Math.round((next.at - first!.schedule!.requested) / MINUTE),
    )
  })

  it('por la noche: último servicio del día y, después, el primer tren del día siguiente', () => {
    const evening = journeys(plan('Castelló', 'Rafelbunyol', '2026-12-18T21:30:00+01:00'))
    expect(evening.some((j) => j.schedule!.last && !j.schedule!.nextDay)).toBe(true)
    const late = journeys(plan('Castelló', 'Rafelbunyol', '2026-12-18T23:15:00+01:00'))
    for (const j of late) {
      expect(j.schedule!.nextDay).toBe(true)
      expect(j.schedule!.serviceDate).toBe('20261219')
      expectRealTrains(j)
    }
    expect(clockAt(late[0]!.schedule!.depart) < '09:00').toBe(true)
  })

  it('trenes pasada la medianoche del día anterior (servicio nocturno)', () => {
    const list = journeys(plan('Llíria', 'Dr. Lluch', '2026-12-18T23:15:00+01:00'))
    // Primero los trenes de esa noche (servicio del día 18, después de las 24:00)…
    const night = list.filter((j) => !j.schedule!.nextDay)
    expect(night.length).toBeGreaterThan(0)
    for (const j of night) {
      expect(dateAt(j.schedule!.depart)).toBe('20261219')
      expect(j.schedule!.serviceDate).toBe('20261218')
      expectRealTrains(j)
      expectConsistent(j)
    }
    // …y nunca una noche entera esperando un transbordo: luego, los de la mañana.
    for (const j of list) expectConsistent(j)
    expect(list.some((j) => j.schedule!.nextDay)).toBe(true)
  })

  it('servicios parciales: el destino es el del tren real', () => {
    const list = journeys(plan('Castelló', 'Rafelbunyol', '2026-12-18T22:15:00+01:00'))
    const destinations = list.flatMap((j) =>
      rideLegs(j).map((l) => rideDirection(l.options[0]!, network)),
    )
    const partial = destinations.find((d) => d.terminal)
    expect(partial?.destination.name).toBe('Seminari - CEU')
    expect(partial?.terminal?.name).toBe('Bétera')
  })

  it('conexión a pie: una sola respuesta y aviso en días de cierres probables', () => {
    const now = journeys(plan('Xàtiva', 'Alacant', '2026-12-18T09:00:00+01:00'))
    expect(now).toHaveLength(1)
    expect(now[0]!.legs.map((l) => l.kind)).toEqual(['walk'])
    expect(now[0]!.schedule!.unconfirmed).toEqual([])
    const fallas = journeys(plan('Xàtiva', 'Alacant', '2027-03-17T12:00:00+01:00'))
    expect(fallas[0]!.schedule!.unconfirmed).toEqual(['xativa-alacant'])
    // A pie y en tren: el paso cuenta su tiempo mínimo de transbordo antes del tren.
    const [mixed] = journeys(plan('Alacant', 'Àngel Guimerà', '2026-12-18T09:00:00+01:00'))
    expect(mixed!.legs.map((l) => l.kind)).toEqual(['walk', 'ride'])
    const walk = mixed!.legs[0]!
    if (walk.kind !== 'walk') throw new Error('walk')
    const gap = mixed!.schedule!.legs[1]!.depart - mixed!.schedule!.legs[0]!.depart
    expect(gap).toBeGreaterThanOrEqual(walk.transfer.minTransferSeconds * 1000)
    expectRealTrains(mixed!)
  })

  it('fuera del horario publicado, sin servicio o en la misma estación', () => {
    expect(plan('Llíria', 'Dr. Lluch', '2027-08-01T10:00:00+02:00')).toEqual({
      status: 'none',
      reason: 'out-of-range',
    })
    expect(plan('Llíria', 'Llíria', '2026-12-18T10:00:00+01:00')).toEqual({ status: 'same' })
  })

  it('responde rápido', () => {
    const t = performance.now()
    for (const [a, b] of [
      ['Castelló', 'Rafelbunyol'],
      ['Aeroport', 'Natzaret'],
      ['Llíria', 'Neptú'],
      ['Bétera', 'Riba-roja de Túria'],
    ] as const)
      journeys(plan(a, b, '2026-12-18T08:00:00+01:00')).forEach(expectConsistent)
    expect(performance.now() - t).toBeLessThan(2000)
  })
})

describe('planificador con horarios (red de prueba)', () => {
  // A ─X─ B ─Y─ C: un tren de X llega a B a las 10:00; los de Y salen a las 10:01 y a las 10:05.
  const variant = (vid: string, line: string, stops: string[]): NetworkVariant => ({
    id: vid,
    line,
    stops,
    origin: stops[0]!,
    destination: stops.at(-1)!,
    headsigns: [],
    direction: 0,
    role: 'full',
    trips: 1,
    legSeconds: stops.slice(1).map(() => 60),
  })
  const toy = { variants: [variant('X0', 'X', ['A', 'B']), variant('Y0', 'Y', ['B', 'C'])] }
  const calendar: ServiceCalendar = {
    validFrom: '20261218',
    validTo: '20261218',
    services: [{ id: 's', dates: ['20261218'], weekdays: [], trips: 3 }],
  } as unknown as ServiceCalendar
  const trips: TripsData = new Map([
    ['X0', { patterns: [[0, 10]], services: new Map([['s', [{ pattern: 0, start: 590 }]]]) }],
    [
      'Y0',
      {
        patterns: [[0, 5]],
        services: new Map([['s', [601, 605].map((start) => ({ pattern: 0, start }))]]),
      },
    ],
  ])

  it('deja el margen de cambio de tren en la misma estación', () => {
    const at = Date.parse('2026-12-18T09:45:00+01:00')
    const [j] = journeys(planScheduled('A', 'C', at, toy, { calendar, trips }))
    expect(j!.schedule!.legs.map((l) => clockAt(l.depart))).toEqual(['09:50', '10:05'])
    expect(j!.schedule!.legs[1]!.wait).toBe(5)
    expect(clockAt(j!.schedule!.arrive)).toBe('10:10')
  })

  it('sin trenes después de la hora pedida: sin servicio', () => {
    const at = Date.parse('2026-12-18T11:00:00+01:00')
    expect(planScheduled('A', 'C', at, toy, { calendar, trips })).toEqual({
      status: 'none',
      reason: 'no-service',
    })
  })
})
