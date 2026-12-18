import { computed, watch } from 'vue'
import { useRoute, useRouter, type LocationQuery, type LocationQueryRaw } from 'vue-router'
import { useExplore } from '@/stores/explore'
import { useNetwork } from '@/stores/network'
import { plannerQuery, readPlannerQuery, one } from '@/domain/plannerLink'

/**
 * The itinerary lives in the planner's URL, so it can be shared (a WhatsApp link) and opened
 * again: `/planificar?de=S70&a=S67&fecha=2026-12-25&hora=10:00&opcion=2`.
 *
 * - **«Salir ahora»** keeps only the stations: whoever opens the link gets the itinerary from
 *   their own present, so `fecha`, `hora` and `opcion` are left out.
 * - **A chosen day and time** keeps them, and the option shown (1 is the recommended one): the
 *   same timetable gives the same itinerary.
 *
 * The URL is written with `replace`, never adding history entries; `panel` (phone screens) is
 * kept. Opening a link with both stations searches straight away. A URL without stations never
 * clears what is on screen.
 */
const sameQuery = (a: Record<string, string>, b: LocationQuery) => {
  const keys = ['de', 'a', 'fecha', 'hora', 'opcion']
  return keys.every((k) => (a[k] ?? null) === one(b[k]))
}

/**
 * Installed once (AppShell) with `sync`; elsewhere only for the link, with `sync: false`.
 */
export function usePlannerUrl({ sync = true } = {}) {
  const route = useRoute()
  const router = useRouter()
  const explore = useExplore()
  const network = useNetwork()

  const wanted = computed(() =>
    plannerQuery({
      origin: explore.origin,
      destination: explore.destination,
      departure: explore.departure,
      option: explore.result?.status === 'ok' ? explore.activeJourney : null,
    }),
  )

  /** Absolute link to the itinerary on screen, for sharing. */
  const shareUrl = computed(
    () =>
      new URL(router.resolve({ name: 'planner', query: wanted.value }).href, window.location.origin)
        .href,
  )
  if (!sync) return { shareUrl }

  // A link opened (or edited by hand): take what it asks for, once the network is there.
  let pending: ReturnType<typeof readPlannerQuery> = null
  watch(
    () => [route.name, route.query] as const,
    ([name, query]) => {
      if (name !== 'planner' || sameQuery(wanted.value, query)) return
      pending = readPlannerQuery(query)
      void openPending()
    },
    { immediate: true },
  )
  watch(
    () => network.data,
    () => void openPending(),
  )

  async function openPending() {
    const link = pending
    if (!link || !network.data) return
    pending = null
    explore.applyShared(link.from, link.to, link.departure)
    const result = await explore.search()
    if (result?.status === 'ok' && link.option < result.journeys.length)
      explore.chooseJourney(link.option)
  }

  // The state on screen, written back (keeping the phone's `panel`).
  watch([wanted, () => route.fullPath], ([query]) => {
    if (route.name !== 'planner' || pending || sameQuery(query, route.query)) return
    const next: LocationQueryRaw = { ...query }
    if (route.query.panel) next.panel = route.query.panel
    void router.replace({ name: 'planner', query: next })
  })

  return { shareUrl }
}
