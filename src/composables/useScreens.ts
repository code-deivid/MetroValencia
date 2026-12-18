import { computed } from 'vue'
import { useRoute, useRouter, type LocationQueryValue } from 'vue-router'
import { useUi } from '@/stores/ui'
import { useExplore } from '@/stores/explore'

/**
 * Phone screens: the network, the planner, the future network, a station and the about page open
 * as full screens over the map. Which one is open lives in the URL (`?panel=`), so the system back
 * button and gesture close it, and closing returns to the same map, camera and selection.
 */
export type Screen = 'network' | 'planner' | 'future' | 'station' | 'about'

const PARAM: Record<Screen, string> = {
  network: 'red',
  planner: 'ruta',
  future: 'futuro',
  station: 'ficha',
  about: 'info',
}
/** Screens that belong to a section of the app; the others open over the current one. */
const HOME: Partial<Record<Screen, 'map' | 'planner' | 'future'>> = {
  network: 'map',
  planner: 'planner',
  future: 'future',
}

export function screenOf(value: LocationQueryValue | LocationQueryValue[] | undefined) {
  const entry = Object.entries(PARAM).find(([, param]) => param === value)
  return entry ? (entry[0] as Screen) : null
}

export function useScreens() {
  const route = useRoute()
  const router = useRouter()
  const ui = useUi()
  const explore = useExplore()

  const screen = computed<Screen | null>(() => {
    if (!ui.compact) return null
    const asked = screenOf(route.query.panel)
    if (!asked) return null
    if (asked === 'station')
      return ui.contextPanel === 'station' && explore.stationId ? asked : null
    if (asked === 'about') return ui.contextPanel === 'about' ? asked : null
    const home = HOME[asked]
    return home && home !== route.name ? null : asked
  })

  /** The query of the page under the screens (the shared itinerary), without `panel`. */
  const pageQuery = () => {
    const rest = { ...route.query }
    delete rest.panel
    return rest
  }

  function open(target: Screen, { replace = false } = {}) {
    const name = HOME[target] ?? route.name ?? 'map'
    // Within the same section the page keeps its query (the planner's stations and time).
    const keep = name === route.name ? pageQuery() : {}
    const to = { name, query: { ...keep, panel: PARAM[target] } }
    return replace ? router.replace(to) : router.push(to)
  }

  /** Back to the map: a real «back» when the map is the previous entry, otherwise a replace. */
  function close(): Promise<void> {
    if (!route.query.panel) return Promise.resolve()
    const target = router.resolve({ name: route.name ?? 'map', query: pageQuery() }).fullPath
    const back = (window.history.state as { back?: string } | null)?.back
    if (back !== target) return router.replace(target).then(() => undefined)
    // `back()` does not say when it has arrived: wait for the navigation it starts.
    return new Promise((resolve) => {
      const stop = router.afterEach(() => {
        stop()
        resolve()
      })
      router.back()
    })
  }

  return { screen, open, close }
}
