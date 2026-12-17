import type { NetworkData } from '@/data/network'
import { item } from './assert'
import type { RideOption } from './planner'
import { OCCASIONAL_SHARE, serviceIndex } from './service'

/**
 * What to look for on a platform: the one place that decides how a direction is named.
 *
 * Three names are easily confused, so each has its own field:
 * - `destination`: where the trains of this ride end. Metrovalencia's GTFS names its trains by their
 *   last stop, and so do the front of the train and the platform signs.
 * - `terminal`: the end of the line as advertised on the map. A partial service ends earlier.
 * - former names: many stations were renamed in May 2022 and some signs still show the old name.
 *
 * Names are never rewritten as text: several old names now belong to another station («La Marina» is
 * today's Cabanyal, «Serrería» is Beteró), so everything is keyed by station id.
 */

export interface FormerName {
  name: string
  /**
   * Evidence that platform signs showed (or still show) it. Only what has been seen: everything else
   * is a former station name, not a claim about any particular sign.
   */
  seenOnSigns?: string
}

/**
 * Names replaced from 16 May 2022 on, when FGV renamed 23 stops and began changing its signs.
 * Source: FGV / Generalitat announcement of 10 May 2022 (SOURCES.md, «Nombres de estación»).
 */
export const FORMER_NAMES: Readonly<Record<string, FormerName>> = {
  S1: { name: 'Villanueva de Castellón' },
  S52: { name: 'Benaguasil 1r' },
  S53: { name: 'Benaguasil 2n' },
  S56: { name: 'Alboraya-Peris Aragó' },
  S68: { name: 'Facultats' },
  S79: { name: 'Alboraya-Palmaret' },
  S88: { name: 'Primat Reig' },
  S93: { name: 'Tarongers' },
  S94: { name: 'Serrería' },
  S96: { name: 'Eugènia Vinyes' },
  S97: { name: 'Les Arenes' },
  S99: { name: 'La Marina' },
  S110: { name: 'TVV' },
  S111: { name: 'Santa Gemma-Parc Científic UV' },
  S119: { name: 'Torre del Virrei' },
  S120: { name: 'Aragón' },
  S121: { name: 'Amistat-Casa de la Salud' },
  S123: { name: 'Marítim-Serrería', seenOnSigns: 'Foto del andén de Estadi Ciutat de València' },
  S125: { name: 'Grau-Canyamelar' },
  S126: { name: 'Marina Reial Joan Carles I' },
  S127: { name: 'Mediterrani' },
  S130: {
    name: 'Estadi del Llevant',
    seenOnSigns: 'Foto del andén de Estadi Ciutat de València',
  },
  S181: { name: 'Rosas' },
}

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/**
 * The former name of a station when it helps to recognise an old sign. Names that only grew or
 * changed their spelling («Tarongers», «Aragón») are recognisable as they are.
 */
export function formerName(station: string, official: string): string | null {
  const former = FORMER_NAMES[station]
  if (!former) return null
  const [a, b] = [plain(former.name), plain(official)]
  if (b.startsWith(a.slice(0, -1))) return null
  return former.name
}

export interface DestinationService {
  /** Last station of the trains. */
  station: string
  name: string
  formerName: string | null
  /** The trains end before the terminal advertised for the line. */
  partial: boolean
  /** Share of the trains making this ride that go there (0–1). */
  share: number
}

export interface RideDirection {
  line: string
  /** Destination of most trains that make the ride: the one to look for. */
  destination: DestinationService
  /** Other destinations that also get the user there, most frequent first. */
  alternatives: DestinationService[]
  /** Terminal of the line in this direction, when the main destination is a partial service. */
  terminal: { station: string; name: string } | null
  /** First stop after boarding: confirms the direction on the line diagram of the platform. */
  nextStop: { station: string; name: string }
  alight: { station: string; name: string }
}

/** Resolves the direction of a ride from the GTFS services that actually make it. */
export function rideDirection(
  ride: RideOption,
  network: Pick<NetworkData, 'lines' | 'stations' | 'variants'>,
): RideDirection {
  const name = (id: string) => network.stations.get(id)?.name ?? id
  const named = (station: string) => ({ station, name: name(station) })
  const line = network.lines.find((l) => l.id === ride.line)
  const terminals = new Set(line?.destinations.flat() ?? [])
  const total = ride.destinations.reduce((s, d) => s + d.trips, 0) || 1
  const services = ride.destinations.map(({ station, trips }): DestinationService => ({
    ...named(station),
    formerName: formerName(station, name(station)),
    partial: !terminals.has(station),
    share: trips / total,
  }))
  const destination = item(services, 0)

  // Where the full services of the same direction end, if this one falls short.
  const index = serviceIndex(network)
  const direction = index.variants.get(ride.variant)?.direction
  const full = network.variants
    .filter((v) => v.line === ride.line && v.direction === direction && v.role === 'full')
    .filter((v) => terminals.has(v.destination))
    .sort((a, b) => b.trips - a.trips)[0]

  return {
    line: ride.line,
    destination,
    // A handful of trips a year is noise on a platform; a regular partial service is not.
    alternatives: services.slice(1).filter((d) => d.share >= OCCASIONAL_SHARE),
    terminal: destination.partial && full ? named(full.destination) : null,
    nextStop: named(item(ride.stops, 1)),
    alight: named(item(ride.stops, -1)),
  }
}
