<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
  Plus,
  Minus,
  House,
  LocateFixed,
  Maximize2,
  Minimize2,
  LoaderCircle,
} from 'lucide-vue-next'
import { useI18n } from '@/i18n'
import { useMapHandle } from '@/composables/useMapEngine'
import { useGeolocation } from '@/composables/useGeolocation'
import { useFullscreen } from '@/composables/useFullscreen'
import { useUi } from '@/stores/ui'
import type { Dimension } from '@/map/camera'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'

const props = defineProps<{ compact: boolean; lowPower: boolean }>()
const emit = defineEmits<{ notice: [message: string | null] }>()

const { t } = useI18n()
const ui = useUi()
const { engine } = useMapHandle()
const geo = useGeolocation()
const fullscreen = useFullscreen()

const needle = ref<SVGElement | null>(null)
const compassButton = ref<HTMLButtonElement | null>(null)
let offCamera: (() => void) | undefined

// The compass is written straight to the DOM once per frame: no reactive state per camera move.
watch(
  engine,
  (instance) => {
    offCamera?.()
    offCamera = instance?.onCamera(({ bearing }) => {
      if (needle.value) needle.value.style.transform = `rotate(${-bearing}deg)`
      compassButton.value?.setAttribute('data-rotated', String(Math.abs(bearing) > 0.5))
      compassButton.value?.setAttribute(
        'title',
        `${t('map.compass')} · ${t('map.compassHint', { deg: Math.round((bearing + 360) % 360) })}`,
      )
    })
  },
  { immediate: true },
)
onBeforeUnmount(() => offCamera?.())

const dimensionOptions = computed(() => [
  { value: '2d' as Dimension, label: t('map.view2d') },
  { value: '3d' as Dimension, label: t('map.view3d'), disabled: props.lowPower },
])

async function locate() {
  emit('notice', t('geo.locating'))
  const location = await geo.locate()
  if (location) {
    engine.value?.showUserLocation(location)
    emit('notice', null)
  } else {
    const messages = {
      denied: t('geo.denied'),
      unavailable: t('geo.unavailable'),
      unsupported: t('geo.unsupported'),
      outside: t('geo.outside'),
    } as const
    const status = geo.status.value
    emit('notice', status in messages ? messages[status as keyof typeof messages] : null)
  }
}
</script>

<template>
  <!-- Desktop: the view switch floats at the top-left of the map, as in the reference. -->
  <SegmentedControl
    v-if="!compact"
    v-model="ui.dimension"
    class="view-switch"
    :class="{ 'view-switch--after-reveal': !ui.leftPanelOpen }"
    :label="t('map.dimensionLabel')"
    :options="dimensionOptions"
    tone="contrast"
  />
  <div
    class="controls"
    :class="{ 'controls--compact': compact }"
    role="group"
    :aria-label="t('map.controlsLabel')"
  >
    <SegmentedControl
      v-if="compact"
      v-model="ui.dimension"
      class="controls__dimension"
      :label="t('map.dimensionLabel')"
      :options="dimensionOptions"
      size="sm"
    />

    <div class="controls__group">
      <button
        ref="compassButton"
        type="button"
        class="controls__button controls__compass"
        :aria-label="t('map.compass')"
        @click="engine?.resetNorth()"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <g ref="needle" class="controls__needle">
            <path d="M12 3.5 15 12H9z" class="north" />
            <path d="M12 20.5 9 12h6z" class="south" />
          </g>
        </svg>
      </button>
    </div>

    <div v-if="!compact" class="controls__group">
      <button
        type="button"
        class="controls__button"
        :aria-label="t('map.zoomIn')"
        :title="t('map.zoomIn')"
        @click="engine?.zoomBy(1)"
      >
        <Plus aria-hidden="true" />
      </button>
      <button
        type="button"
        class="controls__button"
        :aria-label="t('map.zoomOut')"
        :title="t('map.zoomOut')"
        @click="engine?.zoomBy(-1)"
      >
        <Minus aria-hidden="true" />
      </button>
    </div>

    <div class="controls__group">
      <button
        type="button"
        class="controls__button"
        :aria-label="t('map.reset')"
        :title="t('map.reset')"
        @click="engine?.resetCamera()"
      >
        <House aria-hidden="true" />
      </button>
      <button
        type="button"
        class="controls__button"
        :aria-label="t('map.locate')"
        :title="t('map.locate')"
        :aria-busy="geo.status.value === 'locating'"
        @click="locate"
      >
        <LoaderCircle v-if="geo.status.value === 'locating'" class="spin" aria-hidden="true" />
        <LocateFixed v-else aria-hidden="true" />
      </button>
      <button
        v-if="fullscreen.supported"
        type="button"
        class="controls__button"
        :aria-label="fullscreen.active.value ? t('map.fullscreenExit') : t('map.fullscreenEnter')"
        :title="fullscreen.active.value ? t('map.fullscreenExit') : t('map.fullscreenEnter')"
        :aria-pressed="fullscreen.active.value"
        @click="fullscreen.toggle"
      >
        <Minimize2 v-if="fullscreen.active.value" aria-hidden="true" />
        <Maximize2 v-else aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.controls {
  position: absolute;
  right: calc(var(--inset-right) + var(--space-3));
  bottom: calc(var(--inset-bottom) + var(--space-8));
  z-index: 10;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--space-2);
  transition:
    right var(--dur-panel) var(--ease-out),
    bottom var(--dur-sheet) var(--ease-drawer);
}

.view-switch {
  position: absolute;
  top: var(--space-3);
  left: calc(var(--inset-left) + var(--space-3));
  z-index: 10;
  transition: left var(--dur-panel) var(--ease-out);
}

// With the network panel hidden, its reveal button takes the corner: the switch sits beside it.
.view-switch--after-reveal {
  left: calc(var(--inset-left) + var(--space-3) * 2 + var(--control-size) - var(--space-1));
}

.controls--compact {
  top: var(--space-3);
  bottom: auto;
}

.controls__dimension {
  background: var(--paper-raised);
  box-shadow:
    0 0 0 var(--rule) var(--rule-color),
    var(--shadow-raised);
}

.controls__group {
  display: flex;
  flex-direction: column;
  border-radius: var(--radius-panel);
  background: var(--paper-raised);
  box-shadow:
    0 0 0 var(--rule) var(--rule-color),
    var(--shadow-raised);
  overflow: hidden;
}

.controls__button {
  display: grid;
  place-items: center;
  width: var(--control-size);
  height: var(--control-size);
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  transition: background-color var(--dur-fast) ease;

  & + & {
    border-top: var(--rule) solid var(--rule-color);
  }

  @include hover {
    background: var(--hover-wash);
  }

  &:active {
    background: var(--press-wash);
  }

  &:focus-visible {
    outline-offset: -3px;
    border-radius: var(--radius-control);
  }

  svg {
    width: 1.125rem;
    height: 1.125rem;
    stroke-width: 1.75;
  }
}

.controls__compass svg {
  width: 1.375rem;
  height: 1.375rem;
}

.controls__needle {
  transform-origin: 12px 12px;
  transform-box: view-box;

  .north {
    fill: var(--ink);
  }

  .south {
    fill: var(--ink-3);
  }
}

.spin {
  animation: spin 0.9s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
