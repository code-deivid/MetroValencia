// @vitest-environment node
/**
 * Pruebas de integración sobre la red generada por `npm run data:build`. Los datos originales no
 * están en el repositorio (licencia y tamaño); si no hay ninguna construcción local, se omiten.
 */
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  checkOutput,
  compareBaseline,
  latestOutputDir,
  loadOutput,
  makeBaseline,
  variantGeometry,
  type Baseline,
} from '../../../scripts/network/checks.ts'

const dir = latestOutputDir()
const BASELINE = 'data/baseline/network.json'

describe.skipIf(!dir)('red generada (data/build/web)', () => {
  const out = loadOutput(dir!)

  it('pasa todas las comprobaciones de integridad', () => {
    const { errors } = checkOutput(out)
    expect(errors).toEqual([])
  })

  it('contiene las 10 líneas comerciales con la paleta aprobada', () => {
    expect(Object.fromEntries(out.lines.map((l) => [l.id, l.color]))).toEqual({
      L1: '#FEC601',
      L2: '#E60096',
      L3: '#DD052C',
      L4: '#014A99',
      L5: '#008F71',
      L6: '#8884BF',
      L7: '#F28D01',
      L8: '#82CEE6',
      L9: '#B8804F',
      L10: '#B7DD79',
    })
  })

  it('asocia las 143 estaciones y resuelve las 108 variantes sin conectores aproximados', () => {
    expect(out.stations).toHaveLength(143)
    expect(
      Object.values(out.positions).every((p) => p.status === 'matched' || p.status === 'reviewed'),
    ).toBe(true)
    expect(out.variants).toHaveLength(108)
    for (const v of out.variants) expect(variantGeometry(out, v.id).approximate).toBe(0)
  })

  it('aplica las ocho revisiones manuales', () => {
    const reviewed = Object.entries(out.positions)
      .filter(([, p]) => p.status === 'reviewed')
      .map(([id]) => id)
      .sort()
    expect(reviewed).toEqual(['S1', 'S11', 'S16', 'S17', 'S198', 'S20', 'S47', 'S80'])
  })

  it('cada variante es continua y pasa por sus estaciones en orden', () => {
    for (const v of out.variants) expect(variantGeometry(out, v.id).gaps).toEqual([])
  })

  it('las variantes por vía de otra línea no aparecen en la vista general', () => {
    const cross = out.variants.filter((v) => v.role === 'cross-track')
    expect(cross.length).toBeGreaterThan(0)
    expect(cross.every((v) => !v.overview)).toBe(true)
  })

  it('los intercambiadores y estaciones compartidas tienen varias líneas propias', () => {
    const multi = out.stations.filter((s) => s.kind === 'shared' || s.kind === 'interchange')
    expect(multi.every((s) => s.lines.length >= 2)).toBe(true)
    const empalme = out.stations.find((s) => s.name === 'Empalme')!
    expect(empalme.kind).toBe('interchange')
  })

  it('dibuja los carriles sin dientes de sierra (revisión 2.2-R)', () => {
    // Por cadena y línea, el desplazamiento solo cambia de sentido donde la vía lo pide: nunca
    // sube y baja varias veces seguidas en escalones de 0,1 (antes: L5/L7 junto a Alameda).
    const byLane = new Map<string, number[]>()
    for (const f of out.lanes.features) {
      const k = `${f.properties.chain}|${f.properties.line}`
      byLane.set(k, [...(byLane.get(k) ?? []), f.properties.offset])
    }
    const zigzag = [...byLane].filter(([, o]) => {
      const d = o
        .slice(1)
        .map((v, i) => v - o[i]!)
        .filter((x) => Math.abs(x) > 1e-6)
      return d.slice(1).filter((x, i) => x * d[i]! < 0).length > 2
    })
    expect(zigzag.map(([k]) => k)).toEqual([])
  })

  it('une los andenes casi contiguos en una cápsula de vista general (Alameda, Empalme)', () => {
    for (const name of ['Alameda', 'Empalme']) {
      const station = out.stations.find((s) => s.name === name)!
      const nodes = out.renderStations.features.filter(
        (f) => f.properties.kind === 'node' && f.properties.station === station.id,
      )
      const overview = nodes.filter((f) => f.properties.scale === 'overview')
      expect(overview).toHaveLength(1)
      expect(overview[0]!.properties.primary).toBe(true)
      expect(nodes.filter((f) => f.properties.scale === 'detail')).toHaveLength(2)
    }
  })

  it.skipIf(!existsSync(BASELINE))('no presenta regresiones respecto a la línea base', () => {
    const base = JSON.parse(readFileSync(BASELINE, 'utf8')) as Baseline
    expect(compareBaseline(makeBaseline(out), base).errors).toEqual([])
  })
})
