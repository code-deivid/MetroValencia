import { defineStore } from 'pinia'
import { computed, markRaw, ref, shallowRef } from 'vue'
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

  // The itinerary is calculated when asked («Buscar trayecto»), not on every change of a field: a
  // result on screen always answers the two stations shown. Changing either puts it away.

  function setOrigin(id: string | null) {
    if (id !== origin.value) result.value = null
    origin.value = id
    if (id) goToPlanner()
  }

  function setDestination(id: string | null) {
    if (id !== destination.value) result.value = null
    destination.value = id
    if (id) goToPlanner()
  }

  /** Swapping an answered pair answers the reverse journey straight away. */
  function swap() {
    const answered = result.value !== null
    ;[origin.value, destination.value] = [destination.value, origin.value]
    result.value = null
    if (answered) search()
  }

  function clearPlan() {
    origin.value = null
    destination.value = null
    result.value = null
  }

  /**
   * A chosen station with a special service only (Fira València), while no special service is
   * confirmed: it is never part of an ordinary itinerary, so the planner explains instead.
   */
  const specialStop = computed(() => {
    const data = network.data
    if (!data) return null
    return (
      [origin.value, destination.value]
        .map((id) => (id ? data.stations.get(id) : undefined))
        .find((s) => s?.special && !s.special.schedule) ?? null
    )
  })

  /** Why «Buscar trayecto» cannot run yet; null when it can. */
  const searchBlocker = computed<'stations' | 'same' | 'loading' | 'special' | null>(() => {
    if (specialStop.value) return 'special'
    if (!origin.value || !destination.value) return 'stations'
    if (origin.value === destination.value) return 'same'
    if (!network.data) return 'loading'
    return null
  })

  /** Calculates the itinerary between the two chosen stations and frames it. */
  function search(): PlanResult | null {
    activeJourney.value = 0
    const data = network.data
    if (!origin.value || !destination.value || !data || specialStop.value) {
      result.value = null
      return null
    }
    result.value = markRaw(planJourneys(origin.value, destination.value, data))
    if (result.value.status === 'ok') {
      lineId.value = null
      void ensureTrack()
      frame({ kind: 'journey' })
    }
    return result.value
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
    search,
    searchBlocker,
    specialStop,
    chooseJourney,
    frame,
    ensureTrack,
  }
})
