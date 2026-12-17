// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  buildRender,
  pointAt,
  substring,
  type RenderInput,
  type RenderPath,
  type RenderSegment,
} from '../../../scripts/network/render.ts'
import { lineLength, meters, type LonLat } from '../../../scripts/lib/geo.ts'
import { at } from './fixtures'

/**
 * Tronco de doble vía S1–S2 (T1 hacia el este, T2 en paralelo a 4 m) que se abre en S2 en dos
 * ramales de vía única: A gira a la izquierda (norte) hacia S3 y B a la derecha hacia S4.
 * Con `parallel`, la línea C corre por su propia vía 12 m al norte del tronco (S5–S6).
 */
function input(parallel = false): RenderInput {
  const seg = (pts: [number, number][], tunnel = false): RenderSegment => ({
    coords: pts.map(([x, y]) => at(x, y)),
    tunnel,
    mode: 'subway',
  })
  const segments = new Map<string, RenderSegment>([
    [
      'T1',
      seg(
        [
          [0, 0],
          [500, 0],
          [1000, 0],
        ],
        true,
      ),
    ],
    [
      'T2',
      seg([
        [0, 4],
        [500, 4],
        [1000, 4],
      ]),
    ],
    [
      'TA',
      seg([
        [1000, 0],
        [1300, 60],
        [1800, 600],
      ]),
    ],
    [
      'TB',
      seg([
        [1000, 0],
        [1300, -60],
        [1800, -600],
      ]),
    ],
  ])
  const stations: Record<string, LonLat> = {
    S1: at(0, 0),
    S2: at(1000, 0),
    S3: at(1800, 600),
    S4: at(1800, -600),
    S5: at(0, 12),
    S6: at(1000, 12),
  }
  const variants: RenderInput['variants'] = [
    { id: 'A0', line: 'LA', stops: ['S1', 'S2', 'S3'], role: 'full', direction: 0 },
    { id: 'A1', line: 'LA', stops: ['S3', 'S2', 'S1'], role: 'full', direction: 1 },
    { id: 'B0', line: 'LB', stops: ['S1', 'S2', 'S4'], role: 'full', direction: 0 },
    { id: 'B1', line: 'LB', stops: ['S4', 'S2', 'S1'], role: 'full', direction: 1 },
    // Una variante parcial no se dibuja en la vista general.
    { id: 'Bp', line: 'LB', stops: ['S2', 'S4'], role: 'partial', direction: 0 },
  ]
  const paths = new Map<string, string[]>([
    ['A0', ['T1', 'TA']],
    ['A1', ['-TA', '-T2']],
    ['B0', ['T1', 'TB']],
    ['B1', ['-TB', '-T2']],
    ['Bp', ['TB']],
  ])
  const lineOrder = ['LA', 'LB']
  if (parallel) {
    segments.set(
      'TC',
      seg([
        [0, 12],
        [500, 12],
        [1000, 12],
      ]),
    )
    variants.push({ id: 'C0', line: 'LC', stops: ['S5', 'S6'], role: 'full', direction: 0 })
    paths.set('C0', ['TC'])
    lineOrder.push('LC')
  }
  return { segments, paths, variants, lineOrder, stationPoint: (s) => stations[s]! }
}

const pathsOf = (out: ReturnType<typeof buildRender>, line: string) =>
  out.paths.filter((p) => p.line === line)
/** Carril de un recorrido a una distancia de su inicio, hacia el este en el tronco. */
function laneAt(path: RenderPath, metersFromWest: number) {
  const east = path.coords[0]![0] < path.coords.at(-1)![0]
  const d = east ? metersFromWest : path.length - metersFromWest
  const lane = path.lanes.filter(([from]) => from <= d).at(-1)![1]
  return east ? lane : -lane
}

describe('buildRender', () => {
  it('dibuja cada línea como un solo recorrido continuo, de terminal a terminal', () => {
    const out = buildRender(input())
    for (const [line, branch] of [
      ['LA', 'TA'],
      ['LB', 'TB'],
    ] as const) {
      const [path, ...rest] = pathsOf(out, line)
      expect(rest).toEqual([])
      expect(path!.length).toBeCloseTo(1000 + lineLength(input().segments.get(branch)!.coords), -1)
      expect(path!.length).toBeCloseTo(lineLength(path!.coords), 1)
      expect(path!.draw).toEqual([0, path!.length])
      // Sin saltos: ningún hueco entre vértices mayor que los segmentos de origen.
      for (let i = 1; i < path!.coords.length; i++)
        expect(meters(path!.coords[i - 1]!, path!.coords[i]!)).toBeGreaterThan(0)
    }
  })

  it('en vía doble, las líneas que la comparten van por la misma vía', () => {
    const out = buildRender(input())
    const second = out.paths.some((p) => p.coords.some((c) => meters(c, at(500, 4)) < 0.5))
    expect(second).toBe(false)
    expect(out.stats.sharedChains).toBe(1)
  })

  it('pone a la izquierda la línea que gira a la izquierda', () => {
    const out = buildRender(input())
    expect(laneAt(pathsOf(out, 'LA')[0]!, 500)).toBe(-0.5)
    expect(laneAt(pathsOf(out, 'LB')[0]!, 500)).toBe(0.5)
    expect(out.stats.laneConflicts).toBe(0)
  })

  it('cada línea vuelve al eje de su vía al quedarse sola', () => {
    const out = buildRender(input())
    const a = pathsOf(out, 'LA')[0]!
    expect(laneAt(a, 1500)).toBeCloseTo(0)
    // Un único cambio de carril: la transición la suaviza el dibujo, no los datos.
    expect(a.lanes).toHaveLength(2)
  })

  it('anota los túneles sin cortar el recorrido', () => {
    const a = pathsOf(buildRender(input()), 'LA')[0]!
    expect(a.tunnels).toHaveLength(1)
    expect(a.tunnels[0]![1] - a.tunnels[0]![0]).toBeCloseTo(1000, -1)
  })

  it('da un símbolo por estación, con cada línea sobre su recorrido', () => {
    const out = buildRender(input())
    const symbol = (s: string) => out.stations.find((n) => n.station === s)!
    expect(new Set(out.stations.map((s) => s.station)).size).toBe(out.stations.length)
    expect(symbol('S1').groups.map((g) => g.map((x) => x.line).sort())).toEqual([['LA', 'LB']])
    expect(symbol('S3').groups.map((g) => g.map((x) => x.line))).toEqual([['LA']])
    for (const stop of out.stations.flatMap((s) => s.groups.flat())) {
      const path = out.paths.find((p) => p.id === stop.path)!
      expect(path.line).toBe(stop.line)
      expect(stop.at).toBeGreaterThanOrEqual(path.draw[0])
      expect(stop.at).toBeLessThanOrEqual(path.draw[1])
    }
  })

  it('mide la separación con una vía paralela de otras líneas', () => {
    const out = buildRender(input(true))
    // Solo el tramo paralelo (tres carriles en total); los ramales que se separan van aparte.
    const run = (line: string) => {
      const { coords, beside } = pathsOf(out, line)[0]!
      const parallel = beside.filter((r) => r.need === 1.5)
      expect(parallel).toHaveLength(1)
      const { shift, gap } = parallel[0]!
      for (const [, meters] of gap) expect(meters).toBeCloseTo(12, 0)
      // Hacia el sur en positivo: los recorridos pueden ir en cualquier sentido.
      return shift * (coords[0]![0] < coords.at(-1)![0] ? 1 : -1)
    }
    // C se aparta un carril (el haz vecino tiene dos); el tronco, medio carril y todo junto.
    expect([run('LA'), run('LB'), run('LC')]).toEqual([0.5, 0.5, -1])
  })

  it('is deterministic', () => {
    expect(JSON.stringify(buildRender(input(true)))).toBe(JSON.stringify(buildRender(input(true))))
  })
})

describe('polyline helpers', () => {
  const line: LonLat[] = [at(0, 0), at(100, 0), at(100, 100)]
  it('finds points along a polyline', () => {
    expect(meters(pointAt(line, 150), at(100, 50))).toBeLessThan(0.5)
    expect(meters(pointAt(line, 999), at(100, 100))).toBeLessThan(0.1)
  })
  it('cuts substrings that keep inner vertices', () => {
    const sub = substring(line, 50, 150)
    expect(sub).toHaveLength(3)
    expect(lineLength(sub)).toBeCloseTo(100, 0)
  })
})
