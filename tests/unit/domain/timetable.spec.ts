import { describe, expect, it } from 'vitest'
import type { NetworkVariant } from '@/data/network'
import { decodeTimetable, type ServiceCalendar } from '@/data/timetable'
import { addDays, clockAt, dateAt, serviceDayStart, weekdayOf } from '@/domain/serviceTime'
import {
  dayDepartures,
  dayKind,
  directionGroups,
  firstDepartureAfter,
  mainDestinations,
  minutesUntil,
  upcomingDepartures,
} from '@/domain/timetable'

/** Instant of a clock time in Valencia, written with its offset. */
const at = (iso: string) => Date.parse(iso)

const variant = (
  id: string,
  line: string,
  direction: 0 | 1,
  stops: string[],
  trips = 10,
): NetworkVariant => ({
  id,
  line,
  stops,
  origin: stops[0]!,
  destination: stops.at(-1)!,
  headsigns: [],
  direction,
  role: 'full',
  trips,
  legSeconds: [],
})
const full = variant('full', 'L1', 0, ['A', 'B', 'C', 'D'])
const partial = variant('partial', 'L1', 0, ['A', 'B', 'C'], 5)
const back = variant('back', 'L1', 1, ['D', 'C', 'B', 'A'])
const other = variant('other', 'L2', 0, ['A', 'B', 'X'], 3)
const variants = new Map([full, partial, back, other].map((v) => [v.id, v]))
const network = { variants: [...variants.values()], lines: [] }

const calendar: ServiceCalendar = {
  validFrom: '20261216',
  validTo: '20261220',
  services: [
    { id: 'work', dates: ['20261216', '20261217'], weekdays: [0, 0, 1, 1, 0, 0, 0], trips: 1 },
    { id: 'night', dates: ['20261218'], weekdays: [0, 0, 0, 0, 1, 0, 0], trips: 1 },
    { id: 'sunday', dates: ['20261220'], weekdays: [0, 0, 0, 0, 0, 0, 1], trips: 1 },
  ],
}
const timetable = decodeTimetable({
  station: 'B',
  calls: [
    ['full', 1],
    ['partial', 1],
    ['back', 2],
    ['other', 1],
  ],
  services: {
    // 08:00, 08:10, 23:50 · 08:05 · 08:07 · 08:10
    work: [
      [0, 480, 10, 940],
      [1, 485],
      [2, 487],
      [3, 490],
    ],
    // 22:00, 25:30
    night: [[0, 1320, 210]],
    sunday: [[2, 540]],
  },
})

describe('hora del servicio', () => {
  it('cuenta desde las 12 h antes del mediodía, también con cambio de hora', () => {
    expect(serviceDayStart('20261217')).toBe(at('2026-12-17T00:00:00+01:00'))
    expect(serviceDayStart('20270701')).toBe(at('2027-07-01T00:00:00+02:00'))
    // 28/03/2027: la noche dura una hora menos; el origen no es la medianoche.
    expect(serviceDayStart('20270328')).toBe(at('2027-03-27T23:00:00+01:00'))
    expect(clockAt(serviceDayStart('20270328') + 6 * 3600_000)).toBe('06:00')
  })

  it('un tren de madrugada en la noche del cambio sale a su hora real', () => {
    // 25:30 y 26:30 del sábado 27: a las 2:00 el reloj pasa a las 3:00.
    const start = serviceDayStart('20270327')
    expect(clockAt(start + 25.5 * 3600_000)).toBe('01:30')
    expect(clockAt(start + 26.5 * 3600_000)).toBe('03:30')
  })

  it('usa la fecha de València, no la del dispositivo ni la UTC', () => {
    expect(dateAt(at('2026-12-17T23:30:00Z'))).toBe('20261218')
    expect(clockAt(at('2026-12-17T23:30:00Z'))).toBe('00:30')
    expect(addDays('20261231', 1)).toBe('20270101')
    expect(weekdayOf('20261217')).toBe(3)
  })
})

describe('salidas', () => {
  const upcoming = (iso: string, filter?: Parameters<typeof dayDepartures>[4]) =>
    upcomingDepartures(timetable, calendar, variants, at(iso), filter)

  it('da la hora programada y el destino de cada viaje, en orden', () => {
    const list = dayDepartures(timetable, calendar, variants, '20261217')
    expect(list.map((d) => `${clockAt(d.at)} ${d.line} ${d.destination}`)).toEqual([
      '08:00 L1 D',
      '08:05 L1 C',
      '08:07 L1 A',
      '08:10 L1 D',
      '08:10 L2 X',
      '23:50 L1 D',
    ])
    expect(list.filter((d) => d.last).map((d) => d.variant)).toEqual(['back', 'other', 'full'])
  })

  it('mantiene un tren hasta que acaba su minuto', () => {
    expect(upcoming('2026-12-17T08:05:59+01:00')[0]?.variant).toBe('partial')
    expect(upcoming('2026-12-17T08:06:00+01:00')[0]?.variant).toBe('back')
    expect(minutesUntil(at('2026-12-17T08:05:00+01:00'), at('2026-12-17T08:04:59+01:00'))).toBe(1)
  })

  it('tras la medianoche siguen los trenes del día de servicio anterior', () => {
    const [next, ...rest] = upcoming('2026-12-19T00:40:00+01:00')
    expect(next).toMatchObject({ serviceDate: '20261218', destination: 'D' })
    expect(clockAt(next!.at)).toBe('01:30')
    expect(rest).toEqual([])
    // Antes de medianoche también se ve.
    expect(upcoming('2026-12-18T23:55:00+01:00').map((d) => clockAt(d.at))).toEqual(['01:30'])
  })

  it('filtra por línea y por dirección', () => {
    const now = '2026-12-17T07:00:00+01:00'
    expect(upcoming(now, { line: 'L2', variants: null })).toHaveLength(1)
    expect(
      upcoming(now, { line: null, variants: new Set(['back']) }).map((d) => d.destination),
    ).toEqual(['A'])
  })

  it('sin más salidas, busca el siguiente día con servicio', () => {
    expect(upcoming('2026-12-19T12:00:00+01:00')).toEqual([])
    const first = firstDepartureAfter(timetable, calendar, variants, '20261219')
    expect(first).toMatchObject({ serviceDate: '20261220', destination: 'A' })
    expect(firstDepartureAfter(timetable, calendar, variants, '20261220')).toBeNull()
    expect(firstDepartureAfter(timetable, calendar, variants, '20261101')?.serviceDate).toBe(
      '20261216',
    )
  })

  it('distingue horario habitual, sin servicio y fuera de vigencia', () => {
    expect(dayKind(calendar, '20261217')).toBe('usual')
    expect(dayKind(calendar, '20261219')).toBe('none')
    expect(dayKind(calendar, '20261215')).toBe('before')
    expect(dayKind(calendar, '20261221')).toBe('after')
    const holiday: ServiceCalendar = {
      ...calendar,
      validTo: '20261224',
      services: [
        { id: 'work', dates: ['20261216', '20261217'], weekdays: [0, 0, 1, 2, 0, 0, 0], trips: 1 },
        { id: 'odd', dates: ['20261224'], weekdays: [0, 0, 0, 1, 0, 0, 0], trips: 1 },
        {
          id: 'sunday',
          dates: ['20261220', '20261223'],
          weekdays: [0, 0, 0.5, 0, 0, 0, 1],
          trips: 1,
        },
      ],
    }
    expect(dayKind(holiday, '20261223')).toBe('holiday')
    expect(dayKind(holiday, '20261224')).toBe('special')
  })
})

describe('direcciones', () => {
  it('agrupa por la siguiente parada o por el sentido de la línea', () => {
    const groups = directionGroups('B', network)
    expect(groups.map((g) => [...g.variants].sort())).toEqual([
      ['full', 'partial'],
      ['back'],
      ['other'],
    ])
    expect(mainDestinations(groups[0]!, null)).toEqual(['D', 'C'])
    expect(mainDestinations(groups[0]!, 'L2')).toEqual([])
  })

  it('en la última parada solo quedan los trenes que salen', () => {
    expect(directionGroups('D', network).map((g) => [...g.variants])).toEqual([['back']])
  })
})
