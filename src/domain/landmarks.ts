/**
 * Stations marked with a pictogram next to their name, by stable id (never by comparing names).
 * `S182` is GTFS `stop_id` 182, «Aeroport» (L3 and L5), the only station in fare zone «+».
 * The official name is kept as it is: the pictogram only adds, it never replaces.
 */
export const AIRPORT_STATION_ID = 'S182'

export type Landmark = 'airport'

export function landmarkOf(stationId: string | null | undefined): Landmark | null {
  return stationId === AIRPORT_STATION_ID ? 'airport' : null
}
