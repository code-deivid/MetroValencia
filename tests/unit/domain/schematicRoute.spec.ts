import { describe, expect, it } from 'vitest'
import layoutFile from '../../../data/manual/schematic.json'
import { buildSchematic, type SchematicLayout } from '@/domain/schematic'
import { planJourneys, type Journey } from '@/domain/planner'
import { planRoute } from '@/domain/schematicRoute'
import { publishedNetwork } from './published'

const network = publishedNetwork()
const plan = buildSchematic(layoutFile as unknown as SchematicLayout, network)
const id = (name: string) => [...network.stations.values()].find((s) => s.name === name)!.id

function journeys(from: string, to: string): Journey[] {
  const result = planJourneys(id(from), id(to), network)
  if (result.status !== 'ok') throw new Error(`${from} → ${to}: ${result.status}`)
  return result.journeys
}

describe('itineraries on the plan', () => {
  it('draws Colón → Benimaclet from origin to destination', () => {
    const [journey] = journeys('Colón', 'Benimaclet')
    const route = planRoute(journey!, plan, network)
    expect(route.stops[0]).toMatchObject({ station: id('Colón'), kind: 'origin' })
    expect(route.stops.at(-1)).toMatchObject({ station: id('Benimaclet'), kind: 'destination' })
    expect(route.legs.every((l) => l.d.startsWith('M'))).toBe(true)
  })

  it('reverses with the journey: same stations, the other way round', () => {
    const there = planRoute(journeys('Colón', 'Benimaclet')[0]!, plan, network)
    const back = planRoute(journeys('Benimaclet', 'Colón')[0]!, plan, network)
    expect(back.stations).toEqual([...there.stations].reverse())
    expect(back.stops[0]!.at).not.toEqual(there.stops[0]!.at)
  })

  it('keeps each line colour across transfers (Paterna → Aeroport)', () => {
    const route = planRoute(journeys('Paterna', 'Aeroport')[0]!, plan, network)
    const rides = route.legs.filter((l) => l.kind === 'ride')
    expect(rides.length).toBeGreaterThan(1)
    for (const ride of rides)
      expect(ride.color).toBe(network.lines.find((l) => l.id === ride.line)!.color)
    expect(route.stops.filter((s) => s.kind === 'transfer').length).toBe(rides.length - 1)
  })

  it('draws the walk of a journey that needs one (Colón → Natzaret)', () => {
    const all = journeys('Colón', 'Natzaret')
    const walking = all.find((j) => j.legs.some((l) => l.kind === 'walk'))!
    const route = planRoute(walking, plan, network)
    const walk = route.legs.find((l) => l.kind === 'walk')!
    expect(walk.kind === 'walk' && walk.minutes).toBeGreaterThan(0)
    expect(route.walks).toHaveLength(1)
  })

  it('draws every journey the planner offers between a sample of stations', () => {
    const names = ['Llíria', 'Castelló', 'Rafelbunyol', 'Aeroport', 'Natzaret', 'Neptú', 'Bétera']
    const ends = names
      .flatMap((from) => names.filter((to) => to !== from).map((to) => [from, to] as const))
      .flatMap(([from, to]) => journeys(from, to))
      .map((journey) => planRoute(journey, plan, network).stops)
      .map((stops) => `${stops[0]!.kind}-${stops.at(-1)!.kind}`)
    expect(ends.length).toBeGreaterThan(42)
    expect(new Set(ends)).toEqual(new Set(['origin-destination']))
  })
})
