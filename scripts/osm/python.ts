/**
 * Envoltorio multiplataforma para el entorno Python del procesamiento de datos (.venv-data).
 * Solo interviene en la preparación de datos: la aplicación web no necesita Python ni Docker.
 *
 * Uso: node scripts/osm/python.ts setup              crea .venv-data e instala scripts/osm/requirements.txt
 *      node scripts/osm/python.ts extract [args…]    ejecuta scripts/osm/extract.py con ese entorno
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const VENV = '.venv-data'
const venvPython = join(VENV, process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')

function run(cmd: string, args: string[]): void {
  const r = spawnSync(cmd, args, { stdio: 'inherit' })
  if (r.error) throw r.error
  if (r.status !== 0) process.exit(r.status ?? 1)
}

const [command, ...rest] = process.argv.slice(2)
if (command === 'setup') {
  const system = process.platform === 'win32' ? 'python' : 'python3'
  if (!existsSync(venvPython)) run(system, ['-m', 'venv', VENV])
  run(venvPython, [
    '-m',
    'pip',
    'install',
    '--disable-pip-version-check',
    '-r',
    'scripts/osm/requirements.txt',
  ])
} else if (command === 'extract') {
  if (!existsSync(venvPython)) {
    console.error(
      `No existe ${VENV}. Ejecuta antes: npm run data:setup (requiere Python 3.10 o superior).`,
    )
    process.exit(1)
  }
  run(venvPython, ['-I', 'scripts/osm/extract.py', ...rest])
} else {
  console.error('Uso: node scripts/osm/python.ts setup | extract [entrada.pbf] [salida.json]')
  process.exit(1)
}
