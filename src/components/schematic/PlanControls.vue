<script setup lang="ts">
import { Plus, Minus, House, Network, Scan, Maximize2, Minimize2 } from 'lucide-vue-next'
import { useI18n } from '@/i18n'
import { useFullscreen } from '@/composables/useFullscreen'

/** Zoom, whole network, frame the selection and fullscreen: the plan's counterpart of MapControls. */
defineProps<{ compact: boolean; canFrame: boolean; atMin: boolean; atMax: boolean }>()
const emit = defineEmits<{ zoom: [direction: 1 | -1]; home: []; fit: []; frame: [] }>()

const { t } = useI18n()
const fullscreen = useFullscreen()
</script>

<template>
  <div
    class="controls"
    :class="{ 'controls--compact': compact }"
    role="group"
    :aria-label="t('plan.controlsLabel')"
  >
    <div class="controls__group">
      <button
        type="button"
        class="controls__button"
        :aria-label="t('plan.zoomIn')"
        :title="t('plan.zoomIn')"
        aria-keyshortcuts="+"
        :disabled="atMax"
        @click="emit('zoom', 1)"
      >
        <Plus aria-hidden="true" />
      </button>
      <button
        type="button"
        class="controls__button"
        :aria-label="t('plan.zoomOut')"
        :title="t('plan.zoomOut')"
        aria-keyshortcuts="-"
        :disabled="atMin"
        @click="emit('zoom', -1)"
      >
        <Minus aria-hidden="true" />
      </button>
    </div>

    <div class="controls__group">
      <button
        type="button"
        class="controls__button"
        :aria-label="t('plan.home')"
        :title="t('plan.home')"
        aria-keyshortcuts="Home"
        @click="emit('home')"
      >
        <House aria-hidden="true" />
      </button>
      <button
        type="button"
        class="controls__button"
        :aria-label="t('plan.fit')"
        :title="t('plan.fit')"
        aria-keyshortcuts="0"
        @click="emit('fit')"
      >
        <Network aria-hidden="true" />
      </button>
      <button
        type="button"
        class="controls__button"
        :aria-label="t('plan.frame')"
        :title="t('plan.frame')"
        :disabled="!canFrame"
        @click="emit('frame')"
      >
        <Scan aria-hidden="true" />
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
@use '@/styles/controls';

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

.controls--compact {
  top: calc(var(--space-3) * 2 + 2.75rem);
  bottom: auto;
}

.controls__group {
  @include controls.group;
}

.controls__button {
  @include controls.button;
}
</style>
