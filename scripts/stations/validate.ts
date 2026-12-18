/**
 * Validates the station card data before it is published: every station has an entry, every
 * approved photo has its WebP files, author, source, licence and alt text in the three languages,
 * the licence is one that allows reuse with credit, and every address names its source.
 *
 * Uso: node scripts/stations/validate.ts  (también dentro de npm run data:validate)
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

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

const count = (key: string) => Object.values(info).filter((e) => e[key]).length
console.log(
  `Fichas: ${stations.length} estaciones · foto ${count('photo')} · municipio ${count('municipality')} · dirección ${count('address')} · zona ${stations.length}`,
)
if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}
