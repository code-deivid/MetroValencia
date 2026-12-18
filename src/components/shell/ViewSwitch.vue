<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '@/i18n'
import { useUi } from '@/stores/ui'
import { usePreferences, type NetworkView } from '@/stores/preferences'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'

/**
 * Map or plan: two views of the same network. It takes the place of the old 2D/3D switch, at the
 * top-left corner of the stage on desktop and in the phone's toolbar (MobileToolbar). Switching changes only
 * what is drawn; the selection, the itinerary and the panels stay as they are.
 */
defineProps<{ compact?: boolean }>()

const { t } = useI18n()
const ui = useUi()
const prefs = usePreferences()

const options = computed(() => [
  { value: 'map' as NetworkView, label: t('view.map') },
  { value: 'plan' as NetworkView, label: t('view.plan') },
])
</script>

<template>
  <SegmentedControl
    v-model="prefs.view"
    class="view-switch"
    :class="{
      'view-switch--compact': compact,
      'view-switch--after-reveal': !compact && !ui.leftPanelOpen,
    }"
    :label="t('view.label')"
    :options="options"
    :tone="compact ? 'default' : 'contrast'"
    size="md"
  />
</template>

<style scoped lang="scss">
.view-switch {
  position: absolute;
  top: var(--space-3);
  left: calc(var(--inset-left) + var(--space-3));
  z-index: 12;
  transition: left var(--dur-panel) var(--ease-out);
}

// With the network panel hidden, its reveal button takes the corner: the switch sits beside it.
.view-switch--after-reveal {
  left: calc(var(--inset-left) + var(--space-3) * 2 + var(--control-size) - var(--space-1));
}

.view-switch--compact {
  position: static;
  padding: 3px;
  background: var(--paper-raised);
  box-shadow:
    0 0 0 var(--rule) var(--rule-color),
    var(--shadow-raised);
}

// A 44 px touch target on the phone.
.view-switch--compact :deep(.segmented__option) {
  height: 2.375rem;
  min-width: 3.5rem;
}
</style>
