/** Geometría plana local y geodésica sencilla para el canal de datos (sin dependencias). */

export type LonLat = [lon: number, lat: number]

const R = 6371008.8
const RAD = Math.PI / 180

/** Distancia en metros (equirectangular; error < 0,1 % a la escala de la red). */
export function meters(a: LonLat, b: LonLat): number {
  const x = (b[0] - a[0]) * RAD * Math.cos(((a[1] + b[1]) / 2) * RAD)
  const y = (b[1] - a[1]) * RAD
  return Math.hypot(x, y) * R
}

export function lineLength(coords: LonLat[]): number {
  let total = 0
  for (let i = 1; i < coords.length; i++) total += meters(coords[i - 1]!, coords[i]!)
  return total
}

/** Rumbo inicial en grados [0, 360) de a hacia b. */
export function bearing(a: LonLat, b: LonLat): number {
  const x = (b[0] - a[0]) * Math.cos(((a[1] + b[1]) / 2) * RAD)
  const y = b[1] - a[1]
  return (((Math.atan2(x, y) / RAD) % 360) + 360) % 360
}

/** Diferencia absoluta entre dos rumbos, en [0, 180]. */
export function angleBetween(a: number, b: number): number {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

export interface Projection {
  /** Distancia del punto a la polilínea (m). */
  distance: number
  /** Índice del segmento y fracción dentro de él. */
  index: number
  t: number
  /** Distancia a lo largo de la polilínea hasta la proyección (m). */
  along: number
  point: LonLat
}

/** Proyección de un punto sobre una polilínea (en un plano local alrededor del punto). */
export function project(p: LonLat, line: LonLat[]): Projection {
  const k = Math.cos(p[1] * RAD)
  let best: Projection = { distance: Infinity, index: 0, t: 0, along: 0, point: line[0] ?? p }
  let walked = 0
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]!
    const b = line[i + 1]!
    const ax = a[0] * k
    const bx = b[0] * k
    const px = p[0] * k
    const dx = bx - ax
    const dy = b[1] - a[1]
    const len2 = dx * dx + dy * dy
    const t =
      len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (p[1] - a[1]) * dy) / len2))
    const q: LonLat = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]
    const d = meters(p, q)
    const seg = meters(a, b)
    if (d < best.distance) best = { distance: d, index: i, t, along: walked + t * seg, point: q }
    walked += seg
  }
  return best
}

/** Douglas-Peucker con tolerancia en metros; conserva siempre los extremos. */
export function simplify(coords: LonLat[], tolerance: number): LonLat[] {
  if (coords.length < 3) return coords.slice()
  const keep = new Uint8Array(coords.length)
  keep[0] = 1
  keep[coords.length - 1] = 1
  const stack: [number, number][] = [[0, coords.length - 1]]
  while (stack.length) {
    const [s, e] = stack.pop()!
    let maxD = -1
    let idx = -1
    for (let i = s + 1; i < e; i++) {
      const d = project(coords[i]!, [coords[s]!, coords[e]!]).distance
      if (d > maxD) {
        maxD = d
        idx = i
      }
    }
    if (maxD > tolerance && idx > 0) {
      keep[idx] = 1
      stack.push([s, idx], [idx, e])
    }
  }
  return coords.filter((_, i) => keep[i] === 1)
}

/** Redondea coordenadas (7 decimales ≈ 1 cm; 6 ≈ 10 cm) para reducir tamaño. */
export function round(coords: LonLat[], decimals = 6): LonLat[] {
  const f = 10 ** decimals
  return coords.map(([x, y]) => [Math.round(x * f) / f, Math.round(y * f) / f])
}

/** Normaliza un nombre para compararlo: sin tildes, minúsculas, signos como espacios. */
export function normalizeName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/·/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Identificador legible y estable a partir de un nombre («Col·legi El Vedat» → «collegi-el-vedat»). */
export function slug(s: string): string {
  return normalizeName(s).replace(/ /g, '-')
}
