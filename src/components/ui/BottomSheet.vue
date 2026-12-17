<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ChevronUp } from 'lucide-vue-next'
import type { SheetSnap } from '@/stores/ui'

/**
 * Non-modal bottom sheet with three snap points. The map above it stays interactive.
 * Track phase writes transform directly (1:1 with the finger, no transition); the release
 * phase picks a snap from position + velocity and settles with the iOS drawer curve.
 */
const props = defineProps<{
  label: string
  handleLabel: string
  expandLabel: string
  collapseLabel: string
}>()
const snap = defineModel<SheetSnap>('snap', { required: true })
const emit = defineEmits<{ visibleHeight: [px: number] }>()

// Handle + section tabs; the content below starts exactly at the fold.
const PEEK_PX = 100
const TOP_GAP_PX = 8

const root = ref<HTMLElement | null>(null)
const available = ref(0)
const dragging = ref(false)

const heights = computed<Record<SheetSnap, number>>(() => {
  const full = Math.max(available.value - TOP_GAP_PX, PEEK_PX)
  return { peek: PEEK_PX, half: Math.max(Math.round(available.value * 0.5), PEEK_PX), full }
})

const offsetFor = (s: SheetSnap) => heights.value.full - heights.value[s]

let observer: ResizeObserver | undefined
onMounted(() => {
  const parent = root.value?.parentElement
  if (!parent) return
  observer = new ResizeObserver(([entry]) => {
    if (entry) available.value = entry.contentRect.height
  })
  observer.observe(parent)
  available.value = parent.clientHeight
})
onBeforeUnmount(() => observer?.disconnect())

watch(
  [snap, heights],
  () => {
    if (!dragging.value)
      emit('visibleHeight', snap.value === 'full' ? heights.value.half : heights.value[snap.value])
  },
  { immediate: true },
)

// Drag ------------------------------------------------------------------------------------------
let startY = 0
let startOffset = 0
let samples: Array<{ y: number; t: number }> = []
let pointerId: number | null = null
let moved = false
let onHandle = false

function currentOffset(): number {
  const m = root.value ? new DOMMatrixReadOnly(getComputedStyle(root.value).transform) : null
  return m ? m.m42 : offsetFor(snap.value)
}

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0 || !root.value) return
  if ((event.target as HTMLElement).closest('[data-sheet-no-drag]')) return
  pointerId = event.pointerId
  startY = event.clientY
  startOffset = currentOffset() // catch the sheet mid-settle
  samples = [{ y: event.clientY, t: event.timeStamp }]
  moved = false
  onHandle = !!(event.target as HTMLElement).closest('.sheet__handle')
  dragging.value = true
  root.value.style.transform = `translateY(${startOffset}px)`
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function onPointerMove(event: PointerEvent) {
  if (event.pointerId !== pointerId || !root.value) return
  const delta = event.clientY - startY
  if (Math.abs(delta) > 4) moved = true
  const max = offsetFor('peek')
  let next = startOffset + delta
  // Rubber-band past the ends instead of a hard stop.
  if (next < 0) next = next * 0.2
  if (next > max) next = max + (next - max) * 0.2
  root.value.style.transform = `translateY(${next}px)`
  samples.push({ y: event.clientY, t: event.timeStamp })
  if (samples.length > 5) samples.shift()
}

function onPointerUp(event: PointerEvent) {
  if (event.pointerId !== pointerId || !root.value) return
  pointerId = null
  dragging.value = false
  const first = samples[0]
  const last = samples[samples.length - 1]
  const velocity = first && last && last.t > first.t ? (last.y - first.y) / (last.t - first.t) : 0 // px/ms
  const offset = currentOffset()
  root.value.style.transform = ''
  if (!moved) {
    if (onHandle && event.type === 'pointerup') cycle()
    return
  }
  // Project where a fling would carry the sheet, then take the nearest snap.
  const projected = offset + velocity * 180
  const order: SheetSnap[] = ['full', 'half', 'peek']
  const nearest = order.reduce((best, s) =>
    Math.abs(offsetFor(s) - projected) < Math.abs(offsetFor(best) - projected) ? s : best,
  )
  if (nearest === snap.value)
    emit('visibleHeight', snap.value === 'full' ? heights.value.half : heights.value[snap.value])
  snap.value = nearest
}

/** Keyboard only: the pointer capture takes the click from the handle, so taps end in onPointerUp. */
function onHandleClick(event: MouseEvent) {
  if (event.detail === 0) cycle()
}

function cycle() {
  snap.value = snap.value === 'peek' ? 'half' : snap.value === 'half' ? 'full' : 'peek'
}

const handleText = computed(() => (snap.value === 'full' ? props.collapseLabel : props.expandLabel))
</script>

<template>
  <section
    ref="root"
    class="sheet"
    :class="{ 'is-dragging': dragging }"
    :data-snap="snap"
    :aria-label="label"
    :style="{ height: `${heights.full}px`, transform: `translateY(${offsetFor(snap)}px)` }"
  >
    <div
      class="sheet__grab"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <button
        type="button"
        class="sheet__handle"
        :aria-label="`${handleLabel}: ${handleText}`"
        :aria-expanded="snap !== 'peek'"
        @click="onHandleClick"
      >
        <span class="sheet__bar" aria-hidden="true" />
        <ChevronUp class="visually-hidden" aria-hidden="true" />
      </button>
      <slot name="header" />
    </div>
    <div class="sheet__body" :class="{ 'is-scrollable': snap !== 'peek' }">
      <slot />
    </div>
  </section>
</template>

<style scoped lang="scss">
.sheet {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 30;
  display: flex;
  flex-direction: column;
  border-radius: var(--radius-panel) var(--radius-panel) 0 0;
  background: var(--paper);
  box-shadow:
    0 0 0 var(--rule) var(--rule-color),
    var(--shadow-sheet);
  transition: transform var(--dur-sheet) var(--ease-drawer);
  will-change: transform;

  &.is-dragging {
    transition: none;
  }
}

.sheet__grab {
  flex: none;
  touch-action: none;
  cursor: grab;

  .is-dragging & {
    cursor: grabbing;
  }
}

.sheet__handle {
  display: grid;
  place-items: center;
  width: 100%;
  height: 1.5rem;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: inherit;
}

.sheet__bar {
  width: 2.25rem;
  height: 0.3125rem;
  border-radius: 999px;
  background: var(--rule-strong);
}

.sheet__body {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  padding-bottom: env(safe-area-inset-bottom);

  &.is-scrollable {
    overflow-y: auto;
    overscroll-behavior: contain;
  }
}
</style>
