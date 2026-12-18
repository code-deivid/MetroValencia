<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronRight, Clock, Route, X } from 'lucide-vue-next'
import { useI18n } from '@/i18n'
import { useUi } from '@/stores/ui'
import { useNetwork } from '@/stores/network'
import { useExplore } from '@/stores/explore'
import { useScreens, type Screen } from '@/composables/useScreens'
import { useJourneySummary } from '@/composables/useJourneySummary'
import { clockAt } from '@/domain/serviceTime'
import LinePlate from '@/components/network/LinePlate.vue'
import StationName from '@/components/station/StationName.vue'
import WalkIcon from '@/components/ui/WalkIcon.vue'
import PreviewControls from '@/components/planner/PreviewControls.vue'

/**
 * What is selected, at the foot of the map, once its screen is put away: a station, an itinerary,
 * a line or the future network. Tapping it opens its screen again; the cross puts it away. Nothing
 * selected, no bar: the map keeps the whole screen.
 */
const emit = defineEmits<{ height: [number] }>()
const { t } = useI18n()
const ui = useUi()
const network = useNetwork()
const explore = useExplore()
const route = useRoute()
const router = useRouter()
const screens = useScreens()
const summary = useJourneySummary()

type Peek =
  | { kind: 'station'; id: string }
  | { kind: 'journey' }
  | { kind: 'future' }
  | { kind: 'line'; id: string }

const peek = computed<Peek | null>(() => {
  if (network.status !== 'ready') return null
  if (ui.contextPanel === 'station' && explore.stationId)
    return { kind: 'station', id: explore.stationId }
  if (route.name === 'planner') return { kind: 'journey' }
  if (route.name === 'future') return { kind: 'future' }
  if (explore.lineId) return { kind: 'line', id: explore.lineId }
  return null
})

const station = computed(() =>
  peek.value?.kind === 'station' ? network.data?.stations.get(peek.value.id) : undefined,
)
const line = computed(() =>
  peek.value?.kind === 'line' ? summary.lineById(peek.value.id) : undefined,
)
/** «Rafelbunyol – Aeroport»: the line's ends, as the list of lines names it. */
const lineEnds = computed(() =>
  line.value
    ? line.value.destinations
        .map((ids) => ids.map((id) => network.stationName(id)).join(' / '))
        .join(' – ')
    : '',
)

const target = computed<Screen>(() => {
  const kind = peek.value?.kind
  return kind === 'station'
    ? 'station'
    : kind === 'journey'
      ? 'planner'
      : kind === 'future'
        ? 'future'
        : 'network'
})

const openLabel = computed(() => {
  const p = peek.value
  if (p?.kind === 'station') return t('mobile.openCard', { name: station.value?.name ?? '' })
  if (p?.kind === 'line') return t('mobile.openRoute', { ref: line.value?.ref ?? '' })
  if (p?.kind === 'future') return t('mobile.openFuture')
  return t('mobile.openPlanner')
})

const closeLabel = computed(() => {
  const kind = peek.value?.kind
  return kind === 'station'
    ? t('mobile.closeStation')
    : kind === 'line'
      ? t('mobile.closeLine')
      : kind === 'future'
        ? t('mobile.closeFuture')
        : t('mobile.closeRoute')
})

function open() {
  void screens.open(target.value)
}

function dismiss() {
  const kind = peek.value?.kind
  if (kind === 'station') explore.closeStation()
  else if (kind === 'line') explore.selectLine(null)
  else void router.push({ name: 'map' })
}

// The map keeps its content clear of the bar (camera padding), whatever its height.
const bar = ref<HTMLElement | null>(null)
let observer: ResizeObserver | null = null
watch(bar, (element) => {
  observer?.disconnect()
  if (!element) return emit('height', 0)
  observer = new ResizeObserver(() => emit('height', element.offsetHeight + 12))
  observer.observe(element)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  emit('height', 0)
})
</script>

<template>
  <Transition name="peek">
    <section v-if="peek" ref="bar" class="peek" :aria-label="t('mobile.selection')">
      <!-- The route preview, over the itinerary's bar while it runs. -->
      <div v-if="peek.kind === 'journey' && explore.previewStatus !== 'off'" class="peek__preview">
        <PreviewControls />
      </div>
      <button
        type="button"
        class="peek__main"
        :data-peek="peek.kind"
        :aria-label="openLabel"
        @click="open"
      >
        <template v-if="peek.kind === 'station' && station">
          <span class="peek__plates" aria-hidden="true">
            <template v-for="id in station.lines" :key="id">
              <LinePlate
                v-if="summary.lineById(id)"
                size="sm"
                :ref-label="summary.lineById(id)?.ref ?? id"
                :color="summary.lineById(id)?.color ?? '#55565a'"
              />
            </template>
          </span>
          <span class="peek__text">
            <StationName :id="station.id" class="peek__title" :name="station.name" />
            <span class="peek__meta">{{ t('station.label') }}</span>
          </span>
        </template>

        <template v-else-if="peek.kind === 'journey'">
          <span v-if="explore.journey" class="peek__plates" aria-hidden="true">
            <template v-for="(l, k) in summary.legLines(explore.journey)" :key="k">
              <LinePlate v-if="l" size="sm" :ref-label="l.ref" :color="l.color" />
              <WalkIcon v-else class="peek__walk" />
            </template>
          </span>
          <Route v-else class="peek__icon" aria-hidden="true" />
          <span class="peek__text">
            <span class="peek__title">
              <template v-if="explore.origin || explore.destination"
                ><StationName v-if="explore.origin" :id="explore.origin" /><template v-else
                  >…</template
                >
                → <StationName v-if="explore.destination" :id="explore.destination" /><template
                  v-else
                  >…</template
                ></template
              >
              <template v-else>{{ t('mobile.planning') }}</template>
            </span>
            <span class="peek__meta tabular">
              <template v-if="explore.journey?.schedule"
                >{{
                  t('planner.times', {
                    depart: clockAt(explore.journey.schedule.depart),
                    arrive: clockAt(explore.journey.schedule.arrive),
                  })
                }}
                · {{ summary.transfers(explore.journey) }}
              </template>
              <template v-else-if="explore.journey">
                <template v-if="explore.journey.seconds"
                  >{{ t('planner.minutes', { n: summary.minutes(explore.journey) }) }} ·
                </template>
                {{ summary.transfers(explore.journey) }}
              </template>
              <template v-else>{{ t('mobile.pickBoth') }}</template>
            </span>
          </span>
        </template>

        <template v-else-if="peek.kind === 'future'">
          <Clock class="peek__icon" aria-hidden="true" />
          <span class="peek__text">
            <span class="peek__title">{{ t('future.title') }}</span>
          </span>
        </template>

        <template v-else-if="line">
          <span class="peek__plates" aria-hidden="true">
            <LinePlate :ref-label="line.ref" :color="line.color" />
          </span>
          <span class="peek__text">
            <span class="peek__title">{{ lineEnds }}</span>
            <span class="peek__meta">{{
              t(line.mode === 'tram' ? 'network.modeTram' : 'network.modeMetro')
            }}</span>
          </span>
        </template>

        <ChevronRight class="peek__chevron" aria-hidden="true" />
      </button>
      <button type="button" class="peek__close" :aria-label="closeLabel" @click="dismiss">
        <X aria-hidden="true" />
      </button>
    </section>
  </Transition>
</template>

<style scoped lang="scss">
.peek {
  position: absolute;
  left: var(--space-3);
  right: var(--space-3);
  bottom: calc(var(--space-3) + env(safe-area-inset-bottom));
  z-index: 14;
  display: flex;
  align-items: stretch;
  border-radius: var(--radius-panel);
  background: var(--paper-raised);
  box-shadow:
    0 0 0 var(--rule) var(--rule-color),
    var(--shadow-raised);
  overflow: hidden;
  flex-wrap: wrap;
}

.peek__preview {
  flex-basis: 100%;
  padding: var(--space-2) var(--space-2) 0;
}

.peek__main {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  flex: 1;
  min-width: 0;
  min-height: 3.75rem;
  padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
  border: 0;
  background: transparent;
  color: var(--ink);
  text-align: left;

  &:active {
    background: var(--press-wash);
  }
}

.peek__plates {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 3px;
  max-width: 40%;
  flex-wrap: wrap;
}

.peek__icon,
.peek__walk {
  flex: none;
  width: 1.25rem;
  height: 1.25rem;
  color: var(--ink-2);
  stroke-width: 1.9;
}

.peek__walk {
  width: 1rem;
  height: 1rem;
}

.peek__text {
  display: grid;
  gap: 1px;
  min-width: 0;
}

.peek__title {
  overflow: hidden;
  font-size: var(--text-md);
  font-weight: 600;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.peek__meta {
  overflow: hidden;
  color: var(--ink-2);
  font-size: var(--text-sm);
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.peek__chevron {
  flex: none;
  width: 1.125rem;
  height: 1.125rem;
  margin-left: auto;
  color: var(--ink-3);
}

.peek__close {
  display: grid;
  place-items: center;
  flex: none;
  width: 3rem;
  padding: 0;
  border: 0;
  border-left: var(--rule) solid var(--rule-color);
  background: transparent;
  color: var(--ink-2);

  svg {
    width: 1.125rem;
    height: 1.125rem;
    stroke-width: 2;
  }

  &:active {
    background: var(--press-wash);
  }
}

// It rises from the foot of the screen and goes back the same way (Animate: entering, ease-out).
.peek-enter-active,
.peek-leave-active {
  transition:
    transform var(--dur-panel) var(--ease-out),
    opacity var(--dur-fast) ease;
}

.peek-enter-from,
.peek-leave-to {
  opacity: 0;
  transform: translateY(calc(100% + var(--space-3)));
}

@media (prefers-reduced-motion: reduce) {
  .peek-enter-from,
  .peek-leave-to {
    transform: none;
  }
}
</style>
