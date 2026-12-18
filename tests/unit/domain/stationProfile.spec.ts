import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { StationInfo } from '@/data/stationInfo'
import { LOCALES } from '@/i18n'
import { describeStation } from '@/domain/stationDescription'
import { stationProfile } from '@/domain/stationProfile'
import { published, publishedNetwork } from './published'

const info = JSON.parse(
  readFileSync(join(__dirname, '../../../public/stations/info.json'), 'utf8'),
) as { stations: Record<string, StationInfo> }

describe.runIf(published)('station profiles and descriptions (published data)', () => {
  const network = publishedNetwork()
  const lineRef = (id: string) => network.lines.find((l) => l.id === id)?.ref ?? id
  const profile = (id: string) => stationProfile(id, network, info.stations[id] ?? null)!
  const say = (id: string, locale: (typeof LOCALES)[number] = 'es') =>
    describeStation(stationProfile(id, network, info.stations[id] ?? null, locale)!, locale, {
      lineRef,
    })

  it('covers every station with info, and every station gets two or three sentences in each language', () => {
    expect(Object.keys(info.stations)).toHaveLength(network.stations.size)
    for (const id of network.stations.keys())
      for (const locale of LOCALES) {
        const text = say(id, locale)
        const sentences = text.split(/(?<=\.) /)
        expect(sentences.length, `${id} ${locale}: ${text}`).toBeGreaterThanOrEqual(2)
        expect(sentences.length, `${id} ${locale}: ${text}`).toBeLessThanOrEqual(3)
        expect(text).not.toMatch(/undefined|null|\s\s|\.\./)
      }
  })

  it('says the facts, from their sources', () => {
    // Xàtiva: L3, L5 and L9 underground in València, zone A (GTFS), in Ciutat Vella/Sant Francesc (OSM)
    const xativa = profile('S71')
    expect(xativa.lines).toEqual(['L3', 'L5', 'L9'])
    expect(xativa.interchange).toBe(true)
    expect(xativa.setting).toBe('underground')
    expect(xativa.zone).toBe('A')
    expect(say('S71')).toMatch(
      /^Estación de metro subterránea en el barrio de .+, en València\. Paran las líneas 3, 5 y 9, con transbordo/,
    )
    // Aeroport: the airport by id, zone +, terminus of 3 and 5
    expect(say('S182')).toContain('junto al aeropuerto de Valencia')
    expect(say('S182')).toContain('Es final de las líneas 3 y 5')
    expect(say('S182')).toContain('zona tarifaria +')
    expect(say('S182', 'en')).toContain('next to Valencia Airport')
    // A border station is in both zones
    expect(say('S44')).toContain('a la vez en las zonas tarifarias A y B')
    // Tram stop, Catalan
    expect(say('S92', 'ca-ES-valencia')).toMatch(/^Parada de tramvia/)
    // Occasional lines are not named: Benimaclet is 3, 4, 6 and 9
    expect(say('S67')).toContain('Paran las líneas 3, 4, 6 y 9,')
  })

  it('does not name a municipality where OSM and Wikidata disagree', () => {
    expect(info.stations.S15!.municipality).toBeNull()
    expect(info.stations.S111!.municipality).toBeNull()
    expect(say('S15')).not.toMatch(/ en [A-ZÀ-Ú]/)
  })
})
