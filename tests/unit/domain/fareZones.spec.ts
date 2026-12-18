import { describe, expect, it } from 'vitest'
import layoutFile from '../../../data/manual/schematic.json'
import { buildSchematic, type SchematicLayout } from '@/domain/schematic'
import {
  FARE_ZONES,
  parseFareZone,
  splitHalf,
  zoneLayer,
  zoneMembership,
  type FareZone,
} from '@/domain/fareZones'
import { AIRPORT_STATION_ID, landmarkOf } from '@/domain/landmarks'
import { publishedNetwork } from './published'

const network = publishedNetwork()
const zoneOf = (id: string) => network.stations.get(id)?.zone ?? null
const count = (zone: FareZone) =>
  [...network.stations.values()].filter((s) => s.zone === zone).length

describe('fare zones', () => {
  it('reads the GTFS values and nothing else', () => {
    expect(parseFareZone('A')).toBe('A')
    expect(parseFareZone(' A  B ')).toBe('AB')
    expect(parseFareZone('B')).toBe('B')
    expect(parseFareZone('+')).toBe('plus')
    for (const unknown of ['C', '', null, undefined, 'B+'])
      expect(parseFareZone(unknown)).toBeNull()
  })

  it('an overlap station is in A and in B; «+» is neither (no zone C)', () => {
    expect(zoneMembership('AB')).toEqual({ a: true, b: true, plus: false })
    expect(zoneMembership('plus')).toEqual({ a: false, b: false, plus: true })
  })

  it('gives every published station a zone: 61 A, 57 A·B, 24 B and Aeroport alone in «+»', () => {
    expect([...network.stations.values()].every((s) => s.zone !== null)).toBe(true)
    expect([count('A'), count('AB'), count('B'), count('plus')]).toEqual([61, 57, 24, 1])
    expect(zoneOf(AIRPORT_STATION_ID)).toBe('plus')
  })

  it('matches the official zone map at its borders (FGV-01/2026)', () => {
    const named = (name: string) =>
      zoneOf([...network.stations.values()].find((s) => s.name === name)!.id)
    expect(named('Masies')).toBe('AB')
    expect(named('Horta Vella')).toBe('B')
    expect(named('Espioca')).toBe('AB')
    expect(named('Font Almaguer')).toBe('B')
    expect(named('La Vallesa')).toBe('AB')
    expect(named('Entrepins')).toBe('B')
    expect(named('La Presa')).toBe('AB')
    expect(named('València la Vella')).toBe('B')
    expect(named('Xàtiva')).toBe('A')
    expect(named('Rafelbunyol')).toBe('AB')
  })

  it('splits a stretch at half its length', () => {
    const [a, b] = splitHalf([
      [0, 0],
      [10, 0],
      [10, 10],
    ])
    expect(a.at(-1)).toEqual([10, 0])
    expect(b[0]).toEqual([10, 0])
    expect(b.at(-1)).toEqual([10, 10])
  })

  it('draws a band per zone on the plan, and letters clear of track, symbols and names', () => {
    const plan = buildSchematic(layoutFile as unknown as SchematicLayout, network)
    const layer = zoneLayer(plan, network, zoneOf)
    expect(layer.bands.map((b) => b.zone)).toEqual([...FARE_ZONES])
    for (const band of layer.bands) expect(band.d).toMatch(/^M/)
    expect(new Set(layer.markers.map((m) => m.zone))).toEqual(new Set(FARE_ZONES))
    for (const { at } of layer.markers)
      for (const station of plan.stationAt.values())
        expect(Math.hypot(at[0] - station[0], at[1] - station[1])).toBeGreaterThanOrEqual(34)
  })
})

describe('landmarks', () => {
  it('marks Aeroport by its id, keeping its official name', () => {
    expect(network.stations.get(AIRPORT_STATION_ID)?.name).toBe('Aeroport')
    expect(landmarkOf(AIRPORT_STATION_ID)).toBe('airport')
    const others = [...network.stations.keys()].filter((id) => landmarkOf(id))
    expect(others).toEqual([AIRPORT_STATION_ID])
  })
})
