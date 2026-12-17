// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  checkPlatforms,
  type PlatformAssignment,
  type PlatformRegister,
} from '../../../scripts/network/platforms.ts'

const network = {
  stations: new Set(['A', 'B', 'C']),
  variants: [
    { id: 'abc', line: 'L1', direction: 0, stops: ['A', 'B', 'C'] },
    { id: 'cba', line: 'L1', direction: 1, stops: ['C', 'B', 'A'] },
  ],
}
const entry: PlatformAssignment = {
  station: 'B',
  line: 'L1',
  direction: 0,
  destinations: ['C'],
  variants: null,
  track: '1',
  platform: null,
  status: 'verified',
  source: { type: 'photo', reference: 'foto del panel del andén', date: '2026-12-10' },
  verifiedOn: '2026-12-17',
  notes: null,
  exceptions: [],
}
const check = (...assignments: Partial<PlatformAssignment>[]) =>
  checkPlatforms({ assignments: assignments.map((a) => ({ ...entry, ...a })) }, network)

describe('registro de vías y andenes', () => {
  it('acepta una asignación con fuente y fecha', () => {
    expect(check({})).toEqual([])
  })

  it('exige fuente, fecha y referencias reales', () => {
    expect(check({ source: { ...entry.source, reference: '' } })[0]).toMatch(/fuente/)
    expect(check({ verifiedOn: '' })[0]).toMatch(/fecha/)
    expect(check({ station: 'Z' }).length).toBeGreaterThan(0)
    expect(check({ destinations: ['A'] })[0]).toMatch(/destino/)
    expect(check({ track: ' ' })[0]).toMatch(/sin vía/)
  })

  it('no admite dos vías comprobadas para el mismo servicio', () => {
    expect(check({}, { track: '2' })[0]).toMatch(/dos vías/)
    expect(check({}, { track: '2', status: 'outdated' })).toEqual([])
  })

  it('el registro del proyecto está vacío: no hay ninguna vía comprobada', () => {
    const register = JSON.parse(
      readFileSync('data/manual/platforms.json', 'utf8'),
    ) as PlatformRegister
    expect(register.assignments).toEqual([])
  })
})
