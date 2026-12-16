// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  buildRender,
  pointAt,
  substring,
  type RenderInput,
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

const piecesOf = (out: ReturnType<typeof buildRender>, line: string) =>
  out.pieces.filter((p) => p.line === line)

describe('buildRender', () => {
  it('draws shared track once: both lines on the same track of the double track', () => {
    const out = buildRender(input())
    // Solo se usa T1 en el tronco (la vía T2 del sentido contrario no se dibuja).
    const trunk = out.pieces.filter((p) => meters(p.coords[0]!, at(0, 0)) < 1)
    expect(new Set(trunk.map((p) => p.line))).toEqual(new Set(['LA', 'LB']))
    expect(out.pieces.some((p) => p.coords.some((c) => meters(c, at(500, 4)) < 0.5))).toBe(false)
    expect(out.stats.sharedChains).toBe(1)
  })

  it('puts the line that turns left on the left lane (Git-graph order)', () => {
    const out = buildRender(input())
    // El tronco va hacia el este: izquierda = desplazamiento negativo.
    const start = (line: string) =>
      piecesOf(out, line).find((p) => meters(p.coords[0]!, at(0, 0)) < 1)!.offset
    expect(start('LA')).toBe(-0.5)
    expect(start('LB')).toBe(0.5)
    expect(out.stats.laneConflicts).toBe(0)
  })

  it('shifts lanes gradually across the junction instead of jumping', () => {
    const out = buildRender(input())
    const a = piecesOf(out, 'LA')
    const offsets = a.map((p) => p.offset)
    // De -0,5 en el tronco a 0 en el ramal, con escalones intermedios.
    expect(offsets).toContain(-0.5)
    expect(offsets).toContain(0)
    expect(offsets.filter((o) => o > -0.5 && o < 0).length).toBeGreaterThan(2)
    // Las piezas cubren el recorrido sin huecos: la longitud total es la de la vía.
    const total = a.reduce((s, p) => s + lineLength(p.coords), 0)
    expect(total).toBeCloseTo(1000 + lineLength(input().segments.get('TA')!.coords), -1)
  })

  it('keeps tunnel and surface pieces apart', () => {
    const out = buildRender(input())
    expect(piecesOf(out, 'LA').some((p) => p.tunnel)).toBe(true)
    expect(piecesOf(out, 'LA').some((p) => !p.tunnel)).toBe(true)
  })

  it('builds a capsule across the lanes of the lines that stop', () => {
    const out = buildRender(input())
    const node = (s: string) => out.nodes.find((n) => n.station === s)!
    expect(node('S1')).toMatchObject({ lines: ['LA', 'LB'], span: 1, center: 0, primary: true })
    expect(node('S3')).toMatchObject({ lines: ['LA'], span: 0 })
    // Cápsula perpendicular a la vía: rumbo del tronco hacia el este.
    expect(node('S1').bearing).toBeCloseTo(90, 0)
    expect(out.nodes.every((n) => n.passing.length === 0)).toBe(true)
  })

  it('separates a parallel track of other lines as one bundle', () => {
    const out = buildRender(input(true))
    const mid = (line: string) =>
      piecesOf(out, line).find((p) => p.coords.some((c) => Math.abs(c[0] - at(500, 0)[0]) < 1e-4))!
        .offset
    // C (al norte, izquierda) se aparta un carril entero; el tronco medio carril hacia el sur.
    expect(mid('LC')).toBe(-1)
    expect(mid('LA')).toBe(0)
    expect(mid('LB')).toBe(1)
    expect(out.stats.parallelChains).toBe(2)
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
