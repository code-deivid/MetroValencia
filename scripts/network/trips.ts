/**
 * Viajes por variante, para el planificador con horarios (Entrega F). Derivado solo del GTFS
 * (`trips`, `stop_times`, `calendar_dates`).
 *
 * Los archivos por estación (`timetable/*`) no identifican el viaje: no sirven para seguir un tren
 * de una parada a la siguiente. Aquí cada viaje conserva su hora en todas sus paradas.
 *
 * Formato, por variante (secuencia exacta de paradas, como en service/variants.json):
 * - `patterns`: minutos desde la salida de la primera parada hasta cada parada, uno por parada (la
 *   última es la llegada). Muchos viajes comparten el mismo patrón.
 * - `services`: service_id → [patrón, primera salida, incrementos…], salidas en orden.
 * Las horas son minutos desde el inicio del día de servicio y pueden pasar de 1440. En el GTFS la
 * llegada y la salida de cada parada coinciden (comprobado: 0 filas distintas de 209.648).
 */
import type { Gtfs } from '../lib/gtfs.ts'
import { lineIdOf, variantId } from './service.ts'

export interface VariantTrips {
  patterns: number[][]
  services: Record<string, number[][]>
}

export interface TripsFile {
  variants: Record<string, VariantTrips>
}

export function buildTrips(gtfs: Gtfs): { file: TripsFile; trips: number } {
  // variante → patrón (texto) → servicio → salidas
  const collected = new Map<string, Map<string, Map<string, number[]>>>()
  const ids = new Map<string, string>()
  let count = 0
  for (const trip of gtfs.trips) {
    const sequence = `${trip.line}|${trip.stops.join('>')}`
    let id = ids.get(sequence)
    if (!id) ids.set(sequence, (id = variantId(lineIdOf(trip.line), trip.stops)))
    const times = trip.departures
    for (let i = 0; i < times.length; i++) {
      if (times[i]! % 60 !== 0)
        throw new Error(`Viaje ${trip.id}: hora con segundos. El formato guarda minutos enteros.`)
      if (i && times[i]! < times[i - 1]!)
        throw new Error(`Viaje ${trip.id}: las horas retroceden en la parada ${i + 1}`)
    }
    const start = times[0]! / 60
    const pattern = times.map((t) => t / 60 - start).join(',')
    const patterns = collected.get(id) ?? new Map<string, Map<string, number[]>>()
    collected.set(id, patterns)
    const services = patterns.get(pattern) ?? new Map<string, number[]>()
    patterns.set(pattern, services)
    const starts = services.get(trip.serviceId)
    if (starts) starts.push(start)
    else services.set(trip.serviceId, [start])
    count++
  }

  const variants: Record<string, VariantTrips> = {}
  for (const id of [...collected.keys()].sort()) {
    const patterns = collected.get(id)!
    const keys = [...patterns.keys()].sort()
    const services: Record<string, number[][]> = {}
    keys.forEach((key, p) => {
      for (const [service, starts] of patterns.get(key)!) {
        starts.sort((a, b) => a - b)
        const row = [p, starts[0]!, ...starts.slice(1).map((s, i) => s - starts[i]!)]
        ;(services[service] ??= []).push(row)
      }
    })
    variants[id] = {
      patterns: keys.map((k) => k.split(',').map(Number)),
      services: Object.fromEntries(Object.entries(services).sort(([a], [b]) => a.localeCompare(b))),
    }
  }
  return { file: { variants }, trips: count }
}
