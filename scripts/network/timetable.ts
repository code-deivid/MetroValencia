/**
 * Horarios por estación, derivados solo del GTFS (`trips`, `stop_times`, `calendar_dates`).
 *
 * Un archivo por estación (`timetable/S20.json`), que la aplicación pide al abrir su ficha. Cada
 * salida es la hora programada de un viaje concreto: nunca se reconstruye sumando medianas.
 *
 * - La última parada de un viaje es una llegada, no una salida: no se incluye.
 * - Las horas son minutos desde el inicio del día de servicio y pueden pasar de 1440 (madrugada).
 * - El destino y el sentido salen de la variante (service/variants.json), que es la secuencia exacta
 *   de paradas del viaje: un servicio parcial tiene su propia variante y su propio destino.
 */
import type { Gtfs } from '../lib/gtfs.ts'
import { lineIdOf, variantId } from './service.ts'

export interface StationTimetable {
  station: string
  /** Variantes con salida desde la estación y posición de la estación en cada una. */
  calls: [variant: string, index: number][]
  /**
   * service_id → salidas por variante: [índice en `calls`, primer minuto, incrementos…].
   * Los incrementos entre salidas consecutivas comprimen mucho mejor que las horas absolutas.
   */
  services: Record<string, number[][]>
}

export interface TimetableIndex {
  files: Record<string, { bytes: number; sha256: string }>
}

export function buildTimetables(gtfs: Gtfs): Map<string, StationTimetable> {
  // estación → servicio → «variante|posición» → minutos
  const collected = new Map<string, Map<string, Map<string, number[]>>>()
  const ids = new Map<string, string>()
  for (const trip of gtfs.trips) {
    const sequence = `${trip.line}|${trip.stops.join('>')}`
    let id = ids.get(sequence)
    if (!id) ids.set(sequence, (id = variantId(lineIdOf(trip.line), trip.stops)))
    for (let i = 0; i < trip.stops.length - 1; i++) {
      const seconds = trip.departures[i]!
      if (seconds % 60 !== 0)
        throw new Error(
          `Viaje ${trip.id}: salida con segundos (${seconds}). El formato guarda minutos enteros: hay que ampliarlo.`,
        )
      if (seconds > trip.departures[i + 1]!)
        throw new Error(`Viaje ${trip.id}: las horas retroceden en la parada ${i + 1}`)
      const station = `S${trip.stops[i]!}`
      const services = collected.get(station) ?? new Map<string, Map<string, number[]>>()
      collected.set(station, services)
      const calls = services.get(trip.serviceId) ?? new Map<string, number[]>()
      services.set(trip.serviceId, calls)
      const key = `${id}|${i}`
      const minutes = calls.get(key)
      if (minutes) minutes.push(seconds / 60)
      else calls.set(key, [seconds / 60])
    }
  }

  const out = new Map<string, StationTimetable>()
  for (const stop of gtfs.stops.keys()) {
    const station = `S${stop}`
    const services = collected.get(station) ?? new Map<string, Map<string, number[]>>()
    const keys = [...new Set([...services.values()].flatMap((c) => [...c.keys()]))].sort()
    const position = new Map(keys.map((k, i) => [k, i]))
    out.set(station, {
      station,
      calls: keys.map((k) => {
        const [variant, index] = k.split('|') as [string, string]
        return [variant, Number(index)]
      }),
      services: Object.fromEntries(
        [...services]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([service, calls]) => [
            service,
            [...calls]
              .sort(([a], [b]) => position.get(a)! - position.get(b)!)
              .map(([key, minutes]) => {
                minutes.sort((a, b) => a - b)
                return [
                  position.get(key)!,
                  minutes[0]!,
                  ...minutes.slice(1).map((m, i) => m - minutes[i]!),
                ]
              }),
          ]),
      ),
    })
  }
  return out
}

/** Minutos absolutos de una fila de `services`. */
export function rowMinutes(row: number[]): number[] {
  let minute = 0
  return row.slice(1).map((delta) => (minute += delta))
}
