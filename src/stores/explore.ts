import { defineStore } from 'pinia'
import { computed, markRaw, ref, shallowRef, watch } from 'vue'
import { loadTrackGeometry, type TrackGeometry } from '@/data/network'
import { loadPlannerData } from '@/data/timetable'
import { INCIDENTS } from '@/data/incidents'
import { planJourneys, type Journey, type PlanResult } from '@/domain/planner'
import { planScheduled, type ScheduleData } from '@/domain/schedulePlanner'
import { instantAt } from '@/domain/serviceTime'
import type { Departure } from '@/domain/plannerLink'
import { previewFrame, previewTimeline, stageClock, type PreviewFrame } from '@/domain/routePreview'
import { router } from '@/router'
import { useNetwork } from './network'
import { useUi } from './ui'
import { usePreferences } from './preferences'

/**
 * What the user is looking at: a station, a line, an itinerary. One source of truth for the map,
 * the search box, the panels and the URL.
 */

export type CameraTarget =
  | { kind: 'station'; id: string }
  | { kind: 'line'; id: string }
  | { kind: 'journey' }
  /** One leg of the itinerary, while the preview goes through it. */
  | { kind: 'stage'; leg: number }

/** The route preview: off, running, or held (paused, finished, or stepped by hand). */
export type PreviewStatus = 'off' | 'playing' | 'paused'

export type TrackStatus = 'idle' | 'loading' | 'ready' | 'error'

/** When to leave: now (at the moment of searching) or at a chosen date and time (Europe/Madrid). */
export type { Departure } from '@/domain/plannerLink'

/** Timetable data of the planner: loaded on the first search. */
export type ScheduleStatus = 'idle' | 'loading' | 'ready' | 'error'

export const useExplore = defineStore('explore', () => {
  const network = useNetwork()
  const ui = useUi()

  const stationId = ref<string | null>(null)
  const lineId = ref<string | null>(null)
  const origin = ref<string | null>(null)
  const destination = ref<string | null>(null)
  const result = shallowRef<PlanResult | null>(null)
  const activeJourney = ref(0)
  const departure = ref<Departure>({ mode: 'now' })
  /** The departure instant the result on screen answers, and whether it was «now». */
  const requestedAt = ref<number | null>(null)
  const requestedMode = ref<Departure['mode']>('now')
  const schedule = shallowRef<ScheduleData | null>(null)
  const scheduleStatus = ref<ScheduleStatus>('idle')
  const searching = ref(false)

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
    if (answered) void search()
  }

  function clearPlan() {
    origin.value = null
    destination.value = null
    result.value = null
  }

  /**
   * A shared itinerary (a link): stations and departure, set as they are, without opening any
   * screen. The caller searches afterwards.
   */
  function applyShared(from: string, to: string, when: Departure) {
    origin.value = from
    destination.value = to
    departure.value = when
    result.value = null
  }

  /** A new departure time puts the answer away, like a new station. */
  function setDeparture(value: Departure) {
    departure.value = value
    result.value = null
  }

  async function ensureSchedule(): Promise<ScheduleData | null> {
    if (schedule.value) return schedule.value
    const data = network.data
    if (!data) return null
    scheduleStatus.value = 'loading'
    try {
      schedule.value = markRaw({ ...(await loadPlannerData(data.baseUrl)), incidents: INCIDENTS })
      scheduleStatus.value = 'ready'
    } catch (error) {
      if (import.meta.env.DEV) console.warn('[schedule]', error)
      scheduleStatus.value = 'error'
    }
    return schedule.value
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

  /**
   * Calculates the itinerary between the two chosen stations, on the scheduled trips at the chosen
   * time, and frames it. Without the timetable file (offline, an error) it falls back to the
   * theoretical itinerary, labelled as such.
   */
  async function search(): Promise<PlanResult | null> {
    activeJourney.value = 0
    const data = network.data
    const [from, to] = [origin.value, destination.value]
    if (!from || !to || !data || specialStop.value) {
      result.value = null
      return null
    }
    searching.value = true
    const timetables = await ensureSchedule()
    searching.value = false
    // The stations changed while the timetables were loading: that search is no longer asked.
    if (from !== origin.value || to !== destination.value) return null
    const at =
      departure.value.mode === 'now'
        ? Date.now()
        : instantAt(departure.value.date, departure.value.time)
    requestedAt.value = timetables ? at : null
    requestedMode.value = departure.value.mode
    result.value = markRaw(
      timetables ? planScheduled(from, to, at, data, timetables) : planJourneys(from, to, data),
    )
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

  // Route preview ------------------------------------------------------------------------------

  // A demonstration of the route, the same on the map and on the plan: never a train position.
  // With reduced motion there is no movement: the preview goes stage by stage, by hand.
  const prefs = usePreferences()
  const previewStatus = ref<PreviewStatus>('off')
  /** Seconds into the preview; changes every frame while it plays (≤ 30 fps). */
  const previewClock = ref(0)
  const timeline = computed(() => (journey.value ? previewTimeline(journey.value) : null))
  const preview = computed<(PreviewFrame & { total: number; stages: number }) | null>(() => {
    const t = timeline.value
    if (previewStatus.value === 'off' || !t) return null
    return { ...previewFrame(t, previewClock.value), total: t.total, stages: t.stages.length }
  })
  const previewStepped = computed(() => prefs.reducedMotion)

  let raf = 0
  let last = 0
  const FRAME_MS = 1000 / 30
  function tick(now: number) {
    raf = requestAnimationFrame(tick)
    if (!last) last = now
    const delta = now - last
    if (delta < FRAME_MS) return
    last = now
    const total = timeline.value?.total ?? 0
    previewClock.value = Math.min(total, previewClock.value + delta / 1000)
    if (previewClock.value >= total) pausePreview()
  }
  function run() {
    cancelAnimationFrame(raf)
    last = 0
    raf = requestAnimationFrame(tick)
  }

  function startPreview() {
    if (!timeline.value) return
    previewClock.value = 0
    if (previewStepped.value) {
      previewStatus.value = 'paused'
      return
    }
    previewStatus.value = 'playing'
    run()
  }
  function pausePreview() {
    cancelAnimationFrame(raf)
    raf = 0
    if (previewStatus.value === 'playing') previewStatus.value = 'paused'
  }
  function resumePreview() {
    const t = timeline.value
    if (!t || previewStepped.value) return
    if (previewClock.value >= t.total) previewClock.value = 0
    previewStatus.value = 'playing'
    run()
  }
  function stopPreview() {
    cancelAnimationFrame(raf)
    raf = 0
    if (previewStatus.value === 'off') return
    previewStatus.value = 'off'
    previewClock.value = 0
    frame({ kind: 'journey' })
  }
  /** Stage by stage (reduced motion, or by hand): `stages` steps is the arrival. */
  function stepPreview(delta: number) {
    const t = timeline.value
    if (!t) return
    pausePreview()
    if (previewStatus.value === 'off') previewStatus.value = 'paused'
    const current = preview.value
    const now = current ? (current.phase === 'done' ? t.stages.length : current.stage) : -1
    const next = Math.max(0, Math.min(t.stages.length, now + delta))
    previewClock.value = next >= t.stages.length ? t.total : stageClock(t, next)
  }

  // The camera follows the stages: each one framed as it starts, the whole route at the end.
  watch(
    () => (preview.value ? `${preview.value.stage}|${preview.value.phase === 'done'}` : null),
    (key) => {
      const p = preview.value
      if (!key || !p) return
      const leg = timeline.value?.stages[p.stage]?.leg
      if (p.phase === 'done') frame({ kind: 'journey' })
      else if (leg !== undefined) frame({ kind: 'stage', leg })
    },
  )
  // Hidden page: held, not skipped. Another itinerary or leaving the planner: over.
  const onVisibility = () => {
    if (document.hidden && previewStatus.value === 'playing') pausePreview()
  }
  document.addEventListener('visibilitychange', onVisibility)
  watch(journey, () => stopPreviewQuietly())
  watch(previewStepped, (stepped) => {
    if (stepped && previewStatus.value === 'playing') pausePreview()
  })
  function stopPreviewQuietly() {
    cancelAnimationFrame(raf)
    raf = 0
    previewStatus.value = 'off'
    previewClock.value = 0
  }

  function chooseJourney(index: number) {
    activeJourney.value = index
    frame({ kind: 'journey' })
  }

  // Leaving the planner puts the itinerary away; coming back shows it again.
  const plannerOpen = computed(() => router.currentRoute.value.name === 'planner')
  watch(plannerOpen, (open) => {
    if (!open) stopPreviewQuietly()
  })

  return {
    stationId,
    lineId,
    origin,
    destination,
    result,
    activeJourney,
    departure,
    requestedAt,
    requestedMode,
    scheduleCalendar: computed(() => schedule.value?.calendar ?? null),
    ensureSchedule,
    scheduleStatus,
    searching,
    setDeparture,
    applyShared,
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
    preview,
    previewStatus,
    previewStepped,
    startPreview,
    pausePreview,
    resumePreview,
    stopPreview,
    stepPreview,
    frame,
    ensureTrack,
  }
})
