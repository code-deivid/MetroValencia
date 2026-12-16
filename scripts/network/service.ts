/**
 * Modelo de servicio derivado solo del GTFS (licencia MITRAMS) y de data/manual/lines.json:
 * líneas, variantes de recorrido, sentidos, calendario y clasificación de estaciones.
 * No usa ningún dato de OSM, para que estos archivos no sean una base de datos derivada de OSM.
 */
import { createHash } from 'node:crypto'
import type { Gtfs, GtfsPattern } from '../lib/gtfs.ts'

export interface LineDef {
  id: string
  ref: string
  mode: 'metro' | 'tram'
  color: string
  axis: [string, string]
}

/** Una estación es «propia» de una línea si la sirve al menos este porcentaje de sus viajes. */
export const OWN_STATION_SHARE = 0.1

export type VariantRole = 'full' | 'partial' | 'skip-stop' | 'cross-track'

export interface Variant {
  id: string
  line: string
  stops: string[]
  origin: string
  destination: string
  headsigns: string[]
  routeIds: string[]
  direction: 0 | 1
  directionMethod: 'axis-order' | 'axis-distance'
  role: VariantRole
  /** Visible en la vista general (solo los recorridos completos de la propia línea). */
  overview: boolean
  /** Estaciones que no son propias de la línea (recorridos por la vía de otra línea). */
  foreignStops: string[]
  trips: number
  /** Mediana del tiempo de viaje entre paradas consecutivas (s), según stop_times. */
  legSeconds: number[]
  tripsByService: Record<string, number>
  firstDeparture: number
  lastDeparture: number
}

export function variantId(line: string, stops: string[]): string {
  const hash = createHash('sha1')
    .update(`${line}|${stops.join('>')}`)
    .digest('hex')
    .slice(0, 6)
  return `${line}-${stops[0]}-${stops.at(-1)}-${hash}`
}

function isSubsequence(small: string[], big: string[]): { sub: boolean; contiguous: boolean } {
  let j = 0
  let first = -1
  let last = -1
  for (let i = 0; i < big.length && j < small.length; i++) {
    if (big[i] === small[j]) {
      if (first < 0) first = i
      last = i
      j++
    }
  }
  const sub = j === small.length
  return { sub, contiguous: sub && last - first + 1 === small.length }
}

export function lineIdOf(ref: string): string {
  return `L${ref}`
}

export function buildVariants(
  gtfs: Gtfs,
  lines: LineDef[],
  positions: Map<string, [number, number]>,
): { variants: Variant[]; ownStations: Map<string, Set<string>> } {
  const tripById = new Map(gtfs.trips.map((t) => [t.id, t]))
  const byLine = new Map<string, GtfsPattern[]>()
  for (const p of gtfs.patterns) byLine.set(p.line, [...(byLine.get(p.line) ?? []), p])

  const variants: Variant[] = []
  const ownStations = new Map<string, Set<string>>()
  for (const def of lines) {
    const patterns = byLine.get(def.ref) ?? []
    if (!patterns.length) throw new Error(`La línea ${def.id} no tiene viajes en el GTFS`)
    const total = patterns.reduce((s, p) => s + p.tripIds.length, 0)
    const coverage = new Map<string, number>()
    for (const p of patterns)
      for (const s of new Set(p.stops)) coverage.set(s, (coverage.get(s) ?? 0) + p.tripIds.length)
    const own = new Set(
      [...coverage].filter(([, c]) => c / total >= OWN_STATION_SHARE).map(([s]) => s),
    )
    ownStations.set(def.id, own)

    // Patrón de referencia del sentido 0: contiene axis[0] antes que axis[1]; el más largo.
    const [a0, a1] = def.axis
    const reference = patterns
      .filter(
        (p) =>
          p.stops.includes(a0) && p.stops.includes(a1) && p.stops.indexOf(a0) < p.stops.indexOf(a1),
      )
      .sort((x, y) => y.stops.length - x.stops.length || y.tripIds.length - x.tripIds.length)[0]
    if (!reference) throw new Error(`${def.id}: ningún viaje recorre el eje ${a0} → ${a1}`)
    const refIndex = new Map(reference.stops.map((s, i) => [s, i]))
    const dist2 = (a: string, b: string) => {
      const p = positions.get(a)!
      const q = positions.get(b)!
      return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2
    }

    const lineVariants: Variant[] = patterns.map((p) => {
      const shared = p.stops.filter((s) => refIndex.has(s))
      let direction: 0 | 1
      let directionMethod: Variant['directionMethod']
      if (shared.length >= 2) {
        direction = refIndex.get(shared[0]!)! < refIndex.get(shared.at(-1)!)! ? 0 : 1
        directionMethod = 'axis-order'
      } else {
        // Sin dos estaciones comunes: el origen está más cerca del inicio del eje → sentido 0.
        direction = dist2(p.stops[0]!, a0) - dist2(p.stops.at(-1)!, a0) < 0 ? 0 : 1
        directionMethod = 'axis-distance'
      }
      const tripsByService: Record<string, number> = {}
      let firstDeparture = Infinity
      let lastDeparture = -Infinity
      for (const id of p.tripIds) {
        const t = tripById.get(id)!
        tripsByService[t.serviceId] = (tripsByService[t.serviceId] ?? 0) + 1
        firstDeparture = Math.min(firstDeparture, t.departures[0]!)
        lastDeparture = Math.max(lastDeparture, t.departures[0]!)
      }
      const legSeconds = p.stops.slice(1).map((_, i) => {
        const values = p.tripIds.map((id) => {
          const d = tripById.get(id)!.departures
          return d[i + 1]! - d[i]!
        })
        values.sort((x, y) => x - y)
        return values[Math.floor(values.length / 2)]!
      })
      const foreignStops = p.stops.filter((s) => !own.has(s))
      return {
        id: variantId(def.id, p.stops),
        line: def.id,
        stops: p.stops,
        origin: p.stops[0]!,
        destination: p.stops.at(-1)!,
        headsigns: [...p.headsigns].sort(),
        routeIds: [...p.routeIds].sort(),
        direction,
        directionMethod,
        role: foreignStops.length ? 'cross-track' : 'full',
        overview: false,
        foreignStops,
        trips: p.tripIds.length,
        legSeconds,
        tripsByService: Object.fromEntries(Object.entries(tripsByService).sort()),
        firstDeparture,
        lastDeparture,
      }
    })

    // Recorridos parciales: subsecuencia de otro recorrido propio del mismo sentido.
    for (const v of lineVariants) {
      if (v.role === 'cross-track') continue
      for (const other of lineVariants) {
        if (other === v || other.role === 'cross-track' || other.direction !== v.direction) continue
        if (other.stops.length <= v.stops.length) continue
        const { sub, contiguous } = isSubsequence(v.stops, other.stops)
        if (!sub) continue
        if (contiguous) v.role = 'partial'
        else if (v.role !== 'partial') v.role = 'skip-stop'
      }
      v.overview = v.role === 'full'
    }
    variants.push(...lineVariants)
  }
  variants.sort((a, b) => a.id.localeCompare(b.id))
  return { variants, ownStations }
}

export type StationKind = 'single' | 'branch-point' | 'shared' | 'interchange'

export interface StationClass {
  kind: StationKind
  /** Líneas para las que la estación es propia. */
  lines: string[]
  /** Líneas que solo pasan en recorridos por vía de otra línea. */
  occasionalLines: string[]
  reasons: ('branch' | 'crossing' | 'terminus')[]
}

/**
 * Clasifica cada estación según el GTFS:
 *  - shared: varias líneas con las mismas estaciones vecinas (circulan juntas por el mismo tramo);
 *  - interchange: las líneas se separan, se cruzan o alguna termina en ella;
 *  - branch-point: una sola línea, pero sus recorridos se ramifican (más de dos estaciones vecinas).
 * No se crean transbordos a pie por proximidad.
 */
export function classifyStations(
  variants: Variant[],
  stationIds: string[],
): Map<string, StationClass> {
  const neighbours = new Map<string, Map<string, Set<string>>>() // estación → línea → vecinas
  const occasional = new Map<string, Set<string>>()
  for (const v of variants) {
    v.stops.forEach((s, i) => {
      if (v.role === 'cross-track' && v.foreignStops.includes(s)) {
        if (!occasional.has(s)) occasional.set(s, new Set())
        occasional.get(s)!.add(v.line)
        return
      }
      if (!v.overview) return
      const byLine = neighbours.get(s) ?? new Map<string, Set<string>>()
      neighbours.set(s, byLine)
      const set = byLine.get(v.line) ?? new Set<string>()
      byLine.set(v.line, set)
      if (i > 0) set.add(v.stops[i - 1]!)
      if (i < v.stops.length - 1) set.add(v.stops[i + 1]!)
    })
  }
  const result = new Map<string, StationClass>()
  for (const id of stationIds) {
    const byLine = neighbours.get(id) ?? new Map<string, Set<string>>()
    const lines = [...byLine.keys()].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
    const occasionalLines = [...(occasional.get(id) ?? [])].filter((l) => !byLine.has(l)).sort()
    const reasons = new Set<StationClass['reasons'][number]>()
    if (lines.length > 1) {
      const sets = lines.map((l) => byLine.get(l)!)
      const key = (s: Set<string>) => [...s].sort().join(',')
      if (new Set(sets.map(key)).size > 1) {
        for (const s of sets) if (s.size === 1) reasons.add('terminus')
        for (let i = 0; i < sets.length; i++)
          for (let j = i + 1; j < sets.length; j++) {
            const common = [...sets[i]!].filter((x) => sets[j]!.has(x)).length
            if (common === 0) reasons.add('crossing')
            else if (
              key(sets[i]!) !== key(sets[j]!) &&
              !(sets[i]!.size === 1 || sets[j]!.size === 1)
            )
              reasons.add('branch')
          }
        if (!reasons.size) reasons.add('branch')
      }
    }
    if (lines.length === 1 && byLine.get(lines[0]!)!.size > 2) reasons.add('branch')
    result.set(id, {
      kind:
        lines.length <= 1
          ? reasons.size
            ? 'branch-point'
            : 'single'
          : reasons.size
            ? 'interchange'
            : 'shared',
      lines,
      occasionalLines,
      reasons: [...reasons].sort(),
    })
  }
  return result
}

export interface ServiceDay {
  id: string
  dates: string[]
  /** Fechas por día de la semana (0 = lunes … 6 = domingo). */
  weekdays: number[]
  trips: number
}

export function buildCalendar(gtfs: Gtfs): ServiceDay[] {
  const services = new Map<string, ServiceDay>()
  for (const [date, ids] of gtfs.servicesByDate) {
    const d = new Date(
      Date.UTC(Number(date.slice(0, 4)), Number(date.slice(4, 6)) - 1, Number(date.slice(6, 8))),
    )
    const weekday = (d.getUTCDay() + 6) % 7
    for (const id of ids) {
      const s = services.get(id) ?? { id, dates: [], weekdays: [0, 0, 0, 0, 0, 0, 0], trips: 0 }
      s.dates.push(date)
      s.weekdays[weekday]!++
      services.set(id, s)
    }
  }
  for (const t of gtfs.trips) {
    const s = services.get(t.serviceId)
    if (s) s.trips++
  }
  return [...services.values()]
    .map((s) => ({ ...s, dates: s.dates.sort() }))
    .sort((a, b) => a.id.localeCompare(b.id))
}
