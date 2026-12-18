import type { LineMode, NetworkData } from '@/data/network'
import type { Place, StationInfo } from '@/data/stationInfo'
import type { Locale } from '@/i18n'
import type { FareZone } from './fareZones'
import { landmarkOf, type Landmark } from './landmarks'
import { walkMinutes, walksFrom } from './walks'

/**
 * What can be said about a station, and only what has a source: lines and termini (GTFS), the
 * fare zone (GTFS), underground or not (OSM tunnels), the municipality and neighbourhood (OSM
 * boundaries, checked against Wikidata; official local names, as on the signs), official walking connections, and a landmark by id. The
 * card turns it into two or three sentences in the user's language; nothing is invented to fill a
 * gap: a missing fact is simply not mentioned.
 */
export interface StationProfile {
  modes: LineMode[]
  /** Lines with regular service, in network order. */
  lines: string[]
  /** Lines that start or end here (commercial termini). */
  termini: string[]
  interchange: boolean
  /** Served only during some events, outside the GTFS (Fira València). */
  special: boolean
  zone: FareZone | null
  setting: StationInfo['setting']
  place:
    | { kind: 'neighbourhood'; neighbourhood: string; district: string | null; town: string }
    | { kind: 'town'; town: string }
    | null
  walks: { to: string; minutes: number }[]
  landmark: Landmark | null
}

export function stationProfile(
  id: string,
  data: Pick<NetworkData, 'lines' | 'stations' | 'transfers'>,
  info: StationInfo | null,
  locale: Locale = 'es',
): StationProfile | null {
  const station = data.stations.get(id)
  if (!station) return null
  // The station's own lines (GTFS), not the occasional ones (L5 and L7 at Benimaclet).
  const lines = data.lines.map((l) => l.id).filter((l) => station.lines.includes(l))
  const modes = [
    ...new Set(lines.map((l) => data.lines.find((x) => x.id === l)?.mode ?? 'metro')),
  ].sort() as LineMode[]
  // The main destinations at each end of a line are its termini (lines.json).
  const termini = data.lines
    .filter((l) => lines.includes(l.id) && l.destinations.flat().includes(id))
    .map((l) => l.id)
  // The local name, or its Valencian form in Valencian (Villanueva de Castellón / Castelló).
  const local = (p: Place | null) =>
    p ? (locale === 'ca-ES-valencia' && p.ca ? p.ca : p.name) : null
  const town = local(info?.municipality ?? null)
  const neighbourhood = local(info?.neighbourhood ?? null)
  return {
    modes,
    lines,
    termini,
    interchange: lines.length > 1,
    special: !!station.special,
    zone: station.zone,
    setting: info?.setting ?? null,
    place: !town
      ? null
      : neighbourhood
        ? { kind: 'neighbourhood', neighbourhood, district: local(info?.district ?? null), town }
        : { kind: 'town', town },
    walks: walksFrom(id, data.transfers).map(({ transfer, to }) => ({
      to,
      minutes: walkMinutes(transfer),
    })),
    landmark: landmarkOf(id),
  }
}
