/**
 * Geometría de representación de la vista general (Fase 2.2).
 *
 * Parte de los tramos OSM y de los recorridos de las variantes completas y produce lo que el mapa
 * dibuja, sin cálculo pesado en el navegador:
 *
 * 1. **Una vía por línea.** La doble vía tiene una vía por sentido; dibujar las dos duplicaría
 *    cada línea. Para cada par de estaciones consecutivas se elige el recorrido de uno de los
 *    sentidos, preferentemente el que ya usan líneas anteriores, de modo que las líneas que
 *    comparten infraestructura queden sobre la misma vía.
 * 2. **Cadenas.** Tramos consecutivos con el mismo conjunto de líneas se unen en cadenas.
 * 3. **Carriles.** En cada cadena compartida las líneas se ordenan de izquierda a derecha para
 *    minimizar cruces: se recorre la red hasta donde dos líneas se separan y se mira hacia qué
 *    lado gira cada una. El desplazamiento se expresa en carriles (el mapa lo multiplica por la
 *    separación en píxeles de cada zoom).
 * 4. **Transiciones.** Donde una línea cambia de carril entre cadenas, el cambio se reparte en
 *    escalones a ambos lados del nudo, como las ramas de un grafo de Git.
 * 5. **Estaciones.** Cada estación se coloca en el nudo de su vía dibujada; las líneas que paran
 *    en el mismo punto forman una cápsula que abarca sus carriles. Si las líneas paran en vías
 *    distintas, se dibuja un nodo por punto y un conector entre ellos.
 *
 * Todo es determinista: mismas entradas, misma salida.
 */
import { bearing, lineLength, meters, project, type LonLat } from '../lib/geo.ts'

export interface RenderSegment {
  coords: LonLat[]
  tunnel: boolean
  mode: string
}

export interface RenderVariant {
  id: string
  line: string
  stops: string[]
  role: string
  direction: number
}

export interface RenderInput {
  segments: Map<string, RenderSegment>
  /** Referencias de cada variante: `T…` en sentido del tramo, `-T…` en sentido inverso. */
  paths: Map<string, string[]>
  variants: RenderVariant[]
  /** Posición de referencia de una estación para una línea (centro de sus paradas OSM). */
  stationPoint: (station: string, line: string) => LonLat
  /** Orden de las líneas (L1, L2…): decide quién elige vía primero y desempata carriles. */
  lineOrder: string[]
}

export interface LanePiece {
  line: string
  /** Desplazamiento en carriles respecto al eje, positivo a la derecha del sentido de la geometría. */
  offset: number
  tunnel: boolean
  chain: string
  coords: LonLat[]
}

export interface StationNode {
  station: string
  coords: LonLat
  /** Rumbo de la vía en el nodo (grados desde el norte), para orientar la cápsula. */
  bearing: number
  /** Carril central de la cápsula y número de carriles que abarca (0 = círculo). */
  center: number
  span: number
  lines: string[]
  /** Carriles que atraviesan la cápsula sin parar en la estación. */
  passing: string[]
  primary: boolean
  /**
   * Andenes casi contiguos: `overview` es la cápsula única de la vista general; `detail`, cada
   * andén por separado, que se dibuja a partir de DETAIL_ZOOM (cliente). Sin valor: siempre.
   */
  scale?: 'overview' | 'detail'
}

export interface StationLink {
  station: string
  coords: LonLat[]
}

export interface RenderOutput {
  pieces: LanePiece[]
  nodes: StationNode[]
  links: StationLink[]
  stats: {
    chains: number
    sharedChains: number
    legs: number
    legsOnSharedTrack: number
    transitions: number
    laneConflicts: number
    parallelChains: number
    stationsSplit: number
    passingLanes: number
  }
}

/** Longitud máxima de una transición de carril a cada lado del nudo (m). */
export const TRANSITION_METERS = 140
/** Escalones de una transición completa. */
export const TRANSITION_STEPS = 8
/** Vías de líneas distintas a menos de esta distancia y paralelas se dibujan como un solo haz (m). */
export const PARALLEL_METERS = 22
/** Longitud mínima de un paralelismo para separar los haces (m). */
export const PARALLEL_MIN_RUN = 150
/** Distancia máxima para unir el final de un tramo y el comienzo del siguiente de una línea (m). */
export const GAP_METERS = 40
/** Andenes de una estación a menos de esta distancia, sobre vías paralelas, comparten cápsula. */
export const MERGE_METERS = 25
export const MERGE_BEARING = 25

const keyOf = (c: LonLat) => `${c[0]},${c[1]}`
const byOrder = (order: string[]) => (a: string, b: string) => order.indexOf(a) - order.indexOf(b)

interface Ref {
  segment: string
  dir: 1 | -1
}

const parseRef = (r: string): Ref =>
  r.startsWith('-') ? { segment: r.slice(1), dir: -1 } : { segment: r, dir: 1 }
const flip = (r: Ref): Ref => ({ segment: r.segment, dir: r.dir === 1 ? -1 : 1 })

export function orientedCoords(seg: RenderSegment, dir: 1 | -1): LonLat[] {
  return dir === 1 ? seg.coords : [...seg.coords].reverse()
}

/** Punto a una distancia dada a lo largo de una polilínea. */
export function pointAt(coords: LonLat[], distance: number): LonLat {
  let walked = 0
  for (let i = 0; i + 1 < coords.length; i++) {
    const d = meters(coords[i]!, coords[i + 1]!)
    if (walked + d >= distance && d > 0) {
      const t = (distance - walked) / d
      const a = coords[i]!
      const b = coords[i + 1]!
      return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]
    }
    walked += d
  }
  return coords[coords.length - 1]!
}

/** Subpolilínea entre dos distancias. */
export function substring(coords: LonLat[], from: number, to: number): LonLat[] {
  const out: LonLat[] = [pointAt(coords, from)]
  let walked = 0
  for (let i = 0; i + 1 < coords.length; i++) {
    walked += meters(coords[i]!, coords[i + 1]!)
    if (walked > from && walked < to) out.push(coords[i + 1]!)
  }
  out.push(pointAt(coords, to))
  return out
}

/** Rumbo de salida desde el comienzo de una polilínea, medido sobre sus primeros metros. */
function headingFrom(coords: LonLat[], within = 60): number {
  return bearing(coords[0]!, pointAt(coords, Math.min(within, lineLength(coords))))
}

/** Giro con signo de `h1` a `h2` en grados, en (-180, 180]; negativo = a la izquierda. */
function turn(h1: number, h2: number): number {
  let d = (h2 - h1) % 360
  if (d > 180) d -= 360
  if (d <= -180) d += 360
  return d
}

// ── 1. Una vía por línea ──────────────────────────────────────────────────────────────────────

interface Leg {
  line: string
  from: string
  to: string
  refs: Ref[]
}

/** Corta un recorrido en tramos entre paradas consecutivas por el límite de tramo más cercano. */
export function cutLegs(
  refs: Ref[],
  segments: Map<string, RenderSegment>,
  stops: string[],
  pointOf: (stop: string) => LonLat,
): Ref[][] {
  const bounds: LonLat[] = refs.map((r) => orientedCoords(segments.get(r.segment)!, r.dir)[0]!)
  const last = refs[refs.length - 1]!
  bounds.push(orientedCoords(segments.get(last.segment)!, last.dir).at(-1)!)
  const cuts = [0]
  for (let i = 1; i + 1 < stops.length; i++) {
    const p = pointOf(stops[i]!)
    const from = cuts[cuts.length - 1]!
    // Primer mínimo local cercano, para no saltar a un paso posterior por el mismo lugar (bucles).
    let best = from
    let bestD = Infinity
    for (let k = from; k < bounds.length - (stops.length - 1 - i); k++) {
      const d = meters(bounds[k]!, p)
      if (d < bestD) {
        best = k
        bestD = d
      } else if (bestD < 120 && d > bestD + 200) break
    }
    cuts.push(best)
  }
  cuts.push(refs.length)
  return cuts.slice(1).map((c, i) => refs.slice(cuts[i]!, c))
}

/**
 * Para cada línea y par de estaciones consecutivas elige un único recorrido entre los de sus
 * variantes completas: el que más vía comparte con las líneas ya elegidas; a igualdad, el del
 * sentido 0 (continuidad con el resto de la línea).
 */
export function chooseLegs(input: RenderInput): Leg[] {
  const { segments, paths, variants, lineOrder } = input
  const chosen: Leg[] = []
  const used = new Set<string>()
  for (const line of lineOrder) {
    const full = variants
      .filter((v) => v.line === line && v.role === 'full')
      .sort((a, b) => a.direction - b.direction || a.id.localeCompare(b.id))
    const candidates = new Map<string, Ref[][]>()
    const order: string[] = []
    for (const v of full) {
      const refs = paths.get(v.id)!.map(parseRef)
      const legs = cutLegs(refs, segments, v.stops, (s) => input.stationPoint(s, line))
      legs.forEach((leg, i) => {
        const a = v.stops[i]!
        const b = v.stops[i + 1]!
        // Clave sin sentido; el recorrido se guarda orientado de la primera a la segunda estación.
        const forward = a < b
        const key = forward ? `${a}|${b}` : `${b}|${a}`
        const oriented = forward ? leg : [...leg].reverse().map(flip)
        if (!candidates.has(key)) {
          candidates.set(key, [])
          order.push(key)
        }
        const list = candidates.get(key)!
        const sig = oriented.map((r) => r.segment).join()
        if (!list.some((c) => c.map((r) => r.segment).join() === sig)) list.push(oriented)
      })
    }
    const mine: string[] = []
    for (const key of order) {
      const list = candidates.get(key)!
      let best = list[0]!
      let bestShared = -1
      for (const c of list) {
        const shared = c
          .filter((r) => used.has(r.segment))
          .reduce((s, r) => s + lineLength(segments.get(r.segment)!.coords), 0)
        if (shared > bestShared + 1) {
          best = c
          bestShared = shared
        }
      }
      const [from, to] = key.split('|') as [string, string]
      chosen.push({ line, from, to, refs: best })
      mine.push(...best.map((r) => r.segment))
    }
    for (const s of mine) used.add(s)
  }
  return chosen
}

// ── 2. Cadenas ────────────────────────────────────────────────────────────────────────────────

interface Chain {
  id: string
  refs: Ref[]
  coords: LonLat[]
  lines: string[]
  /** Sentido de marcha de cada línea respecto a la geometría de la cadena. */
  travel: Map<string, 1 | -1>
  start: string
  end: string
  length: number
}

function buildChains(legs: Leg[], segments: Map<string, RenderSegment>, order: string[]) {
  const usage = new Map<string, Map<string, 1 | -1>>()
  for (const leg of legs)
    for (const r of leg.refs) {
      if (!usage.has(r.segment)) usage.set(r.segment, new Map())
      const m = usage.get(r.segment)!
      if (!m.has(leg.line)) m.set(leg.line, r.dir)
    }
  const ends = (id: string) => {
    const c = segments.get(id)!.coords
    return [keyOf(c[0]!), keyOf(c[c.length - 1]!)] as const
  }
  const incident = new Map<string, string[]>()
  for (const id of [...usage.keys()].sort())
    for (const k of ends(id)) {
      if (!incident.has(k)) incident.set(k, [])
      incident.get(k)!.push(id)
    }
  const signature = (id: string) => [...usage.get(id)!.keys()].sort(byOrder(order)).join()
  // Un nudo de paso (dos tramos, mismas líneas, sentido coherente) no corta la cadena.
  const passThrough = (node: string, a: string, b: string) => {
    if (incident.get(node)!.length !== 2 || signature(a) !== signature(b)) return false
    const ua = usage.get(a)!
    const ub = usage.get(b)!
    const [a0] = ends(a)
    const [b0] = ends(b)
    for (const [line, da] of ua) {
      const db = ub.get(line)!
      // Sale de a por `node` si (da=1 y node=fin de a) o (da=-1 y node=inicio de a).
      const leavesA = (da === 1) === (node !== a0)
      const entersB = (db === 1) === (node === b0)
      if (leavesA !== entersB) return false
    }
    return true
  }
  const seen = new Set<string>()
  const chains: Chain[] = []
  for (const seed of [...usage.keys()].sort()) {
    if (seen.has(seed)) continue
    seen.add(seed)
    const refs: Ref[] = [{ segment: seed, dir: 1 }]
    // Extiende hacia delante y hacia atrás mientras los nudos sean de paso.
    for (const forward of [true, false]) {
      for (;;) {
        const edge = forward ? refs[refs.length - 1]! : refs[0]!
        const [s0, s1] = ends(edge.segment)
        const node = forward ? (edge.dir === 1 ? s1 : s0) : edge.dir === 1 ? s0 : s1
        const next = incident.get(node)!.find((id) => id !== edge.segment)
        if (!next || seen.has(next) || !passThrough(node, edge.segment, next)) break
        seen.add(next)
        const [n0] = ends(next)
        const dir: 1 | -1 = forward ? (n0 === node ? 1 : -1) : n0 === node ? -1 : 1
        if (forward) refs.push({ segment: next, dir })
        else refs.unshift({ segment: next, dir })
      }
    }
    const coords: LonLat[] = []
    for (const r of refs) {
      const c = orientedCoords(segments.get(r.segment)!, r.dir)
      coords.push(...(coords.length ? c.slice(1) : c))
    }
    const first = usage.get(refs[0]!.segment)!
    const travel = new Map<string, 1 | -1>()
    for (const [line, d] of first) travel.set(line, (d * refs[0]!.dir) as 1 | -1)
    chains.push({
      id: '',
      refs,
      coords,
      lines: [...first.keys()].sort(byOrder(order)),
      travel,
      start: keyOf(coords[0]!),
      end: keyOf(coords[coords.length - 1]!),
      length: lineLength(coords),
    })
  }
  chains.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end))
  chains.forEach((c, i) => (c.id = `K${i}`))
  return chains
}

// ── 3. Carriles ───────────────────────────────────────────────────────────────────────────────

interface Topology {
  chains: Chain[]
  atNode: Map<string, Chain[]>
  /** Saltos entre el final de un tramo de una línea y el comienzo del siguiente (cambio de vía). */
  gaps: Map<string, Map<string, string>>
  coordOf: Map<string, LonLat>
}

function buildTopology(chains: Chain[], order: string[]): Topology {
  const atNode = new Map<string, Chain[]>()
  const coordOf = new Map<string, LonLat>()
  for (const c of chains)
    for (const [k, p] of [
      [c.start, c.coords[0]!],
      [c.end, c.coords[c.coords.length - 1]!],
    ] as const) {
      if (!atNode.has(k)) atNode.set(k, [])
      atNode.get(k)!.push(c)
      coordOf.set(k, p)
    }
  // Extremos sueltos de cada línea: se unen por pares cercanos (cambio de vía en una estación).
  const gaps = new Map<string, Map<string, string>>()
  for (const line of order) {
    const loose = [...atNode.entries()]
      .filter(([, cs]) => cs.filter((c) => c.lines.includes(line)).length === 1)
      .map(([k]) => k)
      .sort()
    const pairs: [number, string, string][] = []
    for (let i = 0; i < loose.length; i++)
      for (let j = i + 1; j < loose.length; j++) {
        const d = meters(coordOf.get(loose[i]!)!, coordOf.get(loose[j]!)!)
        if (d <= GAP_METERS) pairs.push([d, loose[i]!, loose[j]!])
      }
    pairs.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]))
    const m = new Map<string, string>()
    for (const [, a, b] of pairs) {
      if (m.has(a) || m.has(b)) continue
      m.set(a, b)
      m.set(b, a)
    }
    gaps.set(line, m)
  }
  return { chains, atNode, gaps, coordOf }
}

/** Cadenas por las que continúa `line` al salir de `chain` por el nudo `node`. */
function continuations(topo: Topology, chain: Chain, node: string, line: string) {
  const here = (topo.atNode.get(node) ?? []).filter((c) => c !== chain && c.lines.includes(line))
  if (here.length) return here.map((c) => ({ chain: c, node }))
  const jump = topo.gaps.get(line)?.get(node)
  if (!jump) return []
  return (topo.atNode.get(jump) ?? [])
    .filter((c) => c !== chain && c.lines.includes(line))
    .map((c) => ({ chain: c, node: jump }))
}

/** Geometría de una cadena orientada para salir del nudo `node`. */
function leaving(chain: Chain, node: string): LonLat[] {
  return chain.start === node ? chain.coords : [...chain.coords].reverse()
}

/**
 * +1 si, avanzando desde `chain` por `node`, la línea `a` se separa de `b` hacia la izquierda;
 * -1 si hacia la derecha; 0 si no se separan (terminan juntas o la red no lo decide).
 */
function sideAtDivergence(topo: Topology, chain: Chain, node: string, a: string, b: string) {
  let cur = chain
  let exit = node
  for (let step = 0; step < 60; step++) {
    const ca = continuations(topo, cur, exit, a)
    const cb = continuations(topo, cur, exit, b)
    if (!ca.length || !cb.length) return 0
    const same = ca.length === 1 && cb.length === 1 && ca[0]!.chain === cb[0]!.chain
    if (same) {
      const next = ca[0]!
      cur = next.chain
      exit = cur.start === next.node ? cur.end : cur.start
      if (exit === next.node) return 0
      continue
    }
    const incoming = bearing(
      pointAt(leaving(cur, exit), Math.min(60, cur.length)),
      topo.coordOf.get(exit)!,
    )
    const ta = turn(incoming, headingFrom(leaving(ca[0]!.chain, ca[0]!.node)))
    const tb = turn(incoming, headingFrom(leaving(cb[0]!.chain, cb[0]!.node)))
    if (Math.abs(ta - tb) < 1) return 0
    return ta < tb ? 1 : -1
  }
  return 0
}

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items]
  return items.flatMap((x, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((p) => [x, ...p]),
  )
}

/** Orden de izquierda a derecha (en el sentido de la geometría) de las líneas de cada cadena. */
function assignLanes(topo: Topology) {
  const offsets = new Map<string, Map<string, number>>()
  let conflicts = 0
  for (const c of topo.chains) {
    const n = c.lines.length
    const pref = new Map<string, number>()
    for (const a of c.lines)
      for (const b of c.lines) {
        if (a >= b) continue
        // Hacia delante, la izquierda de la marcha es la izquierda de la geometría; hacia atrás, la derecha.
        const v = sideAtDivergence(topo, c, c.end, a, b) - sideAtDivergence(topo, c, c.start, a, b)
        pref.set(`${a}|${b}`, v)
      }
    // Orden por defecto: por número de línea, de izquierda a derecha según la marcha de la primera.
    const ref = c.lines[0]!
    const base = c.travel.get(ref) === 1 ? c.lines : [...c.lines].reverse()
    let best = base
    let bestCost = Infinity
    for (const p of permutations(base)) {
      let cost = 0
      for (let i = 0; i < p.length; i++)
        for (let j = i + 1; j < p.length; j++) {
          const [x, y] = [p[i]!, p[j]!]
          const v = x < y ? pref.get(`${x}|${y}`)! : -pref.get(`${y}|${x}`)!
          if (v < 0) cost += -v
        }
      // Desempate estable: el orden por defecto gana a igualdad de coste.
      if (cost < bestCost) {
        best = p
        bestCost = cost
      }
    }
    if (bestCost > 0) conflicts++
    offsets.set(c.id, new Map(best.map((l, i) => [l, i - (n - 1) / 2])))
  }
  return { offsets, conflicts }
}

// ── 4. Transiciones y piezas ──────────────────────────────────────────────────────────────────

/** Valor objetivo del carril de `line` en el extremo `node` de `c` (en el marco de `c`). */
function junctionOffset(
  topo: Topology,
  offsets: Map<string, Map<string, number>>,
  c: Chain,
  node: string,
  line: string,
): number {
  const own = offsets.get(c.id)!.get(line)!
  const next = continuations(topo, c, node, line)
  if (!next.length) return own
  // Marco de marcha al cruzar el nudo: saliendo de c por node.
  const outOfC = (c.end === node ? 1 : -1) as 1 | -1
  const here = own * outOfC
  const there =
    next.reduce((s, n) => {
      const intoN = (n.chain.start === n.node ? 1 : -1) as 1 | -1
      return s + offsets.get(n.chain.id)!.get(line)! * intoN
    }, 0) / next.length
  return ((here + there) / 2) * outOfC
}

/**
 * Desplazamiento de un carril a lo largo de su cadena como función continua, lineal a trozos:
 * nudos `[distancia, valor]`, constante fuera de ellos. Las contribuciones (transición en los nudos,
 * vías paralelas) se suman como funciones continuas y solo después se escalonan; sumar dos
 * escalonados con cortes distintos producía dientes de sierra (L5/L7 junto a Alameda).
 */
type Knot = [number, number]

/** Transición en los dos extremos: del valor del nudo al propio en TRANSITION_METERS. */
function junctionKnots(length: number, startValue: number, own: number, endValue: number): Knot[] {
  const t = Math.min(TRANSITION_METERS, length / 2)
  return [
    [0, startValue],
    [t, own],
    [length - t, own],
    [length, endValue],
  ]
}

function evalKnots(knots: Knot[], x: number): number {
  const first = knots[0]!
  const last = knots[knots.length - 1]!
  if (x <= first[0]) return first[1]
  if (x >= last[0]) return last[1]
  for (let i = 1; i < knots.length; i++) {
    const [x1, v1] = knots[i]!
    if (x > x1) continue
    const [x0, v0] = knots[i - 1]!
    return x1 - x0 < 1e-9 ? v1 : v0 + ((v1 - v0) * (x - x0)) / (x1 - x0)
  }
  return last[1]
}

/**
 * Escalona la suma de funciones: cada tramo lineal se divide en escalones (TRANSITION_STEPS por
 * carril de salto) cuyo primer y último valor coinciden con los extremos del tramo, de modo que dos
 * cadenas que se encuentran en un nudo llegan exactamente al mismo valor.
 */
function stepPieces(length: number, fns: Knot[][]): Piece[] {
  const xs = [
    ...new Set(
      [0, length, ...fns.flatMap((f) => f.map(([x]) => x))].filter((x) => x >= 0 && x <= length),
    ),
  ].sort((a, b) => a - b)
  const g = (x: number) => fns.reduce((sum, f) => sum + evalKnots(f, x), 0)
  const out: Piece[] = []
  const push = (offset: number, from: number, to: number) => {
    const last = out[out.length - 1]
    if (last && Math.abs(last.offset - offset) < 1e-9) last.to = to
    else out.push({ offset, from, to })
  }
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i]!
    const b = xs[i + 1]!
    if (b - a < 1e-6) continue
    const ga = g(a + 1e-9)
    const gb = g(b - 1e-9)
    if (Math.abs(gb - ga) < 1e-9) {
      push(ga, a, b)
      continue
    }
    const k = Math.max(2, Math.round(TRANSITION_STEPS * Math.abs(gb - ga)) + 1)
    for (let j = 0; j < k; j++)
      push(ga + ((gb - ga) * j) / (k - 1), a + ((b - a) * j) / k, a + ((b - a) * (j + 1)) / k)
  }
  // Un escalón aislado que retrocede menos de un décimo de carril (dos rampas que se cruzan con
  // pendientes opuestas) se percibe como un temblor: se iguala al anterior.
  for (let i = 1; i + 1 < out.length; i++) {
    const a = out[i]!.offset - out[i - 1]!.offset
    const b = out[i + 1]!.offset - out[i]!.offset
    if (a * b < 0 && Math.abs(a) < 0.1) out[i]!.offset = out[i - 1]!.offset
  }
  const merged: Piece[] = []
  for (const p of out) {
    const last = merged[merged.length - 1]
    if (last && Math.abs(last.offset - p.offset) < 1e-9) last.to = p.to
    else merged.push({ ...p })
  }
  return merged
}

/** Tramos de túnel de una cadena como intervalos de distancia. */
function tunnelIntervals(c: Chain, segments: Map<string, RenderSegment>) {
  const out: { from: number; to: number; tunnel: boolean }[] = []
  let walked = 0
  for (const r of c.refs) {
    const s = segments.get(r.segment)!
    const len = lineLength(s.coords)
    const last = out[out.length - 1]
    if (last && last.tunnel === s.tunnel) last.to = walked + len
    else out.push({ from: walked, to: walked + len, tunnel: s.tunnel })
    walked += len
  }
  return out
}

// ── 4b. Vías paralelas de líneas distintas ───────────────────────────────────────────────────

type Piece = { offset: number; from: number; to: number }

/**
 * Tramos en los que una cadena corre en paralelo, a pocos metros, con otra de líneas distintas
 * (p. ej. el tranvía junto al metro). Allí cada haz se desplaza hacia fuera la mitad del ancho del
 * otro, como si fueran un único haz: a zoom bajo no se pisan y a zoom alto conservan su vía.
 */
function parallelShifts(chains: Chain[]): Map<string, Knot[][]> {
  const out = new Map<string, Knot[][]>()
  const pad = PARALLEL_METERS / 80000
  const box = (c: Chain) => {
    const xs = c.coords.map((p) => p[0])
    const ys = c.coords.map((p) => p[1])
    return [
      Math.min(...xs) - pad,
      Math.min(...ys) - pad,
      Math.max(...xs) + pad,
      Math.max(...ys) + pad,
    ]
  }
  const boxes = new Map(chains.map((c) => [c.id, box(c)]))
  const overlaps = (a: number[], b: number[]) =>
    a[0]! <= b[2]! && b[0]! <= a[2]! && a[1]! <= b[3]! && b[1]! <= a[3]!
  for (const c of chains) {
    const others = chains.filter(
      (o) =>
        o !== c &&
        !o.lines.some((l) => c.lines.includes(l)) &&
        overlaps(boxes.get(c.id)!, boxes.get(o.id)!),
    )
    if (!others.length) continue
    const step = 10
    const samples: { at: number; shift: number }[] = []
    for (let at = 0; at <= c.length; at += step) {
      const p = pointAt(c.coords, at)
      const h = bearing(
        pointAt(c.coords, Math.max(0, at - 15)),
        pointAt(c.coords, Math.min(c.length, at + 15)),
      )
      let shift = 0
      let best = Infinity
      for (const o of others) {
        const pr = project(p, o.coords)
        if (pr.distance > PARALLEL_METERS || pr.distance >= best) continue
        const a = o.coords[pr.index]!
        const b = o.coords[Math.min(pr.index + 1, o.coords.length - 1)]!
        const ho = bearing(a, b)
        const diff = Math.abs(turn(h, ho))
        if (diff > 25 && diff < 155) continue
        best = pr.distance
        // El otro haz está a la derecha si el punto proyectado gira a la derecha del rumbo.
        const right = pr.distance < 0.5 ? c.id < o.id : turn(h, bearing(p, pr.point)) > 0
        shift = ((right ? -1 : 1) * o.lines.length) / 2
      }
      samples.push({ at, shift })
    }
    // Rachas continuas con el mismo desplazamiento y longitud suficiente.
    const runs: { from: number; to: number; shift: number }[] = []
    for (const smp of samples) {
      const last = runs[runs.length - 1]
      if (last && last.shift === smp.shift && smp.at - last.to <= step) last.to = smp.at
      else runs.push({ from: smp.at, to: smp.at, shift: smp.shift })
    }
    const kept = runs.filter((r) => r.shift !== 0 && r.to - r.from >= PARALLEL_MIN_RUN)
    if (!kept.length) continue
    const fns: Knot[][] = []
    for (const r of kept) {
      const t = Math.min(TRANSITION_METERS, (r.to - r.from) / 3)
      const from = Math.max(0, r.from - t / 2)
      const to = Math.min(c.length, r.to + t / 2)
      const mid = (from + to) / 2
      fns.push([
        [from, 0],
        [Math.min(from + t, mid), r.shift],
        [Math.max(to - t, mid), r.shift],
        [to, 0],
      ])
    }
    out.set(c.id, fns)
  }
  return out
}

// ── 5. Estaciones ─────────────────────────────────────────────────────────────────────────────

/**
 * Andenes casi contiguos de una misma estación sobre vías paralelas (Alameda, Empalme) se solapan
 * en la vista general: se añade una cápsula única (`overview`) en el punto medio que abarca los
 * carriles de ambos. Los andenes se conservan como `detail`: a zoom alto la separación real de las
 * vías supera la anchura de los carriles y una sola cápsula ya no los alcanzaría. Solo si las vías
 * son paralelas (rumbos a ±MERGE_BEARING); un cruce a distinto nivel (Àngel Guimerà) no se une.
 */
function mergeNearNodes(built: StationNode[]): StationNode[] {
  const merged: StationNode[] = []
  for (let i = 0; i < built.length; i++)
    for (let j = i + 1; j < built.length; j++) {
      const a = built[i]!
      const b = built[j]!
      if (a.scale || b.scale) continue
      const diff = Math.abs(turn(a.bearing, b.bearing))
      const parallel = diff <= MERGE_BEARING || diff >= 180 - MERGE_BEARING
      if (!parallel || meters(a.coords, b.coords) > MERGE_METERS) continue
      // En sentido contrario, los carriles de b están en el marco opuesto.
      const sign = diff > 90 ? -1 : 1
      const lo = Math.min(a.center - a.span / 2, sign * b.center - b.span / 2)
      const hi = Math.max(a.center + a.span / 2, sign * b.center + b.span / 2)
      a.scale = 'detail'
      b.scale = 'detail'
      merged.push({
        station: a.station,
        coords: [(a.coords[0] + b.coords[0]) / 2, (a.coords[1] + b.coords[1]) / 2],
        bearing: a.bearing,
        center: Math.round(((lo + hi) / 2) * 1000) / 1000,
        span: Math.round((hi - lo) * 1000) / 1000,
        lines: [...a.lines, ...b.lines],
        passing: [...a.passing, ...b.passing].filter(
          (l) => !a.lines.includes(l) && !b.lines.includes(l),
        ),
        primary: false,
        scale: 'overview',
      })
    }
  return merged
}

export function buildRender(input: RenderInput): RenderOutput {
  const { segments, lineOrder } = input
  const legs = chooseLegs(input)
  const chains = buildChains(legs, segments, lineOrder)
  const topo = buildTopology(chains, lineOrder)
  const { offsets, conflicts } = assignLanes(topo)

  const pieces: LanePiece[] = []
  const lanePieces = new Map<string, Piece[]>() // `${chain}|${line}`
  const shifts = parallelShifts(chains)
  let transitions = 0
  for (const c of chains) {
    const tunnels = tunnelIntervals(c, segments)
    for (const line of c.lines) {
      const own = offsets.get(c.id)!.get(line)!
      const sv = junctionOffset(topo, offsets, c, c.start, line)
      const ev = junctionOffset(topo, offsets, c, c.end, line)
      if (sv !== own) transitions++
      if (ev !== own) transitions++
      const ps = stepPieces(c.length, [
        junctionKnots(c.length, sv, own, ev),
        ...(shifts.get(c.id) ?? []),
      ])
      lanePieces.set(`${c.id}|${line}`, ps)
      for (const p of ps)
        for (const tn of tunnels) {
          const a = Math.max(p.from, tn.from)
          const b = Math.min(p.to, tn.to)
          if (b - a < 0.05) continue
          pieces.push({
            line,
            offset: Math.round(p.offset * 1000) / 1000 || 0,
            tunnel: tn.tunnel,
            chain: c.id,
            coords: substring(c.coords, a, b),
          })
        }
    }
  }

  // Posición de cada nudo de tramo dentro de las cadenas (las estaciones pueden quedar dentro).
  const inChain = new Map<string, { chain: Chain; along: number }[]>()
  for (const c of chains) {
    let walked = 0
    const add = (k: string, along: number) => {
      if (!inChain.has(k)) inChain.set(k, [])
      inChain.get(k)!.push({ chain: c, along })
    }
    add(c.start, 0)
    for (const r of c.refs) {
      const sc = orientedCoords(segments.get(r.segment)!, r.dir)
      walked += lineLength(sc)
      add(keyOf(sc[sc.length - 1]!), Math.min(walked, c.length))
    }
  }
  const offsetAt = (c: Chain, line: string, along: number) => {
    const ps = lanePieces.get(`${c.id}|${line}`)!
    const p = ps.find((x) => along >= x.from - 0.01 && along <= x.to + 0.01) ?? ps[ps.length - 1]!
    // En el borde exacto de un escalón vale el del lado de la estación (primero que lo contiene).
    return p.offset
  }

  // Punto de cada línea en cada estación: el extremo de sus tramos elegidos.
  const stopsOf = new Map<string, Map<string, string[]>>() // estación → línea → nudos
  for (const leg of legs) {
    const first = leg.refs[0]!
    const last = leg.refs[leg.refs.length - 1]!
    const a = keyOf(orientedCoords(segments.get(first.segment)!, first.dir)[0]!)
    const b = keyOf(orientedCoords(segments.get(last.segment)!, last.dir).at(-1)!)
    for (const [station, node] of [
      [leg.from, a],
      [leg.to, b],
    ] as const) {
      if (!stopsOf.has(station)) stopsOf.set(station, new Map())
      const m = stopsOf.get(station)!
      if (!m.has(leg.line)) m.set(leg.line, [])
      if (!m.get(leg.line)!.includes(node)) m.get(leg.line)!.push(node)
    }
  }

  const nodes: StationNode[] = []
  const links: StationLink[] = []
  let stationsSplit = 0
  let passingLanes = 0
  for (const station of [...stopsOf.keys()].sort(
    (a, b) => Number(a.slice(1)) - Number(b.slice(1)),
  )) {
    const perLine = stopsOf.get(station)!
    // Cada línea se ancla a un nudo; las que comparten nudo comparten cápsula.
    const groups = new Map<string, string[]>()
    for (const line of [...perLine.keys()].sort(byOrder(lineOrder))) {
      const node = perLine.get(line)!.sort()[0]!
      if (!groups.has(node)) groups.set(node, [])
      groups.get(node)!.push(line)
    }
    const built: StationNode[] = []
    for (const [node, lines] of groups) {
      // Cadena de referencia: la más ancha de las que pasan por el nudo con alguna de estas líneas.
      const candidates = (inChain.get(node) ?? []).filter((x) =>
        lines.some((l) => x.chain.lines.includes(l)),
      )
      candidates.sort(
        (a, b) =>
          b.chain.lines.length - a.chain.lines.length || a.chain.id.localeCompare(b.chain.id),
      )
      const { chain: c, along } = candidates[0]!
      const values = c.lines.map((l) => [l, offsetAt(c, l, along)] as const)
      const served = values.filter(([l]) => lines.includes(l)).map(([, v]) => v)
      const lo = Math.min(...served)
      const hi = Math.max(...served)
      const passing = values.filter(([l, v]) => !lines.includes(l) && v > lo && v < hi)
      passingLanes += passing.length
      const a0 = pointAt(c.coords, Math.max(0, along - 25))
      const a1 = pointAt(c.coords, Math.min(c.length, along + 25))
      built.push({
        station,
        coords: topo.coordOf.get(node) ?? pointAt(c.coords, along),
        bearing: Math.round(bearing(a0, a1) * 10) / 10,
        center: Math.round(((lo + hi) / 2) * 1000) / 1000,
        span: Math.round((hi - lo) * 1000) / 1000,
        lines,
        passing: passing.map(([l]) => l),
        primary: false,
      })
    }
    built.sort(
      (a, b) => b.lines.length - a.lines.length || byOrder(lineOrder)(a.lines[0]!, b.lines[0]!),
    )
    const merged = mergeNearNodes(built)
    for (const b of [...built, ...merged]) b.lines.sort(byOrder(lineOrder))
    // El nombre va en la cápsula de la vista general si la hay (queda entre los andenes).
    ;(merged[0] ?? built[0]!).primary = true
    if (built.length > 1) {
      stationsSplit++
      for (const other of built.slice(1))
        links.push({ station, coords: [built[0]!.coords, other.coords] })
    }
    nodes.push(...built, ...merged)
  }

  return {
    pieces,
    nodes,
    links,
    stats: {
      chains: chains.length,
      sharedChains: chains.filter((c) => c.lines.length > 1).length,
      legs: legs.length,
      legsOnSharedTrack: legs.filter((l) =>
        l.refs.some((r) =>
          chains.some((c) => c.lines.length > 1 && c.refs.some((x) => x.segment === r.segment)),
        ),
      ).length,
      transitions,
      laneConflicts: conflicts,
      parallelChains: shifts.size,
      stationsSplit,
      passingLanes,
    },
  }
}
