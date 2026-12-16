// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { Gtfs, GtfsTrip } from '../../../scripts/lib/gtfs.ts'
import {
  buildCalendar,
  buildVariants,
  classifyStations,
  variantId,
  type LineDef,
} from '../../../scripts/network/service.ts'

/** GTFS mínimo: cada patrón con su número de viajes (cada 10 min desde las 6:00, 2 min entre paradas). */
function makeGtfs(
  patterns: { line: string; stops: string[]; trips: number; service?: string }[],
): Gtfs {
  const trips: GtfsTrip[] = []
  let n = 0
  for (const p of patterns)
    for (let i = 0; i < p.trips; i++)
      trips.push({
        id: `t${n++}`,
        routeId: `V${p.line}-${p.stops[0]}-${p.stops.at(-1)}`,
        serviceId: p.service ?? 'S1',
        headsign: p.stops.at(-1)!,
        line: p.line,
        stops: p.stops,
        departures: p.stops.map((_, k) => 6 * 3600 + i * 600 + k * 120),
      })
  const byKey = new Map<string, Gtfs['patterns'][number]>()
  for (const t of trips) {
    const key = `${t.line}|${t.stops.join('>')}`
    const pat = byKey.get(key) ?? {
      key,
      line: t.line,
      stops: t.stops,
      tripIds: [],
      routeIds: [t.routeId],
      headsigns: [t.headsign],
      serviceIds: [t.serviceId],
    }
    pat.tripIds.push(t.id)
    byKey.set(key, pat)
  }
  const ids = [...new Set(patterns.flatMap((p) => p.stops))]
  return {
    sha256: '',
    files: [],
    agency: [],
    stops: new Map(
      ids.map((id) => [
        id,
        { id, name: `Estació ${id}`, lat: 39.4, lon: -0.4 + Number(id) * 0.01, zone: 'A' },
      ]),
    ),
    routes: new Map(),
    trips,
    patterns: [...byKey.values()],
    servicesByDate: new Map([
      ['20261214', ['S1']], // lunes
      ['20261219', ['S2']], // sábado
    ]),
    validFrom: '20261214',
    validTo: '20261219',
  }
}

const positions = (g: Gtfs) =>
  new Map([...g.stops.values()].map((s) => [s.id, [s.lon, s.lat] as [number, number]]))
const line = (ref: string, axis: [string, string]): LineDef => ({
  id: `L${ref}`,
  ref,
  mode: 'metro',
  color: '#FEC601',
  axis,
})

// Línea 1: 1–2–3–4–5 con servicios parciales, un recorrido que se salta la 3 y otro por la vía de la línea 2 (estación 9).
const gtfs = makeGtfs([
  { line: '1', stops: ['1', '2', '3', '4', '5'], trips: 40 },
  { line: '1', stops: ['5', '4', '3', '2', '1'], trips: 40 },
  { line: '1', stops: ['2', '3', '4'], trips: 20 },
  { line: '1', stops: ['1', '2', '4', '5'], trips: 5 },
  { line: '1', stops: ['1', '2', '9'], trips: 2 },
  { line: '2', stops: ['2', '9', '10'], trips: 30 },
  { line: '2', stops: ['10', '9', '2'], trips: 30 },
])
const { variants, ownStations } = buildVariants(
  gtfs,
  [line('1', ['1', '5']), line('2', ['2', '10'])],
  positions(gtfs),
)
const find = (l: string, stops: string[]) =>
  variants.find((v) => v.line === l && v.stops.join() === stops.join())!

describe('variantes de recorrido', () => {
  it('genera una variante por secuencia de paradas, no por route_id', () => {
    expect(variants).toHaveLength(7)
    expect(new Set(variants.map((v) => v.id)).size).toBe(7)
  })

  it('identificadores estables derivados de la línea y la secuencia', () => {
    expect(find('L1', ['1', '2', '3', '4', '5']).id).toBe(
      variantId('L1', ['1', '2', '3', '4', '5']),
    )
    expect(variantId('L1', ['1', '2'])).toBe(variantId('L1', ['1', '2']))
    expect(variantId('L1', ['1', '2'])).not.toBe(variantId('L1', ['1', '3', '2']))
  })

  it('deduce el sentido a partir del eje de la línea', () => {
    expect(find('L1', ['1', '2', '3', '4', '5']).direction).toBe(0)
    expect(find('L1', ['5', '4', '3', '2', '1']).direction).toBe(1)
    expect(find('L1', ['2', '3', '4']).direction).toBe(0)
  })

  it('clasifica recorridos completos, parciales, con paradas omitidas y por vía de otra línea', () => {
    expect(find('L1', ['1', '2', '3', '4', '5']).role).toBe('full')
    expect(find('L1', ['2', '3', '4']).role).toBe('partial')
    expect(find('L1', ['1', '2', '4', '5']).role).toBe('skip-stop')
    const cross = find('L1', ['1', '2', '9'])
    expect(cross.role).toBe('cross-track')
    expect(cross.foreignStops).toEqual(['9'])
    expect(cross.overview).toBe(false)
    expect(ownStations.get('L1')!.has('9')).toBe(false)
  })

  it('solo los recorridos completos aparecen en la vista general', () => {
    expect(
      variants
        .filter((v) => v.overview)
        .map((v) => v.stops.join('-'))
        .sort(),
    ).toEqual(['1-2-3-4-5', '10-9-2', '2-9-10', '5-4-3-2-1'])
  })

  it('calcula viajes por servicio y tiempos entre paradas', () => {
    const v = find('L1', ['1', '2', '3', '4', '5'])
    expect(v.trips).toBe(40)
    expect(v.tripsByService).toEqual({ S1: 40 })
    expect(v.legSeconds).toEqual([120, 120, 120, 120])
    expect(v.firstDeparture).toBe(6 * 3600)
  })
})

describe('estaciones compartidas e intercambiadores', () => {
  const cls = classifyStations(variants, ['1', '2', '3', '9', '10'])

  it('distingue estaciones de una línea, compartidas e intercambiadores', () => {
    expect(cls.get('3')!.kind).toBe('single')
    expect(cls.get('2')!.kind).toBe('interchange')
    expect(cls.get('2')!.lines).toEqual(['L1', 'L2'])
    expect(cls.get('9')!.kind).toBe('single')
    expect(cls.get('9')!.occasionalLines).toEqual(['L1'])
  })

  it('marca como compartida una estación con las mismas vecinas en todas sus líneas', () => {
    const g = makeGtfs([
      { line: '3', stops: ['1', '2', '3'], trips: 10 },
      { line: '4', stops: ['1', '2', '3'], trips: 10 },
    ])
    const { variants: v } = buildVariants(
      g,
      [line('3', ['1', '3']), line('4', ['1', '3'])],
      positions(g),
    )
    const c = classifyStations(v, ['1', '2', '3'])
    expect(c.get('2')!.kind).toBe('shared')
    expect(c.get('1')!.kind).toBe('shared')
  })

  it('detecta la bifurcación de una sola línea', () => {
    const g = makeGtfs([
      { line: '4', stops: ['1', '2', '3'], trips: 10 },
      { line: '4', stops: ['1', '2', '7'], trips: 10 },
    ])
    const { variants: v } = buildVariants(g, [line('4', ['1', '3'])], positions(g))
    expect(classifyStations(v, ['2']).get('2')!.kind).toBe('branch-point')
  })
})

describe('calendario', () => {
  it('agrupa fechas por servicio y día de la semana', () => {
    const cal = buildCalendar(gtfs)
    expect(cal.map((s) => s.id)).toEqual(['S1', 'S2'])
    expect(cal[0]!.weekdays[0]).toBe(1)
    expect(cal[1]!.weekdays[5]).toBe(1)
    expect(cal[0]!.trips).toBe(gtfs.trips.length)
  })
})
