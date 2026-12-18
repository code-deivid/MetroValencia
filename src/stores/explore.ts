import { defineStore } from 'pinia'
import { computed, markRaw, ref, shallowRef, watch } from 'vue'
import { loadTrackGeometry, type TrackGeometry } from '@/data/network'
import { planJourneys, type Journey, type PlanResult } from '@/domain/planner'
import { router } from '@/router'
import { useNetwork } from './network'
import { useUi } from './ui'

/**
 * What the user is looking at: a station, a line, an itinerary. One source of truth for the map,
 * the search box, the panels and the URL.
 */

export type CameraTarget =
  { kind: 'station'; id: string } | { kind: 'line'; id: string } | { kind: 'journey' }

export type TrackStatus = 'idle' | 'loading' | 'ready' | 'error'

export const useExplore = defineStore('explore', () => {
  const network = useNetwork()
  const ui = useUi()

  const stationId = ref<string | null>(null)
  const lineId = ref<string | null>(null)
  const origin = ref<string | null>(null)
  const destination = ref<string | null>(null)
  const result = shallowRef<PlanResult | null>(null)
  const activeJourney = ref(0)

  /** Track geometry, loaded the first time an itinerary is drawn. */
  const track = shallowRef<TrackGeometry | null>(null)
  const trackStatus = ref<TrackStatus>('idle')

  /** Camera requests: a new object each time, so asking twice for the same target moves again. */
  const camera = shallowRef<{ target: CameraTarget } | null>(null)

  const journey = computed<Journey | null>(() =>
    result.value?.status === 'ok' ? (result.value.journeys[activeJourney.value] ?? null) : null,
  )

  function frame(target: CameraTarget) {
    camera.value = { target }
  }

  // Stations ----------------------------------------------------------------------------------

  function selectStation(id: string, { moveCamera = true } = {}) {
    stationId.value = id
    ui.openContext('station')
    if (moveCamera) frame({ kind: 'station', id })
  }

  function closeStation() {
    stationId.value = null
    if (ui.contextPanel === 'station') ui.closeContext()
  }

  // Lines ---------------------------------------------------------------------------------------

  function selectLine(id: string | null, { moveCamera = true } = {}) {
    lineId.value = id
    if (id && moveCamera) frame({ kind: 'line', id })
  }

  function toggleLine(id: string) {
    selectLine(lineId.value === id ? null : id)
  }

  // Itinerary -----------------------------------------------------------------------------------

  function setOrigin(id: string | null) {
    origin.value = id
    if (id) goToPlanner()
  }

  function setDestination(id: string | null) {
    destination.value = id
    if (id) goToPlanner()
  }

  function swap() {
    ;[origin.value, destination.value] = [destination.value, origin.value]
  }

  function clearPlan() {
    origin.value = null
    destination.value = null
  }

  /**
   * Shows the planner. On the phone it opens as a screen (query `panel`, see useScreens); coming
   * from a station screen it takes that screen's place, so «back» returns to the map.
   */
  function goToPlanner() {
    const current = router.currentRoute.value
    if (ui.compact) {
      if (current.name === 'planner' && current.query.panel === 'ruta') return
      const to = { name: 'planner', query: { panel: 'ruta' } }
      void (current.query.panel === 'ficha' ? router.replace(to) : router.push(to))
      return
    }
    if (current.name !== 'planner') void router.push({ name: 'planner' })
    ui.toggleLeftPanel(true)
  }

  async function ensureTrack(): Promise<void> {
    if (track.value || trackStatus.value === 'loading' || !network.data) return
    trackStatus.value = 'loading'
    try {
      track.value = markRaw(await loadTrackGeometry(network.data.baseUrl))
      trackStatus.value = 'ready'
    } catch (error) {
      if (import.meta.env.DEV) console.warn('[track]', error)
      trackStatus.value = 'error'
    }
  }

  // Recalculated whenever origin or destination changes (a swap included).
  watch([origin, destination, () => network.data], ([from, to, data]) => {
    activeJourney.value = 0
    if (!from || !to || !data) {
      result.value = null
      return
    }
    result.value = markRaw(planJourneys(from, to, data))
    if (result.value.status === 'ok') {
      lineId.value = null
      void ensureTrack()
      frame({ kind: 'journey' })
    }
  })

  function chooseJourney(index: number) {
    activeJourney.value = index
    frame({ kind: 'journey' })
  }

  // Leaving the planner puts the itinerary away; coming back shows it again.
  const plannerOpen = computed(() => router.currentRoute.value.name === 'planner')

  return {
    stationId,
    lineId,
    origin,
    destination,
    result,
    activeJourney,
    journey,
    track,
    trackStatus,
    camera,
    plannerOpen,
    selectStation,
    closeStation,
    selectLine,
    toggleLine,
    setOrigin,
    setDestination,
    swap,
    clearPlan,
    chooseJourney,
    frame,
    ensureTrack,
  }
})
