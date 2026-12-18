import type { LineMode, NetworkData } from '@/data/network'
import { item, must } from './assert'

/**
 * Geometry of the schematic plan: pure functions from the layout file (positions and lanes only)
 * and the network data (lines, stops, names) to paths and station symbols, in plan units.
 * See docs/ARCHITECTURE.md §8 quinquies.
 */

export type Point = [number, number]
/** Left, right, above, below, and the four diagonals for slanted tracks. */
export type LabelSide = 'l' | 'r' | 'a' | 'b' | 'al' | 'ar' | 'bl' | 'br'

export interface SchematicLayout {
  /** Station id, or `id/group` for a second group of platforms. */
  nodes: Record<string, Point>
  /** Side of the name and, when it is not one, the number of rows. */
  labels: Record<string, [LabelSide] | [LabelSide, number]>
  /** Lanes from left to right in the direction of the path; `-` keeps a slot empty. */
  corridors: { lanes: string[]; path: (string | Point)[] }[]
  /** Drawing of each walking connection, by its id, and where its sign goes. */
  walks: Record<string, { path: (string | Point)[]; plate: Point }>
  plates: { line: string; at: Point }[]
  /**
   * Large areas of the fare zones, as polygons in plan units (rounded when drawn), and where their
   * letters go. Drawn from the plan's own positions; the tests check each station against them.
   */
  zones: Record<'A' | 'B' | 'plus', Point[]>
  zoneMarks: { zone: 'A' | 'B' | 'plus'; at: Point }[]
  /**
   * Stations outside the GTFS with a special service only (data/specialStations.ts), by id: the
   * branch from the point where it leaves its line's track to the station, which is its last
   * point, and the side of the name. Drawn apart from the corridors, which only hold GTFS service.
   */
  specials?: Record<string, { path: Point[]; label: [LabelSide] | [LabelSide, number] }>
}

/** Distance between neighbouring lanes, and stroke widths. */
export const LANE_SPACING = 10
export const LANE_WIDTH: Record<LineMode, number> = { metro: 8.2, tram: 5.8 }
const CORNER = 20

interface Edge {
  to: string
  /** Signed lane offset to the right of the direction of travel. */
  offset: number
}

interface LineGraph {
  points: Map<string, Point>
  edges: Map<string, Edge[]>
}

export interface SchematicMark {
  station: string
  kind: 'single' | 'shared' | 'interchange'
  /** Dots of each group of platforms, in lane order. */
  groups: { line: string; at: Point }[][]
  label: { side: LabelSide; rows: string[]; at: Point }
  terminus: boolean
}

/** A branch with a special service only (Fira València): drawn apart, never part of a route. */
export interface SchematicSpecial {
  station: string
  line: string
  mode: LineMode
  color: string
  /** Rounded path of the branch, from the line's track to the station. */
  d: string
  at: Point
  label: { side: LabelSide; rows: string[]; at: Point }
}

export interface SchematicRoute {
  /** Rounded SVG path. */
  d: string
  points: Point[]
  /** Where each stop of the train is drawn. */
  stops: Map<string, Point>
  /** Lines whose track is borrowed (cross-track trains), in order; empty when it keeps to its own. */
  borrowed: string[]
}

export interface Schematic {
  /** Full course of every line, branches included; repeated stretches overlap exactly. */
  lines: { id: string; mode: LineMode; color: string; paths: string[] }[]
  marks: SchematicMark[]
  specials: SchematicSpecial[]
  walks: { id: string; from: string; to: string; path: string; points: Point[]; plate: Point }[]
  plates: SchematicLayout['plates']
  zones: SchematicLayout['zones']
  zoneMarks: SchematicLayout['zoneMarks']
  /** Centre of each station's symbol. */
  stationAt: Map<string, Point>
  /** Rounded path of a line through consecutive stops of a train. */
  path: (line: string, stops: string[]) => string
  /**
   * Course of a train through its stops. A train that runs onto another line's track (a
   * cross-track service, such as L5 to Machado) is drawn on that track for that stretch.
   */
  route: (line: string, stops: string[]) => SchematicRoute
}

/** Order across a track, for every slant used in the plan. */
const across = ([x, y]: Point) => x - y / 2
const key = (p: string | Point) => (typeof p === 'string' ? p : p.join())
const stationOf = (node: string) => item(node.split('/'), 0)

function lineGraphs({ nodes, corridors }: SchematicLayout): Map<string, LineGraph> {
  const graphs = new Map<string, LineGraph>()
  for (const { lanes, path } of corridors) {
    lanes.forEach((line, lane) => {
      if (line === '-') return
      const graph = graphs.get(line) ?? { points: new Map(), edges: new Map() }
      graphs.set(line, graph)
      const offset = (lane - (lanes.length - 1) / 2) * LANE_SPACING
      path.forEach((to, i) => {
        graph.points.set(key(to), typeof to === 'string' ? must(nodes[to], to) : to)
        if (i === 0) return
        const [a, b] = [key(item(path, i - 1)), key(to)]
        graph.edges.set(a, [...(graph.edges.get(a) ?? []), { to: b, offset }])
        graph.edges.set(b, [...(graph.edges.get(b) ?? []), { to: a, offset: -offset }])
      })
    })
  }
  return graphs
}

/** Every station of the plan that a line stops at or passes, to check against the data. */
export function schematicStops(layout: SchematicLayout): Map<string, Set<string>> {
  return new Map(
    [...lineGraphs(layout)].map(([line, { points }]) => [
      line,
      new Set([...points.keys()].filter((k) => k in layout.nodes).map(stationOf)),
    ]),
  )
}

/**
 * Shortest run of drawn points between two stops of a line. Only trains that skip stations may pass
 * through others: the full course of a line must have its stops side by side.
 */
function between(
  graph: LineGraph,
  from: string,
  to: string,
  skips: boolean,
): { nodes: string[]; offsets: number[] } {
  const queue = [{ nodes: [from], offsets: [] as number[] }]
  for (const run of queue) {
    const last = item(run.nodes, -1)
    for (const edge of graph.edges.get(last) ?? []) {
      if (run.nodes.includes(edge.to)) continue
      const next = { nodes: [...run.nodes, edge.to], offsets: [...run.offsets, edge.offset] }
      if (edge.to === to) return next
      if (skips || !edge.to.startsWith('S')) queue.push(next)
    }
  }
  throw new Error(`No track drawn between ${from} and ${to}`)
}

const round = (n: number) => Math.round(n * 100) / 100
const text = ([x, y]: Point) => `${round(x)} ${round(y)}`

interface Course {
  /** Where each stop ends up, on the lane of the line. */
  stops: Map<string, Point>
  points: Point[]
}

/** The course of a line through `stops`, moved from the axis of the corridor to its own lane. */
function course(graph: LineGraph, stops: string[], skips = false): Course {
  const nodeOf = (station: string) =>
    must(
      [...graph.points.keys()].find((k) => k.startsWith('S') && stationOf(k) === station),
      `${station} in the plan`,
    )
  const nodes = [nodeOf(item(stops, 0))]
  const offsets: number[] = []
  stops.slice(1).forEach((stop) => {
    const run = between(graph, item(nodes, -1), nodeOf(stop), skips)
    nodes.push(...run.nodes.slice(1))
    offsets.push(...run.offsets)
  })
  const base = nodes.map((n) => must(graph.points.get(n), n))
  const sides = offsets.map((offset, i) => {
    const [a, b] = [item(base, i), item(base, i + 1)]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    const [dx, dy] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
    return { dx, dy, offset }
  })
  const points: Point[] = []
  const placed = new Map<string, Point>()
  base.forEach(([x, y], i) => {
    const before = sides[i - 1] ?? item(sides, i)
    const after = sides[i] ?? before
    const cross = before.dx * after.dy - before.dy * after.dx
    const shift = (s: typeof before, along = 0): Point => [
      x - s.dy * s.offset + s.dx * along,
      y + s.dx * s.offset + s.dy * along,
    ]
    let at: Point
    if (Math.abs(cross) > 1e-6) {
      // Where both lanes meet.
      const [p, q] = [shift(before), shift(after)]
      const t = ((q[0] - p[0]) * after.dy - (q[1] - p[1]) * after.dx) / cross
      at = [p[0] + before.dx * t, p[1] + before.dy * t]
      points.push(at)
    } else if (before.offset !== after.offset) {
      // A lane opens or closes beside this one: a short slant after the node.
      at = shift(before)
      points.push(at, shift(after, Math.abs(after.offset - before.offset) * 2))
    } else {
      at = shift(after)
      points.push(at)
    }
    const node = item(nodes, i)
    if (node.startsWith('S')) placed.set(stationOf(node), at)
  })
  return { points, stops: placed }
}

/** SVG path with rounded corners. Parallel lanes turn around the same centre. */
export function roundedPath(all: Point[]): string {
  const points = all.filter((p, i) => {
    const [a, b] = [all[i - 1], all[i + 1]]
    if (!a || !b) return true
    return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-3
  })
  let d = `M${text(item(points, 0))}`
  for (let i = 1; i < points.length - 1; i++) {
    const [a, p, b] = [item(points, i - 1), item(points, i), item(points, i + 1)]
    const [la, lb] = [Math.hypot(a[0] - p[0], a[1] - p[1]), Math.hypot(b[0] - p[0], b[1] - p[1])]
    const cut = Math.min(CORNER, la / 2, lb / 2)
    const on = (q: Point, l: number): Point => [
      p[0] + ((q[0] - p[0]) * cut) / l,
      p[1] + ((q[1] - p[1]) * cut) / l,
    ]
    d += `L${text(on(a, la))}Q${text(p)} ${text(on(b, lb))}`
  }
  return `${d}L${text(item(points, -1))}`
}

/** Splits a name into rows of similar length, at spaces. */
export function nameRows(name: string, rows: number): string[] {
  const words = name.split(' ')
  if (rows < 2 || words.length < 2) return [name]
  const splits = words
    .slice(1)
    .map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])
    .filter(([, second]) => !second?.startsWith('-'))
  const width = (s: string[]) => Math.max(...s.map((r) => r.length))
  return splits.reduce((best, s) => (width(s) < width(best) ? s : best))
}

export function buildSchematic(
  layout: SchematicLayout,
  network: Pick<NetworkData, 'lines' | 'stations' | 'variants' | 'transfers'>,
): Schematic {
  const graphs = lineGraphs(layout)
  const graphOf = (line: string) => must(graphs.get(line), `${line} in the plan`)
  const full = network.variants.filter((v) => v.role === 'full')
  const places = new Map<string, Point>()

  const lines = network.lines.map(({ id, mode, color }) => {
    const paths = new Set<string>()
    for (const { stops } of full.filter((v) => v.line === id)) {
      const run = course(graphOf(id), stops)
      paths.add(roundedPath(run.points))
      for (const [station, at] of run.stops) {
        const name = `${id} ${station}`
        // A terminus of one branch is a through stop of another: the through position wins.
        const ends = station === stops[0] || station === stops.at(-1)
        if (!ends || !places.has(name)) places.set(name, at)
      }
    }
    return { id, mode, color, paths: [...paths] }
  })

  const termini = new Set(network.lines.flatMap((l) => l.destinations.flat()))
  const regular = [...network.stations.values()].filter((s) => !s.special)
  const marks = regular.map((station): SchematicMark => {
    const nodes = Object.keys(layout.nodes).filter((n) => stationOf(n) === station.id)
    const groups = nodes.map((node) => {
      return station.lines
        .filter((line) => graphOf(line).points.has(node))
        .map((line) => ({ line, at: must(places.get(`${line} ${station.id}`), `${line} ${node}`) }))
        .sort((a, b) => across(a.at) - across(b.at))
    })
    const [side, rows = 1] = must(layout.labels[station.id], `label of ${station.id}`)
    return {
      station: station.id,
      kind:
        station.lines.length < 2
          ? 'single'
          : station.kind === 'interchange'
            ? 'interchange'
            : 'shared',
      groups,
      label: {
        side,
        rows: nameRows(station.name, rows),
        at: labelPoint(
          side,
          groups.flat().map((d) => d.at),
        ),
      },
      terminus: termini.has(station.id),
    }
  })

  const specials = Object.entries(layout.specials ?? {}).flatMap(([id, drawn]) => {
    const station = network.stations.get(id)
    const line = network.lines.find((l) => l.id === station?.lines[0])
    if (!station?.special || !line) return []
    const at = item(drawn.path, -1)
    const [side, rows = 1] = drawn.label
    return [
      {
        station: id,
        line: line.id,
        mode: line.mode,
        color: line.color,
        d: roundedPath(drawn.path),
        at,
        label: { side, rows: nameRows(station.name, rows), at: labelPoint(side, [at]) },
      } satisfies SchematicSpecial,
    ]
  })

  const stationAt = new Map(
    marks.map((m): [string, Point] => {
      const dots = m.groups.flat()
      return [
        m.station,
        [
          dots.reduce((sum, d) => sum + d.at[0], 0) / dots.length,
          dots.reduce((sum, d) => sum + d.at[1], 0) / dots.length,
        ],
      ]
    }),
  )
  for (const s of specials) stationAt.set(s.station, s.at)

  const walks = network.transfers.map(({ id }) => {
    const walk = must(layout.walks[id], `walk ${id}`)
    const points = walk.path.map((p): Point =>
      typeof p === 'string' ? must(stationAt.get(stationOf(p)), p) : p,
    )
    const ends = [item(walk.path, 0), item(walk.path, -1)].map((p) => stationOf(String(p)))
    return {
      id,
      from: item(ends, 0),
      to: item(ends, 1),
      path: roundedPath(points),
      points,
      plate: walk.plate,
    }
  })

  /** Whether a graph has drawn track between two consecutive stops of a train. */
  const draws = (graph: LineGraph, a: string, b: string) => {
    try {
      course(graph, [a, b], true)
      return true
    } catch {
      return false
    }
  }

  function route(line: string, stops: string[]): SchematicRoute {
    const own = graphOf(line)
    const others = [...graphs].filter(([id]) => id !== line)
    // Runs of consecutive stops on one track: the line's own whenever it can, otherwise the
    // track that carries the train furthest from there.
    const runs: { line: string; graph: LineGraph; stops: string[] }[] = []
    for (let i = 0; i < stops.length - 1; i++) {
      const [a, b] = [item(stops, i), item(stops, i + 1)]
      const last = runs.at(-1)
      if (last && item(last.stops, -1) === a && draws(last.graph, a, b)) {
        last.stops.push(b)
        continue
      }
      if (draws(own, a, b)) {
        runs.push({ line, graph: own, stops: [a, b] })
        continue
      }
      let best: { line: string; graph: LineGraph; reach: number } | null = null
      for (const [id, graph] of others) {
        let reach = i
        while (reach < stops.length - 1 && draws(graph, item(stops, reach), item(stops, reach + 1)))
          reach++
        if (reach > i && (!best || reach > best.reach)) best = { line: id, graph, reach }
      }
      if (!best) throw new Error(`No track drawn between ${a} and ${b}`)
      runs.push({ line: best.line, graph: best.graph, stops: [a, b] })
    }
    const points: Point[] = []
    const placed = new Map<string, Point>()
    for (const run of runs) {
      const drawn = course(run.graph, run.stops, true)
      for (const p of drawn.points) {
        const prev = points.at(-1)
        if (!prev || Math.hypot(prev[0] - p[0], prev[1] - p[1]) > 0.01) points.push(p)
      }
      for (const [station, at] of drawn.stops) if (!placed.has(station)) placed.set(station, at)
    }
    if (stops.length === 1) placed.set(item(stops, 0), must(stationAt.get(item(stops, 0))))
    return {
      d: points.length > 1 ? roundedPath(points) : '',
      points,
      stops: placed,
      borrowed: [...new Set(runs.filter((r) => r.line !== line).map((r) => r.line))],
    }
  }

  return {
    lines,
    marks,
    specials,
    walks,
    plates: layout.plates,
    zones: layout.zones,
    zoneMarks: layout.zoneMarks,
    stationAt,
    path: (line, stops) => route(line, stops).d,
    route,
  }
}

const LABEL_GAP = 15

function labelPoint(side: LabelSide, dots: Point[]): Point {
  const [xs, ys] = [dots.map((d) => d[0]), dots.map((d) => d[1])]
  const [left, right, top, bottom] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ]
  if (side === 'ar') return [right + 11, top - 8]
  if (side === 'al') return [left - 11, top - 8]
  if (side === 'br') return [right + 11, bottom + 8]
  if (side === 'bl') return [left - 11, bottom + 8]
  const mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2
  if (side === 'l') return [Math.min(...xs) - LABEL_GAP, mid(ys)]
  if (side === 'r') return [Math.max(...xs) + LABEL_GAP, mid(ys)]
  return side === 'a'
    ? [mid(xs), Math.min(...ys) - LABEL_GAP]
    : [mid(xs), Math.max(...ys) + LABEL_GAP]
}
