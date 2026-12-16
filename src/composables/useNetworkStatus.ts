import { computed } from 'vue'
import { useI18n } from '@/i18n'
import { useNetwork } from '@/stores/network'

/** Data dates of the loaded network, formatted for the current locale. */
export function useNetworkStatus() {
  const { t, locale } = useI18n()
  const network = useNetwork()

  const format = (iso: string | undefined) => {
    if (!iso) return ''
    const date = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso)
    return new Intl.DateTimeFormat(locale.value, {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
      timeZone: 'Europe/Madrid',
    }).format(date)
  }

  const gtfsDate = computed(() => format(network.data?.manifest.sources.gtfs.napUpdated))
  const osmDate = computed(() => format(network.data?.manifest.sources.osm.dataTimestamp))

  const label = computed(() => {
    if (network.status === 'ready')
      return t('network.dataReady', { gtfs: gtfsDate.value, osm: osmDate.value })
    if (network.status === 'error') return t('network.dataError')
    return t('network.dataLoading')
  })

  return { label, gtfsDate, osmDate, status: computed(() => network.status) }
}
