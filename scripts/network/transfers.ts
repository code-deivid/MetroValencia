/**
 * Conexiones a pie entre estaciones distintas (data/manual/transfers.json).
 *
 * Cada conexión procede de una fuente oficial y conserva su procedencia y sus fechas. Las
 * estaciones no se fusionan y el grafo ferroviario no se toca: es una capa aparte.
 *
 * - El tiempo caminando es el oficial o, si no se publica, una estimación por distancia que lo dice.
 * - El tiempo mínimo de transbordo es otra cosa: suma un margen para andenes y accesos, y solo
 *   sirve para planificar.
 * - El dibujo usa los pasillos de OSM indicados en el registro; si no hay, es esquemático (recto).
 */
import { meters, type LonLat } from '../lib/geo.ts'

/**
 * Cuándo se puede usar la conexión, según avisos oficiales. Es lo que necesita el planificador con
 * horarios para no recomendar un paso cerrado. Las fechas y horas son de Europe/Madrid.
 */
export interface TransferAvailability {
  /** Horario propio publicado, [apertura, cierre] en HH:MM; null: FGV no publica ninguno. */
  hours: [string, string] | null
  /** Cierres anunciados: cada día de `from` a `to`, entre `start` y `end` (si end < start, cruza la medianoche). */
  closures: { from: string; to: string; start: string; end: string; reason: string }[]
  /**
   * Días en los que es probable un cierre todavía sin anunciar: la conexión no se puede dar por
   * abierta hasta consultar el aviso oficial de ese año.
   */
  unconfirmed: { from: string; to: string; reason: string }[]
}

export interface ManualTransfer {
  id: string
  stations: [string, string]
  names: [string, string]
  status: 'operational' | 'closed' | 'planned'
  setting: 'underground' | 'street'
  /** Hay que salir de la red y volver a validar. */
  leavesNetwork: boolean
  revalidateMinutes: number | null
  distance: { meters: number; basis: 'official' | 'measured' }
  walk: { seconds: number; basis: 'official' } | null
  osmWays: number[] | null
  openedOn: string
  /** Disponibilidad conocida. Ver `TransferAvailability`. */
  availability: TransferAvailability
  /** Última fuente oficial que la da por abierta. */
  confirmedOn: string
  /** Última vez que el proyecto revisó las fuentes. */
  verifiedOn: string
  sources: { publisher: string; date: string; title: string; url: string; finding: string }[]
}

export interface ManualTransfers {
  walkingSpeed: { metersPerSecond: number }
  transferMargin: { seconds: number }
  transfers: ManualTransfer[]
}

export interface FootWay {
  id: number
  coords: LonLat[]
}

export interface TransferRecord {
  id: string
  from: string
  to: string
  bidirectional: true
  mode: 'walk'
  setting: 'underground' | 'street'
  leavesNetwork: boolean
  revalidateMinutes: number | null
  availability: TransferAvailability
  meters: number
  metersBasis: 'official' | 'measured'
  walkSeconds: number
  walkBasis: 'official' | 'estimated'
  minTransferSeconds: number
  openedOn: string
  confirmedOn: string
  verifiedOn: string
  sources: { publisher: string; date: string; title: string; url: string }[]
}

export interface TransferGeometry {
  id: string
  from: string
  to: string
  /** `mapped`: pasillo de OSM (sus extremos dentro de cada estación son esquemáticos). */
  geometry: 'mapped' | 'schematic'
  coords: LonLat[]
}

/** Encadena vías que comparten extremos en un único recorrido. */
export function chainWays(ways: FootWay[]): LonLat[] {
  const same = (a: LonLat, b: LonLat) => a[0] === b[0] && a[1] === b[1]
  const [first, ...rest] = ways
  if (!first) throw new Error('Sin vías que encadenar')
  let path = [...first.coords]
  for (const way of rest) {
    const c = way.coords
    if (same(path.at(-1)!, c[0]!)) path.push(...c.slice(1))
    else if (same(path.at(-1)!, c.at(-1)!)) path.push(...[...c].reverse().slice(1))
    else if (same(path[0]!, c.at(-1)!)) path = [...c.slice(0, -1), ...path]
    else if (same(path[0]!, c[0]!)) path = [...[...c].reverse().slice(0, -1), ...path]
    else throw new Error(`La vía peatonal ${way.id} no continúa el pasillo`)
  }
  return path
}

export function buildTransfers(
  manual: ManualTransfers,
  stationName: (gtfsStopId: string) => string | undefined,
  /** Punto donde se dibuja cada estación (id S…). */
  stationPoint: (station: string) => LonLat | undefined,
  footWays: Map<number, FootWay>,
): { records: TransferRecord[]; geometries: TransferGeometry[] } {
  const records: TransferRecord[] = []
  const geometries: TransferGeometry[] = []
  for (const t of manual.transfers) {
    if (t.status !== 'operational') continue
    // El registro repite los nombres para que un cambio de identificadores no pase inadvertido.
    t.stations.forEach((id, i) => {
      if (stationName(id) !== t.names[i])
        throw new Error(
          `Conexión ${t.id}: la parada ${id} se llama «${stationName(id)}», no «${t.names[i]}»`,
        )
    })
    if (!t.sources.length) throw new Error(`Conexión ${t.id} sin fuente`)
    const [from, to] = t.stations.map((id) => `S${id}`) as [string, string]
    const estimated = Math.ceil(t.distance.meters / manual.walkingSpeed.metersPerSecond / 60) * 60
    const walkSeconds = t.walk?.seconds ?? estimated
    records.push({
      id: t.id,
      from,
      to,
      bidirectional: true,
      mode: 'walk',
      setting: t.setting,
      leavesNetwork: t.leavesNetwork,
      revalidateMinutes: t.revalidateMinutes,
      availability: t.availability,
      meters: t.distance.meters,
      metersBasis: t.distance.basis,
      walkSeconds,
      walkBasis: t.walk ? 'official' : 'estimated',
      minTransferSeconds: walkSeconds + manual.transferMargin.seconds,
      openedOn: t.openedOn,
      confirmedOn: t.confirmedOn,
      verifiedOn: t.verifiedOn,
      sources: t.sources.map(({ publisher, date, title, url }) => ({
        publisher,
        date,
        title,
        url,
      })),
    })

    const [a, b] = [stationPoint(from), stationPoint(to)]
    if (!a || !b) throw new Error(`Conexión ${t.id}: estación sin posición`)
    let passage: LonLat[] = []
    if (t.osmWays) {
      passage = chainWays(
        t.osmWays.map((id) => {
          const way = footWays.get(id)
          if (!way)
            throw new Error(
              `Conexión ${t.id}: la vía peatonal ${id} no está en el extracto de OSM. Ejecuta data:osm:extract o revisa el registro.`,
            )
          return way
        }),
      )
      if (meters(a, passage[0]!) > meters(a, passage.at(-1)!)) passage.reverse()
    }
    geometries.push({
      id: t.id,
      from,
      to,
      geometry: t.osmWays ? 'mapped' : 'schematic',
      coords: [a, ...passage, b],
    })
  }
  return { records, geometries }
}
