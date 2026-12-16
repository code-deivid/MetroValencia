import { defineStore } from 'pinia'
import { computed, markRaw, ref, shallowRef } from 'vue'
import { loadNetwork, type NetworkData, type NetworkLine } from '@/data/network'

export type NetworkStatus = 'idle' | 'loading' | 'ready' | 'error'

/** Loaded network data. The data itself is frozen and never made deeply reactive. */
export const useNetwork = defineStore('network', () => {
  const status = ref<NetworkStatus>('idle')
  const data = shallowRef<NetworkData | null>(null)
  let pending: Promise<void> | null = null

  function load(): Promise<void> {
    if (status.value === 'ready') return Promise.resolve()
    if (pending) return pending
    status.value = 'loading'
    pending = loadNetwork()
      .then((network) => {
        data.value = markRaw(network)
        status.value = 'ready'
      })
      .catch((error: unknown) => {
        if (import.meta.env.DEV) console.warn('[network]', error)
        status.value = 'error'
      })
      .finally(() => (pending = null))
    return pending
  }

  const lines = computed<NetworkLine[]>(() => data.value?.lines ?? [])

  function stationName(id: string): string {
    return data.value?.stations.get(id)?.name ?? id
  }

  return { status, data, lines, load, stationName }
})
