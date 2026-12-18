import file from '../../data/manual/special-stations.json'
import { parseFareZone, type FareZone } from '@/domain/fareZones'

/**
 * Stations with a special service only, outside the official GTFS (Fira València, on line 4, open
 * for some events). The GTFS is never changed: they come from our own register,
 * data/manual/special-stations.json, where every fact cites its source. They are stations of the
 * app (search, card, plan, map) but never part of an ordinary itinerary, and they have no times
 * of their own: `schedule` stays null until the operator confirms a special service with dates.
 */
export interface SpecialService {
  /** `event`: runs only on the days of some events (fairs). */
  kind: 'event'
  /** The station of the line the branch leaves from, past which it turns off. */
  branchFrom: string
  /** A confirmed special service, with its dates. None so far. */
  schedule: { from: string; to: string; url: string } | null
  verifiedOn: string
  sources: { publisher: string; date: string; title: string; url: string | null }[]
  /** Track of the branch from where it leaves the line to the stop, [lon, lat] (OSM, ODbL). */
  track: [number, number][]
}

export interface SpecialStation {
  id: string
  name: string
  lines: string[]
  position: [number, number]
  zone: FareZone | null
  special: SpecialService
}

interface RawSpecial {
  id: string
  name: string
  lines: string[]
  zone: string
  position: number[]
  service: {
    kind: string
    branchFrom: string
    schedule: SpecialService['schedule']
    verifiedOn: string
  }
  evidence: { publisher: string; date: string; title: string; url: string | null }[]
  track: { coordinates: number[][] }
}

export const SPECIAL_STATIONS: SpecialStation[] = (file.stations as RawSpecial[]).map((s) => ({
  id: s.id,
  name: s.name,
  lines: s.lines,
  position: s.position as [number, number],
  zone: parseFareZone(s.zone),
  special: {
    kind: 'event',
    branchFrom: s.service.branchFrom,
    schedule: s.service.schedule,
    verifiedOn: s.service.verifiedOn,
    sources: s.evidence.map(({ publisher, date, title, url }) => ({ publisher, date, title, url })),
    track: s.track.coordinates as [number, number][],
  },
}))
