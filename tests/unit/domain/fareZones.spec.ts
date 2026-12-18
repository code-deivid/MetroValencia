import { describe, expect, it } from 'vitest'
import layoutFile from '../../../data/manual/schematic.json'
import { buildSchematic, type SchematicLayout } from '@/domain/schematic'
import {
  areasAt,
  areasOf,
  insidePolygon,
  parseFareZone,
  roundedPolygon,
  ZONE_AREAS,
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

  it('tells points inside a polygon, concave ones included', () => {
    const notch: [number, number][] = [
      [0, 0],
      [100, 0],
      [100, 100],
      [50, 100],
      [50, 50],
      [0, 50],
    ]
    expect(insidePolygon([75, 75], notch)).toBe(true)
    expect(insidePolygon([25, 75], notch)).toBe(false)
    expect(insidePolygon([25, 25], notch)).toBe(true)
  })

  it('rounds every corner of an area and closes it', () => {
    const d = roundedPolygon([
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ])
    expect(d).toMatch(/^M.*Z$/)
    expect(d.match(/Q/g)).toHaveLength(4)
  })
})

describe('fare zone areas on the plan', () => {
  const plan = buildSchematic(layoutFile as unknown as SchematicLayout, network)
  const layer = zoneLayer(plan)

  it('draws three areas (A, B and +): the overlap is where A and B meet, not a fourth', () => {
    expect(layer.areas.map((a) => a.zone)).toEqual(['A', 'B', 'plus'])
    expect([...ZONE_AREAS]).not.toContain('AB')
    for (const area of layer.areas) expect(area.d).toMatch(/^M.*Z$/)
  })

  it('puts every station, every dot of it, in exactly the areas of its zone', () => {
    const wrong: string[] = []
    for (const mark of plan.marks) {
      const zone = zoneOf(mark.station)!
      const expected = areasOf(zone)
      const points = [plan.stationAt.get(mark.station)!, ...mark.groups.flat().map((d) => d.at)]
      for (const point of points) {
        const found = areasAt(point, plan.zones)
        if (found.join() !== expected.join())
          wrong.push(`${mark.station} (${zone}) at ${point.join()} is in [${found.join()}]`)
      }
    }
    expect(wrong).toEqual([])
  })

  it('keeps every station well inside its areas, not on an edge', () => {
    const near: string[] = []
    const edges = Object.values(plan.zones).flatMap((polygon) =>
      polygon.map((p, i) => [p, polygon[(i + 1) % polygon.length]!] as const),
    )
    const distance = (
      [x, y]: [number, number],
      [a, b]: readonly [[number, number], [number, number]],
    ) => {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)))
      return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy)
    }
    for (const [station, at] of plan.stationAt)
      for (const edge of edges) if (distance(at, edge) < 12) near.push(station)
    expect(near).toEqual([])
  })

  it('writes each letter inside its own area only, in free space', () => {
    expect(new Set(layer.marks.map((m) => m.zone))).toEqual(new Set(ZONE_AREAS))
    for (const { zone, at } of layer.marks) {
      expect(areasAt(at, plan.zones)).toEqual([zone])
      for (const station of plan.stationAt.values())
        expect(Math.hypot(at[0] - station[0], at[1] - station[1])).toBeGreaterThanOrEqual(90)
    }
  })

  it('keeps Aeroport alone in its «+» area', () => {
    const inside = [...plan.stationAt].filter(([, at]) => insidePolygon(at, plan.zones.plus))
    expect(inside.map(([id]) => id)).toEqual([AIRPORT_STATION_ID])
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
