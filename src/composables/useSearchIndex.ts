import { computed } from 'vue'
import { createSearchIndex, type SearchIndex } from '@/domain/search'
import { useNetwork } from '@/stores/network'

const cache = new WeakMap<object, SearchIndex>()

/** Search index over the loaded network, built once per dataset. */
export function useSearchIndex() {
  const network = useNetwork()
  return computed<SearchIndex | null>(() => {
    const data = network.data
    if (!data) return null
    let index = cache.get(data)
    if (!index) cache.set(data, (index = createSearchIndex(data.stations.values(), data.lines)))
    return index
  })
}
