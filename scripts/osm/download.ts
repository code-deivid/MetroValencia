/**
 * Descarga (o registra) el extracto OSM de la Comunitat Valenciana de Geofabrik y deja constancia
 * de su procedencia en data/raw/osm/SOURCE.json.
 *
 * Uso:
 *   node scripts/osm/download.ts                 descarga el extracto más reciente y verifica su MD5
 *   node scripts/osm/download.ts --file <pbf>    registra un PBF ya descargado (no descarga nada)
 *
 * Datos © colaboradores de OpenStreetMap, ODbL 1.0. Geofabrik actualiza el extracto a diario.
 */
import { copyFileSync, statSync } from 'node:fs'
import { download, fetchText, hashFile, writeJson } from '../lib/provenance.ts'

const URL = 'https://download.geofabrik.de/europe/spain/valencia/valencia-latest.osm.pbf'
const TARGET = 'data/raw/osm/valencia-latest.osm.pbf'

const fileArg = process.argv.indexOf('--file')
const started = Date.now()
let lastModified: string | null = null
let source = URL

if (fileArg > -1) {
  const given = process.argv[fileArg + 1]
  if (!given) throw new Error('Falta la ruta tras --file')
  if (given !== TARGET) copyFileSync(given, TARGET)
  source = `archivo local: ${given}`
} else {
  console.log(`Descargando ${URL} …`)
  ;({ lastModified } = await download(URL, TARGET))
}

const md5 = await hashFile(TARGET, 'md5')
let md5Published: string | null = null
if (fileArg === -1) {
  md5Published = (await fetchText(`${URL}.md5`)).trim().split(/\s+/)[0] ?? null
  if (md5Published !== md5) throw new Error(`MD5 distinto del publicado (${md5} ≠ ${md5Published})`)
}

const record = {
  source,
  publisher: 'Geofabrik GmbH (extracto de OpenStreetMap)',
  license: 'ODbL 1.0 — © colaboradores de OpenStreetMap',
  file: TARGET,
  bytes: statSync(TARGET).size,
  md5,
  md5Verified: md5Published !== null,
  sha256: await hashFile(TARGET, 'sha256'),
  httpLastModified: lastModified,
  registeredAt: new Date().toISOString(),
  note: 'La fecha exacta de los datos (osmosis_replication_timestamp) la registra extract.py desde la cabecera del PBF.',
}
writeJson('data/raw/osm/SOURCE.json', record)
console.log(record, `${((Date.now() - started) / 1000).toFixed(1)} s`)
