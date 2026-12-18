<script setup lang="ts">
import { computed, markRaw, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import layoutFile from '../../../data/manual/schematic.json'
import { useI18n } from '@/i18n'
import { buildSchematic, type Point, type SchematicLayout } from '@/domain/schematic'
import { planRoute } from '@/domain/schematicRoute'
import type { Padding } from '@/map/camera'
import { lineStations } from '@/composables/useMapSync'
import { usePick } from '@/composables/usePick'
import { useExplore, type CameraTarget } from '@/stores/explore'
import { useNetwork } from '@/stores/network'
import { usePreferences } from '@/stores/preferences'
import { useUi } from '@/stores/ui'
import SchematicPlan from './SchematicPlan.vue'
import PlanControls from './PlanControls.vue'
import PlanZones from './PlanZones.vue'
import {
  between,
  centreOf,
  centreOn,
  clampView,
  easeOutExpo,
  fitView,
  inflate,
  scaleLimits,
  union,
  visibleArea,
  zoomAt,
  type Box,
  type Frame,
  type View,
} from './viewport'

/**
 * The plan as a map-like surface: one SVG whose drawing moves under a single transform (pan, wheel
 * and pinch zoom, keyboard), framed by the same requests as the geographic map (stores/explore).
 * It reads and writes the shared state only: selection, itinerary and planner are the app's, and
 * the schematic coordinates only draw what the planner computed. See docs/ARCHITECTURE.md §8 quinquies.
 */
const props = defineProps<{ padding: Padding; compact: boolean; active: boolean }>()

const { t } = useI18n()
const network = useNetwork()
const explore = useExplore()
const ui = useUi()
const prefs = usePreferences()
const pick = usePick()

const layout = layoutFile as unknown as SchematicLayout
const plan = computed(() => (network.data ? markRaw(buildSchematic(layout, network.data)) : null))

const route = computed(() => {
  const data = network.data
  if (!plan.value || !data || !explore.plannerOpen || !explore.journey) return null
  try {
    return markRaw(planRoute(explore.journey, plan.value, data))
  } catch (error) {
    // The schematic tests draw every published service; reaching this means new data.
    if (import.meta.env.DEV) console.warn('[plan route]', error)
    return null
  }
})
const lineId = computed(() => (route.value ? null : explore.lineId))
const stationId = computed(() => (ui.contextPanel === 'station' ? explore.stationId : null))
const animate = computed(() => props.active && !prefs.reducedMotion)

const root = ref<HTMLElement | null>(null)
const svg = ref<SVGSVGElement | null>(null)
const camera = ref<SVGGElement | null>(null)

// Camera ----------------------------------------------------------------------------------------

/** Room for the view switch above and the controls on the right, beyond the panels. */
const chrome = computed<Padding>(() => ({
  top: props.padding.top + (props.compact ? 8 : 56),
  right: props.padding.right + (props.compact ? 0 : 64),
  bottom: props.padding.bottom + 8,
  left: props.padding.left + 8,
}))

let view: View = { k: 0.4, x: 0, y: 0 }
let frame: Frame = { width: 1, height: 1, padding: chrome.value }
let content: Box | null = null
/**
 * The last programmed framing, as a function of the space available: when a panel or the sheet
 * opens during or after the move (the card does, right after a selection), it is run again with
 * the new space instead of being cancelled. Null once the user moves the plan.
 */
let intent: (() => View) | null = null
let tween = 0
let opened = false
let waiting: { target: CameraTarget } | null = null

const zoomTier = ref<'far' | 'near'>('near')
const limitsHit = ref({ min: false, max: false })

function measure(): Frame {
  const el = root.value
  return { width: el?.clientWidth ?? 1, height: el?.clientHeight ?? 1, padding: chrome.value }
}

function contentBox(): Box | null {
  const g = camera.value?.firstElementChild as SVGGraphicsElement | null
  if (!g) return null
  const b = g.getBBox()
  return b.width ? { x: b.x, y: b.y, width: b.width, height: b.height } : null
}

const limits = () => (content ? scaleLimits(content, frame) : { min: 0.05, max: 3 })

function apply() {
  camera.value?.setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.k})`)
  // The route preview's marker keeps a readable size when the plan is zoomed out.
  camera.value?.style.setProperty('--plan-k', String(view.k))
  // Below ~6 px the ordinary names are noise: only termini, interchanges and the itinerary's stay.
  const tier = view.k * 16.5 < 6.5 ? 'far' : 'near'
  if (tier !== zoomTier.value) zoomTier.value = tier
  const { min, max } = limits()
  const hit = { min: view.k <= min * 1.001, max: view.k >= max * 0.999 }
  if (hit.min !== limitsHit.value.min || hit.max !== limitsHit.value.max) limitsHit.value = hit
}

function settle(next: View): View {
  return content ? clampView(next, content, frame, limits()) : next
}

function stopTween() {
  cancelAnimationFrame(tween)
  tween = 0
}

/** Moves the camera, animated unless motion is reduced, the move is instant or the plan hidden. */
function flyTo(target: View, duration = 750) {
  stopTween()
  const to = settle(target)
  if (prefs.reducedMotion || duration <= 0 || !props.active) {
    view = to
    apply()
    return
  }
  const from = { ...view }
  const started = performance.now()
  const step = (now: number) => {
    const t = Math.min(1, (now - started) / duration)
    view = between(from, to, easeOutExpo(t), frame)
    apply()
    tween = t < 1 ? requestAnimationFrame(step) : 0
  }
  tween = requestAnimationFrame(step)
}

function frameBox(box: Box | null, { duration = 750, maxScale = 1.6 } = {}) {
  if (!box) return
  intent = () => fitView(box, frame, maxScale)
  flyTo(intent(), duration)
}

function fitAll(duration = 750) {
  if (content) frameBox(content, { duration, maxScale: Infinity })
}

/** The union of the drawn boxes of some elements of the plan: strokes, symbols and names. */
function boxOf(selectors: string[], pad = 12): Box | null {
  const g = camera.value
  if (!g || !selectors.length) return null
  const boxes = [...g.querySelectorAll<SVGGraphicsElement>(selectors.join(','))].map((el) => {
    const b = el.getBBox()
    return { x: b.x, y: b.y, width: b.width, height: b.height }
  })
  const box = union(boxes)
  return box ? inflate(box, pad) : null
}

const nameSelectors = (stations: string[]) =>
  stations.map((s) => `.names [data-station="${s}"], .marks [data-station="${s}"]`)

function lineBox(id: string): Box | null {
  const data = network.data
  if (!data) return null
  return boxOf([`.lines [data-line="${id}"] .stroke`, ...nameSelectors(lineStations(data, id))])
}

/** A short itinerary is framed with its surroundings, not blown up to fill the screen. */
const JOURNEY_SCALE = 1.1

function journeyBox(): Box | null {
  if (!route.value) return null
  return boxOf(['.route .casing', '.route .walk-leg', ...nameSelectors(route.value.stations)])
}

function stageBox(leg: number): Box | null {
  const journeyLeg = explore.journey?.legs[leg]
  if (!journeyLeg) return null
  return boxOf([`.route [data-leg="${leg}"]`, ...nameSelectors([journeyLeg.from, journeyLeg.to])])
}

function frameStation(id: string, duration = 750) {
  const at = plan.value?.stationAt.get(id)
  if (!at) return
  const k = Math.max(view.k, 1.15)
  intent = () => centreOn(at, k, frame)
  flyTo(intent(), duration)
}

function handle(request: { target: CameraTarget }, duration = 750) {
  const target = request.target
  if (target.kind === 'station') frameStation(target.id, duration)
  else if (target.kind === 'line') frameBox(lineBox(target.id), { duration, maxScale: 1.4 })
  // One stage of the route preview: its leg and the stations at both ends.
  else if (target.kind === 'stage') frameBox(stageBox(target.leg), { duration, maxScale: 1.6 })
  // The itinerary is drawn on the next render.
  else void nextTick(() => frameBox(journeyBox(), { duration, maxScale: JOURNEY_SCALE }))
}

/** Frames whatever is selected now: the itinerary, then the line, then the station. */
function frameSelection(duration = 750) {
  if (route.value) frameBox(journeyBox(), { duration, maxScale: JOURNEY_SCALE })
  else if (lineId.value) frameBox(lineBox(lineId.value), { duration, maxScale: 1.4 })
  else if (stationId.value) frameStation(stationId.value, duration)
}
const canFrame = computed(() => !!(route.value || lineId.value || stationId.value))

// Starting view ----------------------------------------------------------------------------------

/**
 * The heart of the network: stations within CORE_KM (3.5 km) of Xàtiva (the city centre), by their real
 * position. Measured, not hand-placed, so it follows the data.
 */
const CORE_KM = 3.5
const CENTRE_STATION = 'S71'
const coreStations = computed(() => {
  const data = network.data
  const centre = data?.stations.get(CENTRE_STATION)?.position
  if (!data || !centre) return []
  const km = ([lon, lat]: [number, number]) =>
    6371 *
    Math.hypot(
      ((lat - centre[1]) * Math.PI) / 180,
      ((lon - centre[0]) * Math.PI * Math.cos((centre[1] * Math.PI) / 180)) / 180,
    )
  return [...data.stations.values()].filter((s) => km(s.position) <= CORE_KM).map((s) => s.id)
})

/** Names stay readable: at least ~12 px on a phone, ~11 px with a mouse. */
const legibleScale = () => (props.compact ? 0.74 : 0.66)

/**
 * Starting view: Valencia and its main network, framed if that keeps the names readable; on a
 * narrow screen, the centre at a readable size (the rest is a drag or «whole network» away).
 */
function homeView(): View | null {
  // From the symbols, with room for the names beside them: the same box at any zoom (names come
  // and go with the zoom, so measuring them would move the starting view).
  const points = coreStations.value.flatMap((id) => {
    const at = plan.value?.stationAt.get(id)
    return at ? [at] : []
  })
  const box = union(points.map(([x, y]) => ({ x: x - 90, y: y - 28, width: 180, height: 56 })))
  if (!box) return null
  const fit = fitView(box, frame, 1.2)
  if (fit.k >= legibleScale()) return fit
  return centreOn([box.x + box.width / 2, box.y + box.height / 2], legibleScale(), frame)
}

function goHome(duration = 750) {
  if (!homeView()) return fitAll(duration)
  intent = () => homeView() ?? view
  flyTo(intent(), duration)
}

/** First time on screen: the itinerary, the line or the station if there is one; else the start. */
function open() {
  frame = measure()
  content = contentBox()
  if (!content) return
  opened = true
  waiting = null
  if (route.value || lineId.value || stationId.value) frameSelection(0)
  else goHome(0)
}

watch(
  () => explore.camera,
  (request) => {
    if (!request) return
    if (!props.active || !opened) waiting = request
    else handle(request)
  },
)

watch(
  [() => props.active, plan],
  async ([active]) => {
    if (!active || !plan.value) return
    await nextTick()
    if (!opened) return open()
    frame = measure()
    if (waiting) {
      const request = waiting
      waiting = null
      handle(request, 0)
    } else if (route.value) {
      // Back from the map with an itinerary: it is what the user is looking at, so frame it.
      frameBox(journeyBox(), { duration: 0, maxScale: JOURNEY_SCALE })
    }
  },
  { immediate: true },
)

/** The space changed (panels, sheet, window): frame again, or keep the point in the middle. */
function reframe(duration: number) {
  if (!opened || !props.active) return
  const before = frame
  frame = measure()
  if (intent) flyTo(intent(), duration)
  else flyTo(centreOn(centreOf(view, before), view.k, frame), duration)
}

watch(chrome, () => reframe(280), { deep: true })

let observer: ResizeObserver | undefined

// Pointer: drag, pinch, tap -----------------------------------------------------------------------

const pointers = new Map<number, { x: number; y: number }>()
let gesture: { x: number; y: number; moved: boolean; target: Element | null } | null = null
let pinch: { distance: number; mid: [number, number]; view: View } | null = null

const local = (event: { clientX: number; clientY: number }): [number, number] => {
  const rect = root.value?.getBoundingClientRect()
  return [event.clientX - (rect?.left ?? 0), event.clientY - (rect?.top ?? 0)]
}

function pinchState(): { distance: number; mid: [number, number] } {
  const [a, b] = [...pointers.values()]
  if (!a || !b) return { distance: 1, mid: [0, 0] }
  return {
    distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    mid: [(a.x + b.x) / 2, (a.y + b.y) / 2],
  }
}

function onPointerDown(event: PointerEvent) {
  if (event.pointerType === 'mouse' && event.button !== 0) return
  stopTween()
  const [x, y] = local(event)
  pointers.set(event.pointerId, { x, y })
  try {
    // Keeps the drag when the pointer leaves the plan; refused for pointers the browser does not
    // track, which must not stop the gesture.
    svg.value?.setPointerCapture(event.pointerId)
  } catch {
    /* not capturable */
  }
  if (pointers.size === 1) {
    gesture = { x, y, moved: false, target: event.target as Element }
  } else if (pointers.size === 2) {
    // Two fingers are never a tap.
    if (gesture) gesture.moved = true
    pinch = { ...pinchState(), view: { ...view } }
  }
}

function onPointerMove(event: PointerEvent) {
  const previous = pointers.get(event.pointerId)
  if (!previous) return
  const [x, y] = local(event)
  pointers.set(event.pointerId, { x, y })
  if (pointers.size === 1 && gesture) {
    const slop = event.pointerType === 'mouse' ? 5 : 10
    if (!gesture.moved && Math.hypot(x - gesture.x, y - gesture.y) < slop) return
    if (!gesture.moved) {
      gesture.moved = true
      // The whole drag from where it started, so the slop is not lost.
      ;[previous.x, previous.y] = [gesture.x, gesture.y]
    }
    intent = null
    view = settle({ k: view.k, x: view.x + x - previous.x, y: view.y + y - previous.y })
    apply()
  } else if (pointers.size === 2 && pinch) {
    const now = pinchState()
    const zoomed = zoomAt(pinch.view, now.distance / pinch.distance, pinch.mid, limits())
    intent = null
    view = settle({
      k: zoomed.k,
      x: zoomed.x + now.mid[0] - pinch.mid[0],
      y: zoomed.y + now.mid[1] - pinch.mid[1],
    })
    apply()
  }
}

function onPointerUp(event: PointerEvent) {
  if (!pointers.delete(event.pointerId)) return
  if (pointers.size === 1) {
    // One finger left after a pinch: it drags on from where it is.
    pinch = null
    const [rest] = [...pointers.values()]
    if (rest) gesture = { x: rest.x, y: rest.y, moved: true, target: null }
    return
  }
  if (pointers.size > 0) return
  pinch = null
  const tap = gesture && !gesture.moved ? gesture : null
  gesture = null
  if (tap && event.type === 'pointerup') select(tap.target, local(event))
}

/**
 * What a tap means. A station symbol or name answers first; then the station nearest to the tap
 * within a finger's reach (a fixed size on screen at any zoom); then a line; else empty space.
 */
function select(target: Element | null, at: [number, number]) {
  const hit = target?.closest<SVGElement>('[data-station], [data-line]')
  const station = hit?.dataset.station
  if (station) return choose(station)
  const near = nearestStation(at, 20)
  if (near) return choose(near)
  const line = hit?.dataset.line
  if (line) return pick({ kind: 'line', id: line })
  pick({ kind: 'none' })
}

function choose(id: string) {
  tabStation.value = id
  pick({ kind: 'station', id })
}

function nearestStation([sx, sy]: [number, number], radiusPx: number): string | null {
  const p: Point = [(sx - view.x) / view.k, (sy - view.y) / view.k]
  let best: string | null = null
  let bestDistance = radiusPx / view.k
  for (const [id, at] of plan.value?.stationAt ?? []) {
    const d = Math.hypot(at[0] - p[0], at[1] - p[1])
    if (d < bestDistance) [best, bestDistance] = [id, d]
  }
  return best
}

function onWheel(event: WheelEvent) {
  event.preventDefault()
  stopTween()
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? frame.height : 1
  // A trackpad pinch arrives as a wheel with ctrlKey and small deltas.
  const speed = event.ctrlKey ? 0.01 : 0.0022
  const factor = Math.exp(-event.deltaY * unit * speed)
  intent = null
  view = settle(zoomAt(view, factor, local(event), limits()))
  apply()
}

function onDoubleClick(event: MouseEvent) {
  intent = null
  flyTo(zoomAt(view, 2, local(event), limits()), 250)
}

// Keyboard -----------------------------------------------------------------------------------------

/** The station that holds the Tab stop inside the plan. */
const tabStation = ref<string | null>(null)
watch(
  [plan, stationId],
  () => {
    if (stationId.value) tabStation.value = stationId.value
    else tabStation.value ??= plan.value ? 'S71' : null
  },
  { immediate: true },
)

const DIRECTIONS: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
}

/** The nearest station in a direction, favouring those straight ahead. */
function neighbour(from: string, [dx, dy]: [number, number]): string | null {
  const stations = plan.value?.stationAt
  const p = stations?.get(from)
  if (!stations || !p) return null
  let best: string | null = null
  let bestScore = Infinity
  for (const [id, q] of stations) {
    const [vx, vy] = [q[0] - p[0], q[1] - p[1]]
    const along = vx * dx + vy * dy
    if (along <= 1) continue
    const score = along + Math.abs(vx * dy - vy * dx) * 2.5
    if (score < bestScore) [best, bestScore] = [id, score]
  }
  return best
}

/** Brings a station into view when the keyboard reaches it off screen. */
function reveal(id: string) {
  const at = plan.value?.stationAt.get(id)
  if (!at) return
  const area = visibleArea(frame)
  const [sx, sy] = [at[0] * view.k + view.x, at[1] * view.k + view.y]
  const margin = 48
  const inside =
    sx > area.x + margin &&
    sx < area.x + area.width - margin &&
    sy > area.y + margin &&
    sy < area.y + area.height - margin
  if (!inside) {
    intent = null
    flyTo(centreOn(at, view.k, frame), 0)
  }
}

function focusStation(id: string) {
  tabStation.value = id
  reveal(id)
  void nextTick(() =>
    camera.value
      ?.querySelector<SVGElement>(`.marks [data-station="${id}"]`)
      ?.focus({ preventScroll: true }),
  )
}

function zoomBy(direction: 1 | -1, duration = 250) {
  const area = visibleArea(frame)
  intent = null
  flyTo(
    zoomAt(
      view,
      direction > 0 ? 1.6 : 1 / 1.6,
      [area.x + area.width / 2, area.y + area.height / 2],
      limits(),
    ),
    duration,
  )
}

function onKeydown(event: KeyboardEvent) {
  if (event.metaKey || event.ctrlKey || event.altKey) return
  const station = (event.target as Element).closest<SVGElement>('.marks [data-station]')?.dataset
    .station
  const direction = DIRECTIONS[event.key]
  // Keyboard moves are instant: they are repeated, and animation would only slow them down.
  if (event.key === '+' || event.key === '=') zoomBy(1, 0)
  else if (event.key === '-' || event.key === '_') zoomBy(-1, 0)
  else if (event.key === '0') {
    intent = null
    fitAll(0)
  } else if (event.key === 'Home') {
    goHome(0)
  } else if (direction && station) {
    const next = neighbour(station, direction)
    if (next) focusStation(next)
  } else if (direction) {
    intent = null
    view = settle({ k: view.k, x: view.x - direction[0] * 80, y: view.y - direction[1] * 80 })
    apply()
  } else if ((event.key === 'Enter' || event.key === ' ') && station) {
    choose(station)
  } else if (event.key === 'Escape' && station) {
    svg.value?.focus({ preventScroll: true })
    return
  } else return
  event.preventDefault()
}

function onFocusIn(event: FocusEvent) {
  const station = (event.target as Element).closest<SVGElement>('.marks [data-station]')?.dataset
    .station
  if (station) {
    tabStation.value = station
    reveal(station)
  }
}

// Lifecycle -------------------------------------------------------------------------------------

onMounted(() => {
  svg.value?.addEventListener('wheel', onWheel, { passive: false })
  observer = new ResizeObserver(() => reframe(0))
  if (root.value) observer.observe(root.value)
})

onBeforeUnmount(() => {
  stopTween()
  observer?.disconnect()
  svg.value?.removeEventListener('wheel', onWheel)
})

defineExpose({ fitAll, frameSelection, goHome })
</script>

<template>
  <div
    ref="root"
    class="stage-plan"
    :class="{ 'stage-plan--hidden': !active }"
    :data-tier="zoomTier"
    :data-ready="!!plan"
    :inert="!active"
    :aria-hidden="!active || undefined"
  >
    <svg
      id="plan"
      ref="svg"
      class="stage-plan__svg"
      role="group"
      :aria-label="t('plan.regionLabel')"
      aria-roledescription="plano interactivo"
      aria-describedby="plan-hint"
      tabindex="0"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @dblclick="onDoubleClick"
      @keydown="onKeydown"
      @focusin="onFocusIn"
    >
      <g ref="camera">
        <SchematicPlan
          v-if="plan && network.data"
          :network="network.data"
          :plan="plan"
          :line-id="lineId"
          :station-id="stationId"
          :route="route"
          :tab-station="tabStation"
          :animate="animate"
          :zones="prefs.fareZones"
        />
      </g>
    </svg>
    <p id="plan-hint" class="visually-hidden">{{ t('plan.hint') }}</p>

    <p v-if="!plan" class="stage-plan__loading" role="status">{{ t('plan.loading') }}</p>

    <PlanControls
      :compact="compact"
      :can-frame="canFrame"
      :at-min="limitsHit.min"
      :at-max="limitsHit.max"
      @zoom="zoomBy"
      @home="goHome()"
      @fit="fitAll()"
      @frame="frameSelection()"
    />

    <PlanZones v-if="plan" :compact="compact" />

    <p class="stage-plan__note">{{ t('plan.notToScale') }}</p>
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.stage-plan {
  position: absolute;
  inset: 0;
  overflow: clip;
  background: var(--paper);
}

.stage-plan--hidden {
  visibility: hidden;
  pointer-events: none;
}

.stage-plan__svg {
  display: block;
  width: 100%;
  height: 100%;
  // The plan handles every gesture itself: the page never scrolls or zooms under it.
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  cursor: grab;
  outline: none;

  &:active {
    cursor: grabbing;
  }

  &:focus-visible {
    outline: 2px solid var(--focus-ring);
    outline-offset: -4px;
  }
}

// Far out, the ordinary names are below reading size: termini, interchanges and the itinerary stay.
.stage-plan[data-tier='far'] :deep(.name:not(.strong, .selected)) {
  display: none;
}

.stage-plan__loading {
  position: absolute;
  left: calc(var(--inset-left) + (100% - var(--inset-left) - var(--inset-right)) / 2);
  top: 45%;
  transform: translate(-50%, -50%);
  color: var(--ink-2);
  font-size: var(--text-sm);
}

.stage-plan__note {
  position: absolute;
  left: calc(var(--inset-left) + var(--space-3));
  bottom: calc(var(--inset-bottom) + var(--space-2));
  color: var(--ink-3);
  font-size: var(--text-xs);
  pointer-events: none;
  transition: left var(--dur-panel) var(--ease-out);

  @include phone {
    display: none;
  }
}
</style>
