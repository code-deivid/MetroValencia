/**
 * Registro de vías y andenes (data/manual/platforms.json). Modelo en docs/data/vias-y-andenes.md.
 *
 * El GTFS no trae vías ni andenes y OSM no basta para saber qué tren sale por cada uno: nada de esto
 * se deduce. Solo entran asignaciones comprobadas, con su fuente y su fecha. Mientras el registro
 * esté vacío, la aplicación no muestra ninguna vía.
 */
export interface PlatformAssignment {
  /** Estación (S…). */
  station: string
  /** Línea (L…). */
  line: string
  /** Sentido de circulación de la línea, como en service/variants.json. */
  direction: 0 | 1
  /** Destinos comerciales (S…) a los que se aplica; null: todos los de ese sentido. */
  destinations: string[] | null
  /** Variantes de servicio a las que se limita; null: todas. */
  variants: string[] | null
  /** Número o letra de la vía tal como figura en la señalización. */
  track: string
  /** Identificador del andén, solo si la señalización lo distingue de la vía. */
  platform: string | null
  /** `probable` y `outdated` se conservan para revisarlas, pero nunca se muestran. */
  status: 'verified' | 'probable' | 'outdated'
  source: {
    type: 'photo' | 'official' | 'field'
    reference: string
    /** Fecha de la foto o del documento. */
    date: string
  }
  verifiedOn: string
  notes: string | null
  /** Circunstancias conocidas en las que la asignación cambia. */
  exceptions: string[]
}

export interface PlatformRegister {
  assignments: PlatformAssignment[]
}

export interface PlatformContext {
  stations: Set<string>
  variants: { id: string; line: string; direction: number; stops: string[] }[]
}

const DATE = /^\d{4}-\d\d-\d\d$/

/** Errores del registro: referencias inexistentes, falta de prueba o asignaciones contradictorias. */
export function checkPlatforms(register: PlatformRegister, network: PlatformContext): string[] {
  const errors: string[] = []
  const tracks = new Map<string, string>()
  register.assignments.forEach((a, i) => {
    const at = `vías[${i}] ${a.station} ${a.line}/${a.direction}`
    if (!network.stations.has(a.station)) errors.push(`${at}: estación inexistente`)
    const served = network.variants.filter(
      (v) => v.line === a.line && v.direction === a.direction && v.stops.includes(a.station),
    )
    if (!served.length) errors.push(`${at}: la línea no pasa por la estación en ese sentido`)
    for (const d of a.destinations ?? [])
      if (!served.some((v) => v.stops.at(-1) === d)) errors.push(`${at}: destino ${d} inexistente`)
    for (const id of a.variants ?? [])
      if (!served.some((v) => v.id === id)) errors.push(`${at}: variante ${id} inexistente`)
    if (!a.track.trim()) errors.push(`${at}: sin vía`)
    if (!a.source.reference.trim() || !DATE.test(a.source.date) || !DATE.test(a.verifiedOn))
      errors.push(`${at}: sin fuente o sin fecha de comprobación`)
    if (a.status !== 'verified') return
    for (const v of served) {
      if (a.destinations && !a.destinations.includes(v.stops.at(-1)!)) continue
      if (a.variants && !a.variants.includes(v.id)) continue
      const key = `${a.station}|${v.id}`
      const track = `${a.track}|${a.platform ?? ''}`
      if (tracks.has(key) && tracks.get(key) !== track)
        errors.push(`${at}: dos vías distintas para la variante ${v.id}`)
      tracks.set(key, track)
    }
  })
  return errors
}
