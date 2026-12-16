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

  it.skipIf(!existsSync(BASELINE))('no presenta regresiones respecto a la línea base', () => {
    const base = JSON.parse(readFileSync(BASELINE, 'utf8')) as Baseline
    expect(compareBaseline(makeBaseline(out), base).errors).toEqual([])
  })
})
