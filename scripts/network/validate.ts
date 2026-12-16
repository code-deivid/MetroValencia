/**
 * Valida la última construcción de la red y la compara con la línea base versionada.
 *
 * Uso: node scripts/network/validate.ts                  valida; sale con código 1 si hay errores
 *      node scripts/network/validate.ts --update-baseline  tras revisar los cambios, fija la nueva base
 *
 * La línea base (data/baseline/network.json) solo contiene identificadores, recuentos y longitudes.
 */
import { existsSync } from 'node:fs'
import { readJson, writeJson } from '../lib/provenance.ts'
import {
  checkOutput,
  compareBaseline,
  latestOutputDir,
  loadOutput,
  makeBaseline,
  type Baseline,
} from './checks.ts'

const BASELINE = 'data/baseline/network.json'
const dir = latestOutputDir()
if (!dir) {
  console.error('No hay ninguna construcción: ejecuta antes npm run data:build')
  process.exit(1)
}
const out = loadOutput(dir)
const result = checkOutput(out)
const current = makeBaseline(out)

if (process.argv.includes('--update-baseline')) {
  if (result.errors.length) {
    console.error(`No se actualiza la línea base: ${result.errors.length} errores de validación`)
    for (const e of result.errors) console.error(`  ✗ ${e}`)
    process.exit(1)
  }
  writeJson(BASELINE, current)
  console.log(`Línea base actualizada: ${BASELINE} (${current.version})`)
  process.exit(0)
}

if (existsSync(BASELINE)) {
  const cmp = compareBaseline(current, readJson<Baseline>(BASELINE))
  result.errors.push(...cmp.errors.map((e) => `[línea base] ${e}`))
  result.warnings.push(...cmp.warnings.map((w) => `[línea base] ${w}`))
} else result.warnings.push(`No existe ${BASELINE}; créala con --update-baseline`)

for (const w of result.warnings) console.log(`  ! ${w}`)
for (const e of result.errors) console.log(`  ✗ ${e}`)
console.log(
  `${out.manifest.version}: ${out.stations.length} estaciones, ${out.variants.length} variantes, ` +
    `${out.segments.features.length} tramos — ${result.errors.length} errores, ${result.warnings.length} avisos`,
)
process.exit(result.errors.length ? 1 : 0)
