/**
 * Información de las fichas de estación: municipio, barrio y distrito, dirección, si los andenes
 * son subterráneos o en superficie, y la fotografía con su autoría y licencia.
 *
 * Uso: node scripts/stations/build-info.ts
 *
 * Entradas (todas con fuente):
 *   data/interim/station-admin.json     municipio/distrito/barrio por punto en polígono (OSM, ODbL)
 *                                       → scripts/stations/admin.py
 *   data/manual/station-wikidata.json   municipio según Wikidata (CC0), solo para contrastar
 *   data/manual/station-addresses.json  direcciones publicadas para el objeto de la estación
 *   data/manual/station-photos.json     fotografías de Wikimedia Commons con autoría y licencia
 *   public/data/<versión>/geometry      túneles de cada vía (OSM) y posición de cada andén
 *
 * Salida: public/stations/info.json. La aplicación solo la descarga al abrir la primera ficha.
 * Un municipio solo se publica si OSM y Wikidata coinciden o si Wikidata no dice nada; si
 * discrepan, queda pendiente. Nada se deduce ni se completa a mano.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const read = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T

interface Area {
  name: string
  name_ca: string | null
  name_es: string | null
  wikidata: string | null
  osm: string
}
type Admin = Record<
  string,
  { municipality: Area | null; district: Area | null; neighbourhood: Area | null }
>
interface Photo {
  station: string
  status: 'ok' | 'pending'
  file?: string
  width?: number
  height?: number
  author?: string
  source?: string
  license?: string
  licenseUrl?: string
  attribution?: string
  alt?: Record<string, string>
  retrievedAt?: string
  note?: string
}

const { version } = read<{ version: string }>('public/data/latest.json')
const base = join('public/data', version)
const stations = read<{ id: string; name: string }[]>(join(base, 'service/stations.json'))
const lanes = read<{
  features: { properties: { id: string; tunnels?: [number, number][] } }[]
}>(join(base, 'geometry/render-lanes.geojson'))
const marks = read<{
  features: { properties: { station: string; groups: { path: string; at: number }[][] } }[]
}>(join(base, 'geometry/render-stations.geojson'))

const admin = read<Admin>('data/interim/station-admin.json')
const wikidata = read<{ stations: Record<string, { wikidata: string; municipalities: string[] }> }>(
  'data/manual/station-wikidata.json',
).stations
const addresses = read<{
  addresses: { station: string; text: string; source: string; ref: string; retrievedAt: string }[]
}>('data/manual/station-addresses.json').addresses
const photos = existsSync('data/manual/station-photos.json')
  ? read<{ photos: Photo[] }>('data/manual/station-photos.json').photos
  : []

// Underground or on the surface: each platform's position along its track, inside a tunnel or not.
const tunnels = new Map(lanes.features.map((f) => [f.properties.id, f.properties.tunnels ?? []]))
function setting(station: string): 'underground' | 'surface' | 'mixed' | null {
  const feature = marks.features.find((f) => f.properties.station === station)
  if (!feature) return null
  const flags = feature.properties.groups
    .flat()
    .map(({ path, at }) => (tunnels.get(path) ?? []).some(([a, b]) => at >= a && at <= b))
  if (!flags.length) return null
  if (flags.every(Boolean)) return 'underground'
  if (!flags.some(Boolean)) return 'surface'
  return 'mixed'
}

const same = (a: string, b: string) =>
  a.localeCompare(b, 'ca', { sensitivity: 'base' }) === 0 ||
  a.split(' / ').some((part) => part.localeCompare(b, 'ca', { sensitivity: 'base' }) === 0)

const out: Record<string, unknown> = {}
const pending: Record<string, string[]> = { municipality: [], address: [], photo: [] }
for (const { id } of stations) {
  const a = admin[id]
  const wd = wikidata[id]?.municipalities ?? []
  const town = a?.municipality
  const agrees =
    !!town && (!wd.length || wd.some((w) => same(w, town.name) || same(w, town.name_ca ?? '')))
  if (!agrees) pending.municipality!.push(id)
  const address = addresses.find((x) => x.station === id) ?? null
  if (!address) pending.address!.push(id)
  const photo = photos.find((p) => p.station === id && p.status === 'ok') ?? null
  if (!photo) pending.photo!.push(id)
  out[id] = {
    municipality:
      agrees && town
        ? { name: town.name, ca: town.name_ca, es: town.name_es, osm: town.osm }
        : null,
    district:
      agrees && a?.district
        ? {
            name: a.district.name,
            ca: a.district.name_ca,
            es: a.district.name_es,
            osm: a.district.osm,
          }
        : null,
    neighbourhood:
      agrees && a?.neighbourhood
        ? {
            name: a.neighbourhood.name,
            ca: a.neighbourhood.name_ca,
            es: a.neighbourhood.name_es,
            osm: a.neighbourhood.osm,
          }
        : null,
    address: address && { text: address.text, source: address.source, ref: address.ref },
    setting: setting(id),
    wikidata: wikidata[id]?.wikidata ?? null,
    // Tracks and platforms: only when a source documents them (none published yet).
    platforms: null,
    photo: photo && {
      src: `stations/photos/${photo.file}-800.webp`,
      srcSmall: `stations/photos/${photo.file}-400.webp`,
      width: photo.width,
      height: photo.height,
      author: photo.author,
      source: photo.source,
      license: photo.license,
      licenseUrl: photo.licenseUrl,
      attribution: photo.attribution,
      alt: photo.alt,
      retrievedAt: photo.retrievedAt,
    },
  }
}

mkdirSync('public/stations', { recursive: true })
writeFileSync(
  'public/stations/info.json',
  JSON.stringify({
    generatedAt: new Date().toISOString().slice(0, 10),
    network: version,
    sources: {
      admin: 'OpenStreetMap, límites administrativos (ODbL 1.0)',
      addresses: 'OpenStreetMap (ODbL 1.0) y Wikidata (CC0)',
      setting: 'OpenStreetMap, tunnel=yes en las vías (ODbL 1.0)',
      photos: 'Wikimedia Commons; autoría y licencia en cada foto',
    },
    stations: out,
  }) + '\n',
)
const n = stations.length
const count = (key: string) => n - pending[key]!.length
console.log(
  `${n} estaciones · municipio ${count('municipality')} · dirección ${count('address')} · foto ${count('photo')}`,
)
console.log(`municipio pendiente: ${pending.municipality!.join(', ') || '—'}`)
writeFileSync('data/interim/station-info-report.json', JSON.stringify(pending, null, 1))
