import file from '../../data/manual/incidents.json'
import type { Incident } from '@/domain/incidents'

/**
 * Service incidents the GTFS does not carry (closed stations, suspended sections, trains that do
 * not stop, special services), from our own register data/manual/incidents.json. Each one cites
 * an official source; nothing is invented and only `confirmed` ones change an itinerary. The
 * format is in that file and in src/domain/incidents.ts.
 */
export const INCIDENTS: readonly Incident[] = (file as unknown as { incidents: Incident[] })
  .incidents
