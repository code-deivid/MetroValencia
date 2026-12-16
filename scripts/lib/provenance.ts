/** Utilidades de procedencia para el canal de datos: hash, descarga verificada y registro. */
import { createHash } from 'node:crypto'
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

/** Agente genérico: no identifica al usuario ni al proyecto ante servicios externos. */
export const USER_AGENT = 'transit-data-pipeline/1.0'

export async function hashFile(path: string, algorithm: 'sha256' | 'md5'): Promise<string> {
  const hash = createHash(algorithm)
  await pipeline(createReadStream(path), hash)
  return hash.digest('hex')
}

export function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T
}

export function writeJson(path: string, value: unknown, pretty = true): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(value, null, pretty ? 2 : undefined) + '\n')
}

/** Descarga a un archivo temporal y lo renombra solo si termina bien. */
export async function download(
  url: string,
  target: string,
): Promise<{ lastModified: string | null; bytes: number }> {
  const res = await fetch(url, { headers: { 'user-agent': USER_AGENT } })
  if (!res.ok || !res.body) throw new Error(`${url}: HTTP ${res.status}`)
  mkdirSync(dirname(target), { recursive: true })
  const tmp = `${target}.part`
  await pipeline(Readable.fromWeb(res.body as never), createWriteStream(tmp))
  renameSync(tmp, target)
  return { lastModified: res.headers.get('last-modified'), bytes: statSync(target).size }
}

export async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, { headers: { 'user-agent': USER_AGENT } })
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  return res.text()
}

export const exists = existsSync
