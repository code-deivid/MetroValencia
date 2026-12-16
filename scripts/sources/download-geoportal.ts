/**
 * Descarga la capa «FGV Estacions» del Geoportal de València (Ajuntament de València, CC BY 4.0)
 * y registra su procedencia. Se usa solo para verificar coordenadas de estaciones, no como fuente
 * primaria. Uso: node scripts/sources/download-geoportal.ts
 */
import { download, hashFile, writeJson } from '../lib/provenance.ts'

const URL =
  'https://geoportal.valencia.es/server/rest/services/OPENDATA/Trafico/MapServer/221/query?where=1%3D1&outFields=*&outSR=4326&f=geojson'
const TARGET = 'data/raw/geoportal/fgv-estacions.geojson'

const { bytes } = await download(URL, TARGET)
writeJson('data/raw/geoportal/SOURCE.json', {
  source: URL,
  dataset: 'https://opendata.vlci.valencia.es/dataset/fgv-estacions-estaciones',
  publisher: 'Ajuntament de València — Geoportal',
  license: 'CC BY 4.0 — «Estaciones FGV: Ajuntament de València, CC BY 4.0»',
  bytes,
  sha256: await hashFile(TARGET, 'sha256'),
  downloadedAt: new Date().toISOString(),
})
console.log(`${TARGET}: ${bytes} bytes`)
