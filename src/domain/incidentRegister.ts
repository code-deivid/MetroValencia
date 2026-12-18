/**
 * Format of the incidents register (data/manual/incidents.json) and its checks. No imports, so
 * the data scripts can use it as it is (scripts/stations/validate.ts). Meaning and use of each
 * kind and status: src/domain/incidents.ts.
 */
export type IncidentKind = 'station-closed' | 'section-suspended' | 'no-stop' | 'special-service'
export type IncidentStatus = 'confirmed' | 'preventive'

export interface Incident {
  id: string
  kind: IncidentKind
  status: IncidentStatus
  /** Stations affected; for a suspended section, its stations in order (two or more). */
  stations: string[]
  /** Lines affected; null for every line. */
  lines: string[] | null
  /** ISO 8601 with offset. `to` null: until further notice. */
  from: string
  to: string | null
  /** A window repeated every day between `from` and `to` (Valencia time, may pass midnight). */
  daily: { start: string; end: string } | null
  title: { es: string; 'ca-ES-valencia'?: string; en?: string }
  sources: { publisher: string; title: string; url: string; date: string }[]
  /** Last time the sources were checked (YYYY-MM-DD). */
  updatedOn: string
}

/** What is wrong with a register entry; empty when it is valid. */
export function incidentProblems(
  i: Incident,
  known: { stations: ReadonlySet<string>; lines: ReadonlySet<string> },
): string[] {
  const out: string[] = []
  const kinds: IncidentKind[] = [
    'station-closed',
    'section-suspended',
    'no-stop',
    'special-service',
  ]
  if (!i.id) out.push('sin id')
  if (!kinds.includes(i.kind)) out.push(`tipo desconocido ${String(i.kind)}`)
  if (i.status !== 'confirmed' && i.status !== 'preventive') out.push('estado desconocido')
  if (!i.stations.length) out.push('sin estaciones')
  for (const s of i.stations) if (!known.stations.has(s)) out.push(`estación inexistente ${s}`)
  for (const l of i.lines ?? []) if (!known.lines.has(l)) out.push(`línea inexistente ${l}`)
  if (i.kind === 'section-suspended' && i.stations.length < 2)
    out.push('tramo de menos de dos estaciones')
  if (i.kind === 'no-stop' && !i.lines?.length) out.push('«no-stop» necesita sus líneas')
  const offset = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?([+-]\d\d:\d\d|Z)$/
  if (!offset.test(i.from) || Number.isNaN(Date.parse(i.from)))
    out.push('«from» no es ISO con desfase')
  if (i.to !== null && (!offset.test(i.to) || !(Date.parse(i.to) > Date.parse(i.from))))
    out.push('«to» no es ISO con desfase posterior a «from»')
  const clock = /^([01]\d|2[0-3]):[0-5]\d$/
  if (i.daily && (!clock.test(i.daily.start) || !clock.test(i.daily.end)))
    out.push('franja diaria no válida')
  if (!i.title.es) out.push('sin título en castellano')
  if (!i.sources.length) out.push('sin fuente')
  for (const s of i.sources)
    if (
      !s.publisher ||
      !s.title ||
      !/^https?:\/\//.test(s.url) ||
      !/^\d{4}-\d\d-\d\d$/.test(s.date)
    )
      out.push('fuente incompleta')
  if (!/^\d{4}-\d\d-\d\d$/.test(i.updatedOn)) out.push('sin fecha de actualización')
  return out
}
