// @vitest-environment node
/**
 * Validación del planificador con horarios antes de aprobar la Entrega F: viajes directos y con
 * varios transbordos, alternativas distintas de verdad, cambio de hora, zona horaria de Madrid,
 * Fira València, incidencias (sintéticas: el registro real está vacío y no se inventa ninguna),
 * vista previa del recorrido y enlaces compartidos.
 */
import { afterEach, describe, expect, it } from 'vitest'
import type { Journey, PlanResult } from '@/domain/planner'
import { planScheduled, CHANGE_MINUTES } from '@/domain/schedulePlanner'
import { clockAt, instantAt, MINUTE } from '@/domain/serviceTime'
import { incidentActive, type Incident } from '@/domain/incidents'
import { incidentProblems } from '@/domain/incidentRegister'
import { INCIDENTS } from '@/data/incidents'
import { previewFrame, previewTimeline } from '@/domain/routePreview'
import { plannerQuery, readPlannerQuery } from '@/domain/plannerLink'
import { publishedNetwork, publishedSchedule } from './published'

const network = publishedNetwork()
const data = publishedSchedule()
const id = (name: string) => {
  const station = [...network.stations.values()].find((s) => s.name === name)
  if (!station) throw new Error(`Sin estación ${name}`)
  return station.id
}
const plan = (from: string, to: string, iso: string, incidents: Incident[] = []) =>
  planScheduled(id(from), id(to), Date.parse(iso), network, { ...data, incidents })

function journeys(result: PlanResult): Journey[] {
  if (result.status !== 'ok') throw new Error(`Sin itinerario: ${JSON.stringify(result)}`)
  return result.journeys
}
const lines = (j: Journey) =>
  j.legs.map((l) => (l.kind === 'ride' ? (l.options[0]?.line ?? '?') : 'pie')).join('+')
const rides = (j: Journey) => j.legs.filter((l) => l.kind === 'ride').length
const stopsOf = (j: Journey) =>
  j.legs.flatMap((l) => (l.kind === 'ride' ? (l.options[0]?.stops ?? []) : [l.from, l.to]))
const changes = (j: Journey) => j.legs.slice(1).map((l) => l.from)

const incident = (over: Partial<Incident>): Incident => ({
  id: 'prueba',
  kind: 'station-closed',
  status: 'confirmed',
  stations: [],
  lines: null,
  from: '2026-12-01T00:00:00+01:00',
  to: '2027-01-31T00:00:00+01:00',
  daily: null,
  title: { es: 'Incidencia de prueba' },
  sources: [
    { publisher: 'FGV', title: 'Aviso de prueba', url: 'https://example.org', date: '2026-12-01' },
  ],
  updatedOn: '2026-12-01',
  ...over,
})

describe('viajes y alternativas', () => {
  it('directo: un solo tren, sin transbordos', () => {
    const [j] = journeys(plan('Aeroport', 'Marítim', '2026-12-18T09:00:00+01:00'))
    expect(rides(j!)).toBe(1)
    expect(j!.schedule!.tags).toEqual(['recommended', 'fastest', 'fewest'])
  })

  it('varios transbordos: cada cambio deja al menos el margen estimado', () => {
    const all = journeys(plan('Llíria', 'Dr. Lluch', '2026-12-25T10:00:00+01:00'))
    const multi = all.find((j) => rides(j) >= 3)
    expect(multi, 'una alternativa con dos transbordos').toBeDefined()
    const legs = multi!.schedule!.legs
    const margins = legs
      .slice(1)
      .filter((_, i) => multi!.legs[i]!.kind === 'ride' && multi!.legs[i + 1]!.kind === 'ride')
      .map((leg) => leg.depart - legs[legs.indexOf(leg) - 1]!.arrive)
    expect(margins.length).toBeGreaterThanOrEqual(2)
    expect(Math.min(...margins)).toBeGreaterThanOrEqual(CHANGE_MINUTES * MINUTE)
  })

  it('la duración mostrada es la del horario, sin penalizaciones internas', () => {
    for (const j of journeys(plan('Llíria', 'Dr. Lluch', '2026-12-25T10:00:00+01:00'))) {
      const s = j.schedule!
      expect(s.legs[0]!.depart).toBe(s.depart)
      expect(s.legs.at(-1)!.arrive).toBe(s.arrive)
    }
  })

  it('etiquetas solo cuando las alternativas son distintas y sin itinerarios casi iguales', () => {
    const cases: [string, string, string][] = [
      ['Llíria', 'Dr. Lluch', '2026-12-25T10:00:00+01:00'],
      ['Àngel Guimerà', 'Marítim', '2026-12-18T09:00:00+01:00'],
      ['Paterna', 'Natzaret', '2026-12-18T09:00:00+01:00'],
      ['Bétera', 'Neptú', '2026-12-18T09:00:00+01:00'],
    ]
    for (const [a, b, at] of cases) {
      const all = journeys(plan(a, b, at))
      // Each tag once at most; «recomendada» always on the first.
      for (const tag of ['recommended', 'fastest', 'fewest'] as const)
        expect(all.filter((j) => j.schedule!.tags.includes(tag)).length).toBeLessThanOrEqual(1)
      expect(all[0]!.schedule!.tags).toContain('recommended')
      // No two options on the same lines within two minutes of each other.
      for (let i = 0; i < all.length; i++)
        for (let k = i + 1; k < all.length; k++) {
          const [x, y] = [all[i]!.schedule!, all[k]!.schedule!]
          const near =
            Math.abs(x.depart - y.depart) <= 2 * MINUTE &&
            Math.abs(x.arrive - y.arrive) <= 2 * MINUTE
          expect(near && lines(all[i]!) === lines(all[k]!), `${a} → ${b}`).toBe(false)
        }
      // «Más rápida» is the earliest arrival among the options leaving together…
      const span = (j: Journey) => j.schedule!.arrive - j.schedule!.depart
      const shortest = Math.min(...all.map(span))
      expect(all.filter((j) => j.schedule!.tags.includes('fastest')).map(span)).toEqual(
        all.some((j) => j.schedule!.tags.includes('fastest')) ? [shortest] : [],
      )
      // …and «menos transbordos» has the fewest rides.
      const least = Math.min(...all.map(rides))
      for (const j of all.filter((x) => x.schedule!.tags.includes('fewest')))
        expect(rides(j)).toBe(least)
    }
  })
})

describe('días, cambio de hora y zona horaria', () => {
  it('cambio de hora de primavera (28/03/2027): la hora que no existe pasa a la siguiente', () => {
    expect(new Date(instantAt('20270328', '02:30')).toISOString()).toBe('2027-03-28T01:30:00.000Z')
    const all = journeys(plan('Àngel Guimerà', 'Marítim', '2027-03-28T10:00:00+02:00'))
    expect(clockAt(all[0]!.schedule!.depart) >= '10:00').toBe(true)
    expect(all[0]!.schedule!.arrive).toBeGreaterThan(all[0]!.schedule!.depart)
  })

  it('cambio de hora de otoño (31/10/2027): la hora repetida es la primera y los trenes siguen en hora local', () => {
    expect(new Date(instantAt('20271031', '02:30')).toISOString()).toBe('2027-10-31T00:30:00.000Z')
  })

  it('fuera de la validez del GTFS: lo dice, no inventa horarios', () => {
    // The published timetable ends on 30/06/2027.
    const r = plan('Àngel Guimerà', 'Marítim', '2027-10-31T10:00:00+01:00')
    expect(r).toMatchObject({ status: 'none', reason: 'out-of-range' })
  })

  describe('independiente de la zona horaria del dispositivo', () => {
    const original = process.env.TZ
    afterEach(() => {
      process.env.TZ = original
    })
    it('Nueva York, Tokio y Madrid dan el mismo itinerario en hora de Madrid', () => {
      const answer = () =>
        journeys(plan('Llíria', 'Benimaclet', '2026-12-18T23:10:00+01:00')).map(
          (j) => `${clockAt(j.schedule!.depart)}-${clockAt(j.schedule!.arrive)}-${lines(j)}`,
        )
      const results = ['America/New_York', 'Asia/Tokyo', 'Europe/Madrid'].map((tz) => {
        process.env.TZ = tz
        return answer()
      })
      expect(results[0]).toEqual(results[2])
      expect(results[1]).toEqual(results[2])
    })
  })
})

describe('Fira València', () => {
  it('no entra en itinerarios ordinarios mientras no haya un servicio especial confirmado', () => {
    const r = planScheduled('X-fira-valencia', id('Benimaclet'), Date.now(), network, data)
    expect(r.status).not.toBe('ok')
  })
})

describe('incidencias (sintéticas)', () => {
  const at = '2026-12-18T10:00:00+01:00'
  const guimera = id('Àngel Guimerà')

  it('el registro publicado es válido y no contiene incidencias inventadas', () => {
    const known = {
      stations: new Set([...network.stations.keys()]),
      lines: new Set(network.lines.map((l) => l.id)),
    }
    for (const i of INCIDENTS) expect(incidentProblems(i, known)).toEqual([])
    expect(INCIDENTS).toEqual([])
  })

  it('el validador rechaza fechas sin desfase, fuentes incompletas y estaciones que no existen', () => {
    const known = { stations: new Set([guimera]), lines: new Set(['L2']) }
    const bad = incident({
      stations: ['S0'],
      from: '2026-12-01',
      sources: [{ publisher: '', title: '', url: 'x', date: '' }],
    })
    expect(incidentProblems(bad, known)).toEqual(
      expect.arrayContaining([
        'estación inexistente S0',
        '«from» no es ISO con desfase',
        'fuente incompleta',
      ]),
    )
  })

  it('estación cerrada confirmada: no se sube, ni se baja ni se cambia allí, y se avisa', () => {
    const base = journeys(plan('Llíria', 'Benimaclet', at))
    expect(base.some((j) => changes(j).includes(guimera))).toBe(true)
    const closed = incident({ id: 'cierre', stations: [guimera] })
    const all = journeys(plan('Llíria', 'Benimaclet', at, [closed]))
    for (const j of all) expect(changes(j)).not.toContain(guimera)
    const passing = all.filter((j) => stopsOf(j).includes(guimera))
    for (const j of passing) expect(j.schedule!.notices).toContain('cierre')
  })

  it('aviso preventivo: no cambia el itinerario, solo avisa', () => {
    const base = journeys(plan('Llíria', 'Benimaclet', at))
    const warn = incident({ id: 'preventivo', status: 'preventive', stations: [guimera] })
    const all = journeys(plan('Llíria', 'Benimaclet', at, [warn]))
    expect(all.map(lines)).toEqual(base.map(lines))
    expect(all[0]!.schedule!.notices).toContain('preventivo')
    expect(base[0]!.schedule!.notices).toEqual([])
  })

  it('tramo suspendido: ningún tren lo recorre', () => {
    const [a, b] = [id('Empalme'), id('Benimàmet')]
    const cut = incident({
      id: 'tramo',
      kind: 'section-suspended',
      stations: [a, b],
      lines: null,
    })
    const hops = journeys(plan('Llíria', 'Benimaclet', at, [cut])).flatMap((j) =>
      j.legs.flatMap((leg) =>
        leg.kind === 'ride'
          ? leg.options[0]!.stops.slice(1).map((s, i) =>
              [leg.options[0]!.stops[i], s].sort().join('|'),
            )
          : [],
      ),
    )
    expect(hops).not.toContain([a, b].sort().join('|'))
  })

  it('trenes que no paran: una línea pasa sin parar, las demás sí', () => {
    const skip = incident({ id: 'sin-parada', kind: 'no-stop', stations: [guimera], lines: ['L2'] })
    const ends = journeys(plan('Llíria', 'Benimaclet', at, [skip])).flatMap((j) =>
      j.legs.flatMap((leg) =>
        leg.kind === 'ride' && leg.options[0]!.line === 'L2' ? [leg.from, leg.to] : [],
      ),
    )
    expect(ends.length).toBeGreaterThan(0)
    expect(ends).not.toContain(guimera)
  })

  it('fuera de sus fechas o de su franja diaria no se aplica (franja que cruza la medianoche)', () => {
    const night = incident({ daily: { start: '22:00', end: '06:00' } })
    expect(incidentActive(night, Date.parse('2026-12-18T23:30:00+01:00'))).toBe(true)
    expect(incidentActive(night, Date.parse('2026-12-19T05:30:00+01:00'))).toBe(true)
    expect(incidentActive(night, Date.parse('2026-12-18T10:00:00+01:00'))).toBe(false)
    expect(incidentActive(night, Date.parse('2027-02-01T23:30:00+01:00'))).toBe(false)
    const later = incident({ stations: [guimera], from: '2027-01-10T00:00:00+01:00' })
    const all = journeys(plan('Llíria', 'Benimaclet', at, [later]))
    expect(all[0]!.schedule!.notices).toEqual([])
  })
})

describe('vista previa del recorrido', () => {
  const [j] = journeys(plan('Llíria', 'Benimaclet', '2026-12-25T10:00:00+01:00'))
  const timeline = previewTimeline(j!)

  it('una etapa por tramo, en orden, sin huecos', () => {
    expect(timeline.stages.map((s) => s.leg)).toEqual(j!.legs.map((_, i) => i))
    let clock = 0
    for (const s of timeline.stages) {
      expect(s.start).toBeCloseTo(clock)
      clock += s.hold + s.travel
    }
    expect(timeline.total).toBeCloseTo(clock)
  })

  it('primero espera en la parada, luego avanza, y termina en la llegada', () => {
    expect(previewFrame(timeline, 0)).toEqual({ stage: 0, phase: 'hold', progress: 0 })
    const first = timeline.stages[0]!
    const mid = previewFrame(timeline, first.hold + first.travel / 2)
    expect(mid.phase).toBe('travel')
    expect(mid.progress).toBeCloseTo(0.5)
    const second = previewFrame(timeline, timeline.stages[1]!.start + 0.1)
    expect(second).toMatchObject({ stage: 1, phase: 'hold' })
    expect(previewFrame(timeline, timeline.total + 5)).toMatchObject({ phase: 'done', progress: 1 })
  })
})

describe('enlaces compartidos', () => {
  it('«Salir ahora» guarda solo las estaciones', () => {
    const q = plannerQuery({
      origin: 'S70',
      destination: 'S67',
      departure: { mode: 'now' },
      option: 2,
    })
    expect(q).toEqual({ de: 'S70', a: 'S67' })
    expect(readPlannerQuery(q)).toEqual({
      from: 'S70',
      to: 'S67',
      departure: { mode: 'now' },
      option: 0,
    })
  })

  it('día y hora concretos guardan también la alternativa, de ida y vuelta', () => {
    const q = plannerQuery({
      origin: 'S54',
      destination: 'S67',
      departure: { mode: 'at', date: '20261225', time: '10:00' },
      option: 1,
    })
    expect(q).toEqual({ de: 'S54', a: 'S67', fecha: '2026-12-25', hora: '10:00', opcion: '2' })
    expect(readPlannerQuery(q)).toEqual({
      from: 'S54',
      to: 'S67',
      departure: { mode: 'at', date: '20261225', time: '10:00' },
      option: 1,
    })
  })

  it('un enlace incompleto o manipulado no se aplica a medias', () => {
    expect(readPlannerQuery({ de: 'S54' })).toBeNull()
    expect(readPlannerQuery({ de: 'S54', a: '<script>' })).toBeNull()
    expect(readPlannerQuery({ de: 'S54', a: 'S67', fecha: '2026-13-45', hora: '25:00' })).toEqual({
      from: 'S54',
      to: 'S67',
      departure: { mode: 'now' },
      option: 0,
    })
  })
})
