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
 * 4. **Recorridos.** Las cadenas de cada línea se enlazan en recorridos continuos (el tronco y sus
 *    ramales). El carril es una función de la distancia recorrida, no una propiedad de piezas
 *    sueltas: así el cliente puede dibujar una cinta única, sin uniones ni escalones. Las vías
 *    paralelas de otras líneas se anotan con su distancia real.
 * 5. **Estaciones.** Cada parada se ancla a un punto (recorrido, distancia) de cada línea que para
 *    en ella; el símbolo se coloca después sobre los carriles ya dibujados.
 *
 * Aquí no se suaviza nada: la geometría publicada es la de OSM. El suavizado es cosa del dibujo
 * (src/map/rail/geometry.ts) y no toca estos datos.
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

/** Tramo de un recorrido que corre junto a la vía de otras líneas. */
export interface BesideRun {
  /** Desplazamiento (carriles) que separa los dos haces si sus vías coincidieran. */
  shift: number
  /** Separación entre ejes, en carriles, que necesitan los dos haces para no pisarse. */
  need: number
  /** Distancia real entre las vías (m) a lo largo del recorrido: `[distancia, separación]`. */
  gap: [number, number][]
}

/** Recorrido continuo de una línea: el tronco o un ramal. */
export interface RenderPath {
  id: string
  line: string
  coords: LonLat[]
  length: number
  /**
   * Parte que se dibuja. Un ramal incluye antes y después un trozo de la vía de la que sale, solo
   * como contexto: al suavizar, su arranque queda tangente al tronco.
   */
  draw: [number, number]
  /** Carril desde cada distancia (constante hasta la siguiente), positivo a la derecha. */
  lanes: [number, number][]
  beside: BesideRun[]
  tunnels: [number, number][]
}

export interface StationStop {
  line: string
  path: string
  /** Distancia a lo largo del recorrido (m). */
  at: number
}

export interface RenderStation {
  station: string
  coords: LonLat
  /** Líneas que paran en la misma vía, juntas; vías distintas, en grupos distintos. */
  groups: StationStop[][]
}

export interface RenderOutput {
  paths: RenderPath[]
  stations: RenderStation[]
  stats: {
    chains: number
    sharedChains: number
    legs: number
    paths: number
    laneChanges: number
    laneConflicts: number
    besideRuns: number
    stationsSplit: number
  }
}

/** Vías de líneas distintas a menos de esta distancia y casi paralelas forman un solo haz (m). */
export const PARALLEL_METERS = 60
/** Longitud mínima de un paralelismo para separar los haces (m). */
export const PARALLEL_MIN_RUN = 60
/** Distancia máxima para unir el final de un tramo y el comienzo del siguiente de una línea (m). */
export const GAP_METERS = 40
/** Vía de contexto que se añade a los extremos de un ramal (m). */
export const CONTEXT_METERS = 400
/** Distancia a partir de la cual una línea puede ser vecina de sí misma (m). */
const SELF_APART = 120
/** Un tren no cambia de cadena girando más que esto: no es una continuación, es otro sentido. */
const MAX_TURN = 100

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

// ── 4. Recorridos continuos ───────────────────────────────────────────────────────────────────

/** Una cadena recorrida en un sentido: `dir` = 1 si se avanza como su geometría. */
interface Step {
  chain: Chain
  dir: 1 | -1
}

const exit = (s: Step) => (s.dir === 1 ? s.chain.end : s.chain.start)
const reversed = (steps: Step[]): Step[] =>
  [...steps].reverse().map((s) => ({ chain: s.chain, dir: s.dir === 1 ? -1 : 1 }))
const stepCoords = (s: Step): LonLat[] => orientedCoords({ coords: s.chain.coords } as never, s.dir)

/** Cadenas por las que la línea sigue de frente al acabar un paso, la más recta primero. */
function ahead(topo: Topology, step: Step, line: string): Step[] {
  const c = stepCoords(step)
  const heading = bearing(pointAt(c, Math.max(0, step.chain.length - 60)), c[c.length - 1]!)
  return continuations(topo, step.chain, exit(step), line)
    .map((n) => {
      const next: Step = { chain: n.chain, dir: n.chain.start === n.node ? 1 : -1 }
      return { next, angle: Math.abs(turn(heading, headingFrom(stepCoords(next)))) }
    })
    .filter((x) => x.angle <= MAX_TURN)
    .sort((a, b) => a.angle - b.angle || a.next.chain.id.localeCompare(b.next.chain.id))
    .map((x) => x.next)
}

/** El recorrido más largo que puede hacerse sin repetir cadena entre las que faltan por dibujar. */
function longestTrail(topo: Topology, line: string, pending: Set<Chain>): Step[] {
  let best: Step[] = []
  let bestLength = -1
  const visit = (trail: Step[], used: Set<Chain>, length: number) => {
    if (length > bestLength + 1e-6) {
      best = [...trail]
      bestLength = length
    }
    for (const next of ahead(topo, trail[trail.length - 1]!, line)) {
      if (used.has(next.chain) || !pending.has(next.chain)) continue
      used.add(next.chain)
      trail.push(next)
      visit(trail, used, length + next.chain.length)
      trail.pop()
      used.delete(next.chain)
    }
  }
  for (const chain of pending)
    for (const dir of [1, -1] as const) visit([{ chain, dir }], new Set([chain]), chain.length)
  return best
}

/** Cadenas ya dibujadas que prolongan un ramal, hasta CONTEXT_METERS. */
function context(topo: Topology, from: Step, line: string, own: Set<Chain>): Step[] {
  const out: Step[] = []
  const seen = new Set(own)
  let cur = from
  for (let length = 0; length < CONTEXT_METERS;) {
    const next = ahead(topo, cur, line).find((s) => !seen.has(s.chain))
    if (!next) break
    out.push(next)
    seen.add(next.chain)
    length += next.chain.length
    cur = next
  }
  return out
}

interface Placed {
  step: Step
  from: number
  to: number
}

/**
 * Une la geometría de los pasos. Donde la línea salta a una vía vecina (cambio de vía en una
 * estación) los extremos pueden solaparse unos metros: se descarta lo que retrocedería.
 */
function joinSteps(steps: Step[]): { coords: LonLat[]; placed: Placed[] } {
  const coords: LonLat[] = []
  const placed: Placed[] = []
  let length = 0
  for (const step of steps) {
    let c = stepCoords(step)
    let join = 0
    const last = coords[coords.length - 1]
    if (last) {
      if (keyOf(last) === keyOf(c[0]!)) c = c.slice(1)
      else {
        const pr = project(last, c)
        if (pr.along > 0 && pr.along < step.chain.length)
          c = substring(c, pr.along, step.chain.length)
      }
      join = c.length ? meters(last, c[0]!) : 0
    }
    const own = join + lineLength(c)
    coords.push(...c)
    placed.push({ step, from: length, to: length + own })
    length += own
  }
  return { coords, placed }
}

/** Todos los recorridos de una línea: el más largo primero y después los ramales que falten. */
function linePaths(
  topo: Topology,
  line: string,
): { steps: Step[]; before: Step[]; after: Step[] }[] {
  const pending = new Set(topo.chains.filter((c) => c.lines.includes(line)))
  const out: { steps: Step[]; before: Step[]; after: Step[] }[] = []
  while (pending.size) {
    const steps = longestTrail(topo, line, pending)
    for (const s of steps) pending.delete(s.chain)
    const own = new Set(steps.map((s) => s.chain))
    out.push({
      steps,
      before: reversed(context(topo, reversed(steps).at(-1)!, line, own)),
      after: context(topo, steps[steps.length - 1]!, line, own),
    })
  }
  return out
}

// ── 4b. Vías paralelas de líneas distintas ───────────────────────────────────────────────────

/** Muestra de un paralelismo en el marco de la cadena. */
interface Beside {
  at: number
  shift: number
  need: number
  gap: number
}

/**
 * Tramos en los que una cadena corre casi en paralelo y cerca de otra de líneas distintas (el
 * tranvía junto al metro en Empalme, L3/L9 junto a L5/L7 en Alameda). Se anota hacia dónde debería
 * apartarse cada haz y la distancia real entre vías: el cliente solo desplaza lo que falte para que
 * no se pisen a cada zoom, y de cerca cada línea vuelve a su vía.
 *
 * Los vecinos se buscan a cada lado por separado: en Empalme, L2 tiene L1 a un lado y el tranvía al
 * otro. Una línea también es vecina de sí misma donde va y vuelve por calles contiguas (el bucle de
 * L4 en Pont de Fusta).
 */
function besideOf(chains: Chain[]): Map<string, Beside[][]> {
  const out = new Map<string, Beside[][]>()
  const pad = PARALLEL_METERS / 80000
  const boxes = new Map(
    chains.map((c) => {
      const xs = c.coords.map((p) => p[0])
      const ys = c.coords.map((p) => p[1])
      return [
        c.id,
        [
          Math.min(...xs) - pad,
          Math.min(...ys) - pad,
          Math.max(...xs) + pad,
          Math.max(...ys) + pad,
        ],
      ]
    }),
  )
  const overlaps = (a: number[], b: number[]) =>
    a[0]! <= b[2]! && b[0]! <= a[2]! && a[1]! <= b[3]! && b[1]! <= a[3]!
  const step = 10
  for (const c of chains) {
    const others = chains.filter(
      (o) =>
        o !== c &&
        !o.lines.some((l) => c.lines.includes(l)) &&
        overlaps(boxes.get(c.id)!, boxes.get(o.id)!),
    )
    const runs: Beside[][] = []
    const count = Math.ceil(c.length / step)
    for (let i = 0; i <= count; i++) {
      const at = Math.min(i * step, c.length)
      const p = pointAt(c.coords, at)
      const h = bearing(
        pointAt(c.coords, Math.max(0, at - 15)),
        pointAt(c.coords, Math.min(c.length, at + 15)),
      )
      const found: { left?: Beside; right?: Beside } = {}
      const own = [
        ...(at > SELF_APART ? [substring(c.coords, 0, at - SELF_APART)] : []),
        ...(at < c.length - SELF_APART ? [substring(c.coords, at + SELF_APART, c.length)] : []),
      ].map((coords) => ({ ...c, coords, length: lineLength(coords) }))
      for (const o of [...others, ...own]) {
        const pr = project(p, o.coords)
        // La proyección en un extremo no es «al lado», salvo que las dos cadenas salgan del nudo.
        const beyond = (pr.along <= 0 || pr.along >= o.length - 0.01) && pr.distance > 8
        if (beyond || pr.distance > PARALLEL_METERS) continue
        const a = o.coords[pr.index]!
        const b = o.coords[Math.min(pr.index + 1, o.coords.length - 1)]!
        const diff = Math.abs(turn(h, bearing(a, b)))
        if (diff > 35 && diff < 145) continue
        const right = pr.distance < 0.5 ? sideAtStart(c, o, at) : turn(h, bearing(p, pr.point)) > 0
        const side = right ? 'right' : 'left'
        if (pr.distance >= (found[side]?.gap ?? Infinity)) continue
        found[side] = {
          at,
          shift: ((right ? -1 : 1) * o.lines.length) / 2,
          need: (c.lines.length + o.lines.length) / 2,
          gap: pr.distance,
        }
      }
      for (const sample of Object.values(found)) {
        const run = runs.find((r) => {
          const last = r[r.length - 1]!
          return (
            last.shift === sample.shift && last.need === sample.need && at - last.at <= step * 1.5
          )
        })
        if (run) run.push(sample)
        else runs.push([sample])
      }
    }
    const kept = runs.filter(
      (r) => r[r.length - 1]!.at - r[0]!.at >= Math.min(PARALLEL_MIN_RUN, c.length / 2),
    )
    if (kept.length) out.set(c.id, kept)
  }
  return out
}

/** En el nudo del que salen dos cadenas, ¿queda la otra a la derecha? Se mira unos metros después. */
function sideAtStart(c: Chain, o: Chain, at: number): boolean {
  const toEnd = c.length - at < at
  for (const d of [20, 40, 80, 160]) {
    const x = toEnd ? Math.max(0, c.length - d) : Math.min(c.length, d)
    const p = pointAt(c.coords, x)
    const pr = project(p, o.coords)
    if (pr.distance < 0.5) continue
    const h = bearing(
      pointAt(c.coords, Math.max(0, x - 10)),
      pointAt(c.coords, Math.min(c.length, x + 10)),
    )
    return turn(h, bearing(p, pr.point)) > 0
  }
  return c.id < o.id
}

/** Tramos de túnel de una cadena como intervalos de distancia. */
function tunnelIntervals(c: Chain, segments: Map<string, RenderSegment>): [number, number][] {
  const out: [number, number][] = []
  let walked = 0
  for (const r of c.refs) {
    const s = segments.get(r.segment)!
    const len = lineLength(s.coords)
    const last = out[out.length - 1]
    if (s.tunnel) {
      if (last && walked - last[1] < 0.5) last[1] = walked + len
      else out.push([walked, walked + len])
    }
    walked += len
  }
  return out
}

/** Quita los puntos de una función lineal a trozos que no la cambian más de `tolerance`. */
function thin(points: [number, number][], tolerance: number): [number, number][] {
  if (points.length < 3) return points
  const out = [points[0]!]
  for (let i = 1; i + 1 < points.length; i++) {
    const a = out[out.length - 1]!
    const b = points[i + 1]!
    const fits = points
      .filter(([x]) => x > a[0] && x < b[0])
      .every(([x, y]) => {
        const t = (x - a[0]) / (b[0] - a[0] || 1)
        return Math.abs(a[1] + (b[1] - a[1]) * t - y) <= tolerance
      })
    if (!fits) out.push(points[i]!)
  }
  out.push(points[points.length - 1]!)
  return out
}

// ── 5. Conjunto ───────────────────────────────────────────────────────────────────────────────

const r1 = (x: number) => Math.round(x * 10) / 10

export function buildRender(input: RenderInput): RenderOutput {
  const { segments, lineOrder } = input
  const legs = chooseLegs(input)
  const chains = buildChains(legs, segments, lineOrder)
  const topo = buildTopology(chains, lineOrder)
  const { offsets, conflicts } = assignLanes(topo)
  const beside = besideOf(chains)

  const paths: RenderPath[] = []
  /** Dónde quedó dibujada cada cadena de cada línea. */
  const places = new Map<string, { path: RenderPath; placed: Placed }>()
  let laneChanges = 0
  let besideRuns = 0
  for (const line of lineOrder) {
    linePaths(topo, line).forEach(({ steps, before, after }, n) => {
      const all = [...before, ...steps, ...after]
      const { coords, placed } = joinSteps(all)
      const own = placed.slice(before.length, before.length + steps.length)
      const lanes: [number, number][] = []
      const runs: BesideRun[] = []
      const tunnels: [number, number][] = []
      for (const { step, from, to } of placed) {
        const { chain, dir } = step
        // De distancia en la cadena a distancia en el recorrido (los saltos de vía la recortan).
        const along = (x: number) =>
          Math.min(to, Math.max(from, dir === 1 ? to - (chain.length - x) : to - x))
        const lane = offsets.get(chain.id)!.get(line)! * dir || 0
        if (lanes[lanes.length - 1]?.[1] !== lane) lanes.push([r1(from), lane])
        for (const run of beside.get(chain.id) ?? []) {
          const gap = run.map((s): [number, number] => [r1(along(s.at)), r1(s.gap)])
          if (dir === -1) gap.reverse()
          runs.push({ shift: run[0]!.shift * dir, need: run[0]!.need, gap: thin(gap, 0.6) })
        }
        for (const [a, b] of tunnelIntervals(chain, segments)) {
          const [x, y] = [along(a), along(b)].sort((p, q) => p - q) as [number, number]
          const last = tunnels[tunnels.length - 1]
          if (last && x - last[1] < 1) last[1] = r1(y)
          else if (y - x > 1) tunnels.push([r1(x), r1(y)])
        }
      }
      const path: RenderPath = {
        id: `${line}.${n}`,
        line,
        coords,
        length: r1(lineLength(coords)),
        draw: [r1(own[0]!.from), r1(own[own.length - 1]!.to)],
        lanes,
        beside: runs,
        tunnels,
      }
      laneChanges += lanes.length - 1
      besideRuns += runs.length
      paths.push(path)
      for (const p of own) places.set(`${line}|${p.step.chain.id}`, { path, placed: p })
    })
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

  const stations: RenderStation[] = []
  for (const station of [...stopsOf.keys()].sort(
    (a, b) => Number(a.slice(1)) - Number(b.slice(1)),
  )) {
    const perLine = stopsOf.get(station)!
    // Cada línea se ancla a un nudo; las que comparten nudo comparten vía.
    const groups = new Map<string, StationStop[]>()
    for (const line of [...perLine.keys()].sort(byOrder(lineOrder))) {
      const node = perLine.get(line)!.sort()[0]!
      const here = (inChain.get(node) ?? [])
        .filter((x) => x.chain.lines.includes(line))
        .sort(
          (a, b) =>
            b.chain.lines.length - a.chain.lines.length || a.chain.id.localeCompare(b.chain.id),
        )[0]!
      const { path, placed } = places.get(`${line}|${here.chain.id}`)!
      const { chain, dir } = placed.step
      const x = dir === 1 ? placed.to - (chain.length - here.along) : placed.to - here.along
      if (!groups.has(node)) groups.set(node, [])
      groups.get(node)!.push({
        line,
        path: path.id,
        at: r1(Math.min(placed.to, Math.max(placed.from, x))),
      })
    }
    const ordered = [...groups].sort(
      ([, a], [, b]) => b.length - a.length || byOrder(lineOrder)(a[0]!.line, b[0]!.line),
    )
    const points = ordered.map(([node]) => node.split(',').map(Number) as LonLat)
    stations.push({
      station,
      // Andenes muy próximos: el nombre va entre ellos; si no, en el grupo con más líneas.
      coords:
        points.length > 1 && meters(points[0]!, points[1]!) < 30
          ? [(points[0]![0] + points[1]![0]) / 2, (points[0]![1] + points[1]![1]) / 2]
          : points[0]!,
      groups: ordered.map(([, stops]) => stops),
    })
  }

  return {
    paths,
    stations,
    stats: {
      chains: chains.length,
      sharedChains: chains.filter((c) => c.lines.length > 1).length,
      legs: legs.length,
      paths: paths.length,
      laneChanges,
      laneConflicts: conflicts,
      besideRuns,
      stationsSplit: stations.filter((s) => s.groups.length > 1).length,
    },
  }
}
