import { describe, expect, it } from 'vitest'
import { createSearchIndex, matchScore, normalize } from '@/domain/search'
import { published, publishedNetwork } from './published'

describe('normalize', () => {
  it('ignores case, accents and punctuation', () => {
    expect(normalize('València Sud')).toBe('valencia sud')
    expect(normalize('ÀNGEL  GUIMERÀ')).toBe('angel guimera')
    expect(normalize('Pl. Espanya')).toBe('pl espanya')
    expect(normalize('Paral·lel')).toBe('parallel')
  })
})

describe('matchScore', () => {
  it('ranks exact, prefix, word prefix, all words and substring', () => {
    expect(matchScore('colon', 'colon')).toBe(0)
    expect(matchScore('colon', 'col')).toBe(1)
    expect(matchScore('angel guimera', 'gui')).toBe(2)
    expect(matchScore('facultats manuel broseta', 'broseta fac')).toBe(3)
    expect(matchScore('benimaclet', 'macl')).toBe(4)
    expect(matchScore('benimaclet', 'xyz')).toBeNull()
  })
})

describe.skipIf(!published)('search over the 143 stations', () => {
  const net = publishedNetwork()
  const index = createSearchIndex(net.stations.values(), net.lines)
  const names = (q: string) =>
    index.search(q).flatMap((r) => (r.kind === 'station' ? [r.station.name] : [`#${r.line.id}`]))

  it('finds every station by its full name, first', () => {
    for (const s of net.stations.values()) {
      const first = index.search(s.name)[0]
      expect(first?.kind === 'station' && first.station.id).toBe(s.id)
    }
    expect(net.stations.size).toBe(143)
  })

  it('finds partial names regardless of accents and case', () => {
    expect(names('angel')).toContain('Àngel Guimerà')
    expect(names('VALENCIA SUD')[0]).toBe('València Sud')
    expect(names('marit')).toEqual(expect.arrayContaining(['Marítim']))
    expect(names('lliria')).toContain('Llíria')
  })

  it('finds lines by number', () => {
    expect(names('3')[0]).toBe('#L3')
    expect(names('L10')[0]).toBe('#L10')
    expect(names('linea 5')[0]).toBe('#L5')
  })

  it('returns nothing for no match', () => {
    expect(index.search('zzzz')).toEqual([])
    expect(index.search('   ')).toEqual([])
  })
})
