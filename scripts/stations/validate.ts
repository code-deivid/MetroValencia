/**
 * Validates the station card data before it is published: every station has an entry, every
 * approved photo has its WebP files, author, source, licence and alt text in the three languages,
 * the licence is one that allows reuse with credit, and every address names its source. Stations
 * with a special service only (data/manual/special-stations.json) stay outside the GTFS, have no
 * schedule until one is confirmed, cite their sources and end their branch on their stop.
 *
 * Uso: node scripts/stations/validate.ts  (también dentro de npm run data:validate)
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { incidentProblems, type Incident } from '../../src/domain/incidentRegister.ts'

const read = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T
const { version } = read<{ version: string }>('public/data/latest.json')
const stations = read<{ id: string; zone: string }[]>(
  join('public/data', version, 'service/stations.json'),
)
const info = read<{ stations: Record<string, Record<string, unknown>> }>(
  'public/stations/info.json',
).stations
const photos = read<{ photos: Record<string, unknown>[] }>('data/manual/station-photos.json').photos

const LICENCES = /^(CC0|Public domain|CC BY(-SA)? [234]\.0)$/i
const LOCALES = ['es', 'ca-ES-valencia', 'en']
const errors: string[] = []
const fail = (msg: string) => errors.push(msg)

for (const { id, zone } of stations) {
  if (!info[id]) fail(`${id}: sin entrada en public/stations/info.json`)
  if (!['A', 'B', 'A B', '+'].includes(zone)) fail(`${id}: zona tarifaria desconocida «${zone}»`)
  const entries = photos.filter((p) => p.station === id)
  if (entries.length !== 1) fail(`${id}: ${entries.length} entradas de foto (se espera una)`)
}

interface Special {
  id: string
  lines: string[]
  zone: string
  position: [number, number]
  service: { branchFrom: string; schedule: unknown }
  evidence: { publisher: string; title: string; url: string | null }[]
  track: { osmWays: number[]; coordinates: [number, number][] }
}
const specials = read<{ stations: Special[] }>('data/manual/special-stations.json').stations
const gtfs = new Map(stations.map((s) => [s.id, s]))
const metres = (a: [number, number], b: [number, number]) =>
  Math.hypot((a[0] - b[0]) * 85950, (a[1] - b[1]) * 110540)
for (const s of specials) {
  if (gtfs.has(s.id)) fail(`${s.id}: la estación especial choca con una del GTFS`)
  if (!info[s.id]) fail(`${s.id}: sin entrada en public/stations/info.json`)
  if (!['A', 'B', 'A B', '+'].includes(s.zone)) fail(`${s.id}: zona tarifaria desconocida`)
  if (!gtfs.has(s.service.branchFrom)) fail(`${s.id}: el ramal sale de una estación que no existe`)
  if (s.service.schedule !== null) fail(`${s.id}: horario especial sin revisar en la validación`)
  if (!s.evidence.length || s.evidence.some((e) => !e.publisher || !e.title))
    fail(`${s.id}: fuentes incompletas`)
  const track = s.track.coordinates
  if (track.length < 2 || !s.track.osmWays.length) fail(`${s.id}: sin vía del ramal`)
  else if (metres(track.at(-1)!, s.position) > 30) fail(`${s.id}: el ramal no acaba en la parada`)
  if (photos.filter((p) => p.station === s.id).length !== 1) fail(`${s.id}: foto sin registrar`)
}

for (const p of photos) {
  if (p.status !== 'ok') {
    if (p.status !== 'pending' || typeof p.note !== 'string') fail(`${p.station}: foto sin estado`)
    continue
  }
  for (const key of ['file', 'author', 'source', 'license', 'attribution', 'retrievedAt'])
    if (typeof p[key] !== 'string' || !(p[key] as string).trim()) fail(`${p.station}: falta ${key}`)
  if (!LICENCES.test(String(p.license))) fail(`${p.station}: licencia no admitida ${p.license}`)
  if (!String(p.source).startsWith('https://commons.wikimedia.org/'))
    fail(`${p.station}: fuente fuera de Wikimedia Commons`)
  const alt = p.alt as Record<string, string> | undefined
  for (const l of LOCALES) if (!alt?.[l]) fail(`${p.station}: falta el texto alternativo ${l}`)
  for (const w of [400, 800])
    if (!existsSync(`public/stations/photos/${p.file}-${w}.webp`))
      fail(`${p.station}: falta public/stations/photos/${p.file}-${w}.webp`)
  if (!(info[p.station as string]?.photo as unknown)) fail(`${p.station}: foto no publicada`)
}

for (const [id, entry] of Object.entries(info)) {
  const address = entry.address as { source?: string; ref?: string } | null
  if (address && !(address.source && address.ref?.startsWith('https://')))
    fail(`${id}: dirección sin fuente`)
}

// Incidencias (data/manual/incidents.json): estaciones y líneas existentes, fechas con desfase,
// fuente oficial y fecha de comprobación. Ninguna se inventa: el registro puede estar vacío.
const incidents = read<{ incidents: Incident[] }>('data/manual/incidents.json').incidents
const lines = read<{ id: string }[]>(join('public/data', version, 'service/lines.json'))
const known = {
  stations: new Set([...stations.map((s) => s.id), ...specials.map((s) => s.id)]),
  lines: new Set(lines.map((l) => l.id)),
}
const ids = new Set<string>()
for (const incident of incidents) {
  if (ids.has(incident.id)) fail(`${incident.id}: incidencia repetida`)
  ids.add(incident.id)
  for (const problem of incidentProblems(incident, known)) fail(`${incident.id}: ${problem}`)
}

const count = (key: string) => Object.values(info).filter((e) => e[key]).length
console.log(
  `Fichas: ${stations.length} estaciones del GTFS + ${specials.length} con servicio especial · foto ${count('photo')} · municipio ${count('municipality')} · dirección ${count('address')} · zona ${stations.length + specials.length} · incidencias ${incidents.length}`,
)
if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}
