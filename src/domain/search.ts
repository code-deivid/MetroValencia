import type { NetworkLine, NetworkStation } from '@/data/network'

/**
 * Station and line search over the loaded network (no requests). Matching ignores case, accents
 * and punctuation, so «valencia», «València» and «VALENCIA» find the same stations, and «l·l»
 * matches «ll» (Valencian geminate L).
 */

export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/l[·.]l/g, 'll')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

export type SearchResult =
  | { kind: 'station'; station: NetworkStation; score: number }
  | { kind: 'line'; line: NetworkLine; score: number }

export interface SearchIndex {
  search(query: string, limit?: number): SearchResult[]
}

const KIND_ORDER: Record<NetworkStation['kind'], number> = {
  interchange: 0,
  shared: 1,
  'branch-point': 2,
  single: 3,
}

/**
 * Lower is better: exact name, name prefix, word prefix, every query word a word prefix (in any
 * order), substring. Anything else does not match.
 */
export function matchScore(name: string, query: string): number | null {
  if (!query) return null
  if (name === query) return 0
  if (name.startsWith(query)) return 1
  const words = name.split(' ')
  if (words.some((w) => w.startsWith(query))) return 2
  const parts = query.split(' ')
  if (parts.length > 1 && parts.every((p) => words.some((w) => w.startsWith(p)))) return 3
  if (name.includes(query)) return 4
  return null
}

const LINE_QUERY = /^(?:l|linea|linia|line)? ?(\d{1,2})$/

export function createSearchIndex(
  stations: Iterable<NetworkStation>,
  lines: NetworkLine[],
): SearchIndex {
  const entries = [...stations].map((station) => ({ station, key: normalize(station.name) }))
  const collator = new Intl.Collator('es', { sensitivity: 'base' })
  return {
    search(raw, limit = 8) {
      const query = normalize(raw)
      if (!query) return []
      const results: SearchResult[] = []
      const lineRef = LINE_QUERY.exec(query)?.[1]
      if (lineRef) {
        const line = lines.find((l) => l.ref === lineRef)
        if (line) results.push({ kind: 'line', line, score: -1 })
      }
      const stations = entries
        .map(({ station, key }) => ({ station, score: matchScore(key, query) }))
        .filter((r): r is { station: NetworkStation; score: number } => r.score !== null)
        .sort(
          (a, b) =>
            a.score - b.score ||
            KIND_ORDER[a.station.kind] - KIND_ORDER[b.station.kind] ||
            collator.compare(a.station.name, b.station.name),
        )
      for (const r of stations) results.push({ kind: 'station', ...r })
      return results.slice(0, limit)
    },
  }
}
