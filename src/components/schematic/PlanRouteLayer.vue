<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { LANE_WIDTH } from '@/domain/schematic'
import type { PlanRideLeg, PlanRoute } from '@/domain/schematicRoute'
import { useExplore } from '@/stores/explore'
import { usePreviewCaption } from '@/composables/usePreviewCaption'

/**
 * An itinerary on the plan: each ride in its line's colour over a paper casing, the walks in
 * neutral dashes, and its stations. Direction marks («›») flow along each ride, as on the map:
 *
 * - Positions are sampled once per itinerary from the drawn paths (so they follow every curve);
 *   per frame only the marks' transforms change. No re-render, no layout.
 * - The loop runs only while `animate` holds (the plan is the view on screen, motion allowed) and
 *   the page is visible, capped at 30 fps. Otherwise the marks stay still, still showing direction.
 * - The walks' dashes advance with a CSS animation, slower than the trains, paused the same way.
 *
 * The route preview (stores/explore) runs the same marker as the map along the drawn paths: the
 * leg in focus stays, the others step back. Its position is read from the path itself, so it
 * follows every curve; per frame only one transform changes.
 */
const props = defineProps<{ route: PlanRoute; animate: boolean }>()

/** Plan units per second: about the map's pace at a readable zoom. */
const SPEED = 26
/** Distance between marks, before fitting a whole number of them on each ride. */
const SPACING = 34
/** Sampling step along the paths (plan units). */
const STEP = 1.5
const FRAME_MS = 1000 / 30
const SVG = 'http://www.w3.org/2000/svg'

const ROUTE_SCALE = 1.5
const rides = computed(() => props.route.legs.filter((l): l is PlanRideLeg => l.kind === 'ride'))
const width = (leg: PlanRideLeg) => LANE_WIDTH[leg.mode] * ROUTE_SCALE

const group = ref<SVGGElement | null>(null)

// Route preview -----------------------------------------------------------------------------------

const explore = useExplore()
const caption = usePreviewCaption()
/** Journey leg index of each drawn leg (the plan's legs follow the journey's). */
const legIndex = (leg: PlanRoute['legs'][number]) => props.route.legs.indexOf(leg)
const focusLeg = computed(() => caption.value?.leg ?? -1)
const dim = (leg: PlanRoute['legs'][number]) =>
  focusLeg.value >= 0 && legIndex(leg) !== focusLeg.value
const marker = computed(() => {
  const p = explore.preview
  const c = caption.value
  const host = group.value
  if (!p || !c || !host) return null
  const path = host.querySelector<SVGPathElement>(`[data-leg="${c.leg}"]`)
  if (!path) return null
  const length = path.getTotalLength()
  const along = p.phase === 'done' ? length : p.phase === 'hold' ? 0 : p.progress * length
  const point = path.getPointAtLength(along)
  return { x: point.x, y: point.y, label: c.label, tone: c.tone, accent: c.accent }
})
const marks = ref<SVGGElement | null>(null)

interface Track {
  /** x, y, angle (degrees) every STEP units. */
  samples: Float32Array
  length: number
  nodes: SVGPathElement[]
}

let tracks: Track[] = []
let raf = 0
let last = 0
const start = performance.now()
const visible = ref(document.visibilityState === 'visible')

function build() {
  stop()
  const host = marks.value
  if (!host) return
  host.replaceChildren()
  const paths = [...(group.value?.querySelectorAll<SVGPathElement>('path.core') ?? [])]
  tracks = paths.map((path, index) => {
    const leg = rides.value[index]
    const length = path.getTotalLength()
    const count = Math.max(2, Math.ceil(length / STEP) + 1)
    const samples = new Float32Array(count * 3)
    let previous = path.getPointAtLength(0)
    for (let i = 0; i < count; i++) {
      const p = path.getPointAtLength(Math.min(length, i * STEP))
      const ahead = path.getPointAtLength(Math.min(length, i * STEP + STEP))
      const [fx, fy] =
        ahead.x !== p.x || ahead.y !== p.y
          ? [ahead.x, ahead.y]
          : [p.x * 2 - previous.x, p.y * 2 - previous.y]
      samples[i * 3] = p.x
      samples[i * 3 + 1] = p.y
      samples[i * 3 + 2] = (Math.atan2(fy - p.y, fx - p.x) * 180) / Math.PI
      previous = p
    }
    const n = Math.max(1, Math.floor(length / SPACING))
    const scale = leg ? width(leg) / 12 : 1
    const nodes = Array.from({ length: n }, () => {
      const node = document.createElementNS(SVG, 'path')
      node.setAttribute('d', 'M-2.8 -3.9L1.6 0L-2.8 3.9')
      node.setAttribute('stroke', leg?.ink ?? '#fff')
      node.setAttribute('stroke-width', String(1.9 * scale))
      node.setAttribute('data-scale', String(scale))
      host.append(node)
      return node
    })
    return { samples, length, nodes }
  })
  draw(props.animate && visible.value ? elapsed() : null)
  if (props.animate && visible.value) play()
}

const elapsed = () => (performance.now() - start) / 1000

/** Places the marks at a time (seconds), or half a gap from the start when still (null). */
function draw(seconds: number | null) {
  for (const { samples, length, nodes } of tracks) {
    const gap = length / nodes.length
    const phase = seconds === null ? gap / 2 : (seconds * SPEED) % gap
    const lastSample = samples.length / 3 - 1
    nodes.forEach((node, i) => {
      const at = Math.min(lastSample, Math.round((i * gap + phase) / STEP))
      const scale = node.getAttribute('data-scale') ?? '1'
      node.setAttribute(
        'transform',
        `translate(${samples[at * 3]} ${samples[at * 3 + 1]}) rotate(${samples[at * 3 + 2]}) scale(${scale})`,
      )
    })
  }
}

function frame(now: number) {
  raf = requestAnimationFrame(frame)
  if (now - last < FRAME_MS) return
  last = now
  draw(elapsed())
}

function play() {
  if (!raf && tracks.length) raf = requestAnimationFrame(frame)
}

function stop() {
  cancelAnimationFrame(raf)
  raf = 0
}

const onVisibility = () => (visible.value = document.visibilityState === 'visible')

onMounted(() => {
  document.addEventListener('visibilitychange', onVisibility)
  build()
})
onBeforeUnmount(() => {
  stop()
  document.removeEventListener('visibilitychange', onVisibility)
})

watch(
  () => props.route,
  () => void nextTick(build),
)
watch([() => props.animate, visible], ([animate, shown]) => {
  if (animate && shown) play()
  else {
    stop()
    draw(null)
  }
})

const KIND_R = { origin: 8, destination: 9, transfer: 7.5, stop: 4.4 } as const
</script>

<template>
  <g
    ref="group"
    class="route"
    :class="{ 'route--moving': animate && visible }"
    aria-hidden="true"
    :data-animating="animate && visible"
  >
    <path
      v-for="(leg, i) in rides"
      :key="`casing${i}`"
      class="casing"
      :class="{ 'is-dim': dim(leg) }"
      :d="leg.d"
      :stroke-width="width(leg) + 7"
    />
    <path
      v-for="(leg, i) in rides"
      :key="`core${i}`"
      class="core"
      :class="{ 'is-dim': dim(leg) }"
      :d="leg.d"
      :stroke="leg.color"
      :stroke-width="width(leg)"
      :data-line="leg.line"
      :data-leg="legIndex(leg)"
    />
    <template v-for="(leg, i) in route.legs" :key="`walk${i}`">
      <template v-if="leg.kind === 'walk'">
        <path class="walk-bed" :class="{ 'is-dim': dim(leg) }" :d="leg.d" />
        <path
          class="walk-leg"
          :class="{ 'is-dim': dim(leg) }"
          :d="leg.d"
          :data-walk="leg.transfer"
          :data-leg="i"
        />
      </template>
    </template>
    <g ref="marks" class="chevrons" />
    <template v-for="([a, b], i) in route.links" :key="`link${i}`">
      <path class="link-edge" :d="`M${a.join()}L${b.join()}`" />
      <path class="link-body" :d="`M${a.join()}L${b.join()}`" />
    </template>
    <g
      v-for="point in route.stops"
      :key="`${point.station}${point.kind}`"
      :class="['stop', point.kind]"
      :data-route-stop="point.station"
      :data-kind="point.kind"
    >
      <circle
        :cx="point.at[0]"
        :cy="point.at[1]"
        :r="KIND_R[point.kind]"
        :stroke="point.kind === 'stop' ? point.color : undefined"
      />
      <circle
        v-if="point.kind === 'origin' || point.kind === 'destination'"
        class="core-dot"
        :cx="point.at[0]"
        :cy="point.at[1]"
        r="3.1"
      />
    </g>
    <!-- Route preview: a ring and its label, like the map's. Not a train. -->
    <g
      v-if="marker"
      class="preview"
      :data-tone="marker.tone"
      data-testid="plan-preview"
      :transform="`translate(${marker.x} ${marker.y})`"
      :style="{ '--preview-accent': marker.accent }"
    >
      <g class="preview__body">
        <circle class="preview__pulse" r="13" />
        <circle class="preview__ring" r="9" />
        <circle class="preview__dot" r="3.6" />
        <text class="preview__label" x="17" y="4.5">{{ marker.label }}</text>
      </g>
    </g>
  </g>
</template>

<style scoped lang="scss">
.route {
  pointer-events: none;
}

.casing,
.core,
.walk-bed,
.walk-leg {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.casing {
  stroke: var(--paper);
}

// The legs the preview is not on step back (200 ms, ease-out); the walks' dashes too.
.casing,
.core,
.walk-bed,
.walk-leg {
  transition: opacity 200ms var(--ease-out);
}

.is-dim {
  opacity: 0.3;
}

// Never smaller on screen than at scale 1: zoomed out, the marker and its label keep their size.
.preview__body {
  transform: scale(max(1, calc(1 / var(--plan-k, 1))));
}

.preview__ring {
  fill: var(--paper-raised);
  stroke: var(--preview-accent, var(--ink));
  stroke-width: 4;
}

.preview__dot {
  fill: var(--ink);
}

.preview__pulse {
  fill: none;
  stroke: var(--ink);
  stroke-width: 3;
  opacity: 0;
}

// A change of train: one pulse as the hold starts, never a loop.
.preview[data-tone='transfer'] .preview__pulse {
  transform-box: fill-box;
  transform-origin: center;
  animation: plan-pulse 1s var(--ease-out) 1;
}

@keyframes plan-pulse {
  from {
    opacity: 0.55;
    transform: scale(0.7);
  }

  to {
    opacity: 0;
    transform: scale(1.6);
  }
}

.preview__label {
  fill: var(--ink);
  font: 700 13px var(--font-ui);
  paint-order: stroke;
  stroke: var(--paper-raised);
  stroke-width: 5;
  stroke-linejoin: round;
}

@media (prefers-reduced-motion: reduce) {
  .preview[data-tone='transfer'] .preview__pulse {
    animation: none;
  }
}

.chevrons :deep(path) {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.walk-bed {
  stroke: var(--paper);
  stroke-width: 9;
}

.walk-leg {
  stroke: var(--ink-2);
  stroke-width: 3.6;
  stroke-dasharray: 6 6;
}

// Walking: neutral dashes that advance, slower than the trains (12 units per second).
.route--moving .walk-leg {
  animation: walk 1s linear infinite;
}

@keyframes walk {
  to {
    stroke-dashoffset: -12;
  }
}

@media (prefers-reduced-motion: reduce) {
  .route--moving .walk-leg {
    animation: none;
  }
}

.link-edge,
.link-body {
  fill: none;
  stroke-linecap: round;
}

// The walk between the platforms of a transfer: the same capsule as an interchange.
.link-edge {
  stroke: var(--ink);
  stroke-width: 15;
}

.link-body {
  stroke: var(--paper);
  stroke-width: 9;
}

.stop circle {
  fill: var(--paper);
  stroke-width: 2.6;
}

// Origin: white with a heavy ink ring. Destination: solid ink. Transfer: an ink ring. As on the map.
.origin circle:first-child,
.transfer circle:first-child {
  stroke: var(--ink);
  stroke-width: 3.4;
}

.destination circle:first-child {
  fill: var(--ink);
  stroke: var(--paper);
  stroke-width: 2.4;
}

.origin .core-dot {
  fill: var(--ink);
  stroke: none;
}

.destination .core-dot {
  fill: var(--paper);
  stroke: none;
}
</style>
