<script setup lang="ts">
import { computed, markRaw, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { CloudOff, MonitorX, Feather } from 'lucide-vue-next'
import { useI18n } from '@/i18n'
import { useMapHandle } from '@/composables/useMapEngine'
import { usePreferences } from '@/stores/preferences'
import { useUi } from '@/stores/ui'
import { useNetwork } from '@/stores/network'
import {
  assessCapabilities,
  readDeviceSignals,
  type CapabilityAssessment,
} from '@/map/capabilities'
import type { Padding } from '@/map/camera'
import type { MapEngine } from '@/map/MapEngine'
import MapControls from './MapControls.vue'
import MapAttribution from './MapAttribution.vue'
import { useMapSync } from '@/composables/useMapSync'

/** `active`: the map is the view on screen; hidden, it keeps its state but stops animating. */
const props = defineProps<{ padding: Padding; compact: boolean; active: boolean }>()

const { t, locale } = useI18n()
const prefs = usePreferences()
const ui = useUi()
const network = useNetwork()
const handle = useMapHandle()
const container = ref<HTMLElement | null>(null)
const notice = ref<string | null>(null)
let noticeTimer: ReturnType<typeof setTimeout> | undefined
let unsubscribe: (() => void) | undefined
const capabilities = ref<CapabilityAssessment | null>(null)
const sync = useMapSync(handle.engine)

const lowPower = computed(() =>
  prefs.liteMode === 'on'
    ? true
    : prefs.liteMode === 'off'
      ? false
      : (capabilities.value?.lowPower ?? false),
)

function showNotice(message: string | null) {
  clearTimeout(noticeTimer)
  notice.value = message
  if (message) noticeTimer = setTimeout(() => (notice.value = null), 5000)
}

async function createEngine() {
  if (!container.value) return
  handle.status.value = 'loading'
  handle.errorKind.value = null
  const { MapEngine } = await import('@/map/MapEngine')
  if (!container.value) return
  const engine: MapEngine = markRaw(
    new MapEngine(container.value, {
      locale: locale.value,
      dimension: ui.dimension,
      lowPower: lowPower.value,
      reducedMotion: prefs.reducedMotion,
      padding: props.padding,
      title: t('map.regionLabel'),
      network: network.data,
    }),
  )
  unsubscribe = engine.on((event) => {
    if (event.type === 'ready' || event.type === 'recovered') {
      handle.status.value = 'ready'
      handle.errorKind.value = null
    } else if (event.type === 'error') {
      handle.status.value = 'error'
      handle.errorKind.value = event.kind
    } else if (event.type === 'dimension') {
      ui.dimension = event.dimension
    } else if (event.type === 'pick') {
      sync.onPick(event.target)
    }
  })
  engine.setActive(props.active)
  handle.engine.value = engine
}

function retry() {
  handle.status.value = 'loading'
  handle.engine.value?.retry()
}

onMounted(() => {
  capabilities.value = assessCapabilities(readDeviceSignals())
  if (!capabilities.value.supported) {
    handle.status.value = 'unsupported'
    return
  }
  if (lowPower.value) ui.dimension = '2d'
  void createEngine()
})

onBeforeUnmount(() => {
  clearTimeout(noticeTimer)
  unsubscribe?.()
  handle.engine.value?.destroy()
  handle.engine.value = null
  handle.status.value = 'idle'
})

watch(locale, (value) => {
  handle.engine.value?.setLocale(value)
  handle.engine.value?.setTitle(t('map.regionLabel'))
})
watch(
  () => prefs.reducedMotion,
  (value) => handle.engine.value?.setReducedMotion(value),
)
watch(lowPower, (value) => handle.engine.value?.setLowPower(value))
watch(
  () => props.active,
  (value) => handle.engine.value?.setActive(value),
)
watch(
  () => network.data,
  (data) => handle.engine.value?.setNetwork(data),
)
watch(
  () => ui.dimension,
  (value) => handle.engine.value?.setDimension(value),
)
watch(
  () => props.padding,
  (padding) => handle.engine.value?.setPadding(padding),
  { deep: true },
)

const autoLite = computed(() => prefs.liteMode === 'auto' && capabilities.value?.lowPower === true)
</script>

<template>
  <div
    class="stage-map"
    :class="{ 'stage-map--hidden': !active }"
    :data-status="handle.status.value"
    :inert="!active"
    :aria-hidden="!active || undefined"
  >
    <div id="map" ref="container" class="stage-map__canvas" tabindex="-1" />

    <Transition name="fade">
      <p v-if="handle.status.value === 'loading'" class="stage-map__loading" role="status">
        <span class="stage-map__pulse" aria-hidden="true" />
        {{ t('map.loading') }}
      </p>
    </Transition>

    <div v-if="handle.status.value === 'error'" class="stage-map__overlay" role="alert">
      <div class="stage-map__card">
        <CloudOff class="stage-map__card-icon" aria-hidden="true" />
        <h2>{{ t('map.errorTitle') }}</h2>
        <p>{{ t('map.errorBody') }}</p>
        <button type="button" class="button" @click="retry">{{ t('map.retry') }}</button>
      </div>
    </div>

    <div v-if="handle.status.value === 'unsupported'" class="stage-map__overlay" role="alert">
      <div class="stage-map__card">
        <MonitorX class="stage-map__card-icon" aria-hidden="true" />
        <h2>{{ t('map.webglTitle') }}</h2>
        <p>{{ t('map.webglBody') }}</p>
      </div>
    </div>

    <template v-if="handle.status.value === 'ready' || handle.status.value === 'loading'">
      <MapControls :compact="compact" :low-power="lowPower" @notice="showNotice" />
    </template>

    <div class="stage-map__notices" aria-live="polite">
      <Transition name="fade">
        <p v-if="notice" class="stage-map__notice">{{ notice }}</p>
      </Transition>
      <p
        v-if="autoLite && handle.status.value === 'ready'"
        class="stage-map__lite"
        :title="t('map.lowPowerHint')"
      >
        <Feather aria-hidden="true" />{{ t('map.lowPower') }}
      </p>
    </div>

    <MapAttribution />
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.stage-map {
  position: absolute;
  inset: 0;
  background: var(--map-ground);
}

// Hidden, not removed: the map keeps its size, camera and data for when it comes back.
.stage-map--hidden {
  visibility: hidden;
  pointer-events: none;
}

.stage-map__canvas {
  position: absolute;
  inset: 0;

  :deep(.maplibregl-canvas) {
    outline: none;
  }

  :deep(.maplibregl-canvas:focus-visible) {
    outline: 2px solid var(--focus-ring);
    outline-offset: -4px;
  }
}

.stage-map__loading {
  position: absolute;
  left: calc(var(--inset-left) + (100% - var(--inset-left) - var(--inset-right)) / 2);
  top: 45%;
  transform: translate(-50%, -50%);
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--ink-2);
  font-size: var(--text-sm);
  font-weight: 500;
  pointer-events: none;
}

.stage-map__pulse {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background: var(--ink-2);
  animation: pulse 1.2s var(--ease-in-out) infinite alternate;
}

@keyframes pulse {
  from {
    opacity: 0.25;
  }
  to {
    opacity: 1;
  }
}

.stage-map__overlay {
  position: absolute;
  inset: 0 var(--inset-right) var(--inset-bottom) var(--inset-left);
  display: grid;
  place-items: center;
  padding: var(--space-4);
}

.stage-map__card {
  max-width: 22rem;
  padding: var(--space-6);
  border-radius: var(--radius-panel);
  background: var(--paper-raised);
  box-shadow:
    0 0 0 var(--rule) var(--rule-color),
    var(--shadow-raised);

  h2 {
    margin-top: var(--space-3);
    font-size: var(--text-lg);
    font-weight: 600;
  }

  p {
    margin-top: var(--space-2);
    color: var(--ink-2);
    font-size: var(--text-sm);
    text-wrap: pretty;
  }

  .button {
    margin-top: var(--space-4);
  }
}

.stage-map__card-icon {
  width: 1.5rem;
  height: 1.5rem;
  color: var(--ink-2);
  stroke-width: 1.75;
}

.stage-map__notices {
  position: absolute;
  left: calc(var(--inset-left) + var(--space-3));
  bottom: calc(var(--inset-bottom) + var(--space-8));
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-2);
  pointer-events: none;
  transition: left var(--dur-panel) var(--ease-out);

  @include phone {
    bottom: auto;
    // Below the phone toolbar, left of the controls column.
    top: calc(var(--space-3) * 2 + 2.75rem);
    right: 4.25rem;
  }
}

.stage-map__notice,
.stage-map__lite {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  max-width: 22rem;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-control);
  background: var(--paper-raised);
  box-shadow:
    0 0 0 var(--rule) var(--rule-color),
    var(--shadow-raised);
  font-size: var(--text-sm);
  pointer-events: auto;

  svg {
    width: 0.9rem;
    height: 0.9rem;
    stroke-width: 2;
  }
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity var(--dur-panel) var(--ease-out);
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
