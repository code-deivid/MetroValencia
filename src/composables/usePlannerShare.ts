import { computed, ref } from 'vue'
import { useI18n } from '@/i18n'
import { useExplore } from '@/stores/explore'
import { useNetwork } from '@/stores/network'
import { clockAt } from '@/domain/serviceTime'
import { usePlannerUrl } from './usePlannerUrl'

/**
 * «Compartir»: the system's share sheet where there is one (WhatsApp and the rest on a phone),
 * the clipboard otherwise. The link is the planner's URL (usePlannerUrl): with «Salir ahora» it
 * carries only the stations; with a chosen day and time, the same itinerary.
 */
export function usePlannerShare(dayFormat: (at: number, o: Intl.DateTimeFormatOptions) => string) {
  const { t } = useI18n()
  const explore = useExplore()
  const network = useNetwork()
  const { shareUrl } = usePlannerUrl({ sync: false })
  const shareState = ref<'idle' | 'copied' | 'failed'>('idle')
  let reset: ReturnType<typeof setTimeout> | undefined

  const shareHint = computed(() =>
    explore.departure.mode === 'now' ? t('planner.shareNow') : t('planner.shareAt'),
  )

  function text() {
    const from = explore.origin ? network.stationName(explore.origin) : ''
    const to = explore.destination ? network.stationName(explore.destination) : ''
    const s = explore.journey?.schedule
    if (explore.departure.mode === 'at' && s)
      return t('planner.shareTextAt', {
        from,
        to,
        day: dayFormat(s.depart, { weekday: 'long', day: 'numeric', month: 'long' }),
        depart: clockAt(s.depart),
        arrive: clockAt(s.arrive),
      })
    return t('planner.shareTextNow', { from, to })
  }

  function settle(state: 'copied' | 'failed') {
    shareState.value = state
    clearTimeout(reset)
    reset = setTimeout(() => (shareState.value = 'idle'), 4000)
  }

  async function share() {
    const url = shareUrl.value
    const data = { title: 'MetroVLC', text: text(), url }
    if (typeof navigator.share === 'function' && navigator.canShare?.(data) !== false) {
      try {
        await navigator.share(data)
        return
      } catch (error) {
        // Closing the sheet is not a failure; anything else falls back to the clipboard.
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(`${data.text} ${url}`)
      settle('copied')
    } catch {
      settle('failed')
    }
  }

  return { share, shareState, shareHint }
}
