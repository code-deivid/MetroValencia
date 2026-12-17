/**
 * Fase 2.2 — publica la versión validada de la red en `public/data/<versión>/`, que Vite copia al
 * despliegue tal cual. Copia todos los archivos del manifiesto (también los `geometry/*` que el mapa
 * no usa), porque la ODbL exige dar acceso a la base de datos derivada completa (§4.6).
 *
 * Uso: node scripts/network/publish.ts
 * Requisitos: `npm run data:build` y `npm run data:validate` sin errores.
 */
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { readJson, writeJson } from '../lib/provenance.ts'
import { checkOutput, latestOutputDir, loadOutput } from './checks.ts'

const SOURCE_ROOT = 'data/build/web'
const TARGET_ROOT = 'public/data'

const dir = latestOutputDir()
if (!dir) throw new Error('No hay ninguna versión construida: ejecuta `npm run data:build`.')
const { version } = readJson<{ version: string }>(join(SOURCE_ROOT, 'latest.json'))
const result = checkOutput(loadOutput(dir))
if (result.errors.length)
  throw new Error(
    `La versión ${version} no supera la validación (${result.errors.length} errores).`,
  )

const manifest = readJson<{ files: Record<string, { sha256: string }> }>(join(dir, 'manifest.json'))
const target = join(TARGET_ROOT, version)
rmSync(target, { recursive: true, force: true })
const timetables = readJson<{ files: Record<string, { sha256: string }> }>(
  join(dir, 'timetable/index.json'),
)
const files: Record<string, { sha256: string } | null> = {
  ...manifest.files,
  ...timetables.files,
  'manifest.json': null,
}
for (const [name, info] of Object.entries(files)) {
  const from = join(dir, name)
  const to = join(target, name)
  mkdirSync(dirname(to), { recursive: true })
  copyFileSync(from, to)
  if (info && createHash('sha256').update(readFileSync(to)).digest('hex') !== info.sha256)
    throw new Error(`Hash distinto al del manifiesto: ${name}`)
}
// Solo se despliega una versión: las anteriores siguen en data/build y en el historial de Git.
for (const entry of existsSync(TARGET_ROOT) ? readdirSync(TARGET_ROOT) : [])
  if (entry !== version && entry !== 'latest.json')
    rmSync(join(TARGET_ROOT, entry), { recursive: true, force: true })
writeJson(join(TARGET_ROOT, 'latest.json'), { version })
console.log(`Publicada ${version} en ${target} (${Object.keys(files).length} archivos)`)
