<script setup lang="ts">
import { Layers, Route } from 'lucide-vue-next'
import { useI18n } from '@/i18n'
import { useScreens } from '@/composables/useScreens'
import ViewSwitch from '@/components/shell/ViewSwitch.vue'

/**
 * The phone's way into the network: lines and planner on the left, map or plan on the right. It
 * floats over the top of the map, so the whole screen below stays for exploring.
 */
const { t } = useI18n()
const screens = useScreens()
</script>

<template>
  <nav class="toolbar" :aria-label="t('mobile.toolbar')">
    <button
      type="button"
      class="toolbar__button"
      :aria-label="t('mobile.lines')"
      @click="screens.open('network')"
    >
      <Layers aria-hidden="true" /><span class="toolbar__label">{{ t('mobile.lines') }}</span>
    </button>
    <button
      type="button"
      class="toolbar__button"
      :aria-label="t('mobile.plan')"
      @click="screens.open('planner')"
    >
      <Route aria-hidden="true" /><span class="toolbar__label">{{ t('mobile.plan') }}</span>
    </button>
    <ViewSwitch compact class="toolbar__switch" />
  </nav>
</template>

<style scoped lang="scss">
.toolbar {
  position: absolute;
  top: var(--space-3);
  left: var(--space-3);
  right: var(--space-3);
  z-index: 12;
  display: flex;
  align-items: center;
  gap: var(--space-2);
  pointer-events: none;

  > * {
    pointer-events: auto;
  }
}

.toolbar__button {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  height: 2.75rem;
  min-width: 2.75rem;
  padding: 0 var(--space-3);
  border: 0;
  border-radius: var(--radius-control);
  background: var(--paper-raised);
  color: var(--ink);
  font-size: var(--text-sm);
  font-weight: 600;
  box-shadow:
    0 0 0 var(--rule) var(--rule-color),
    var(--shadow-raised);
  transition: transform var(--dur-press) var(--ease-out);

  svg {
    flex: none;
    width: 1.125rem;
    height: 1.125rem;
    stroke-width: 1.9;
  }

  &:active {
    transform: scale(0.97);
  }
}

.toolbar__switch {
  margin-left: auto;
}

// The narrowest phones (320–359 px): icons only; the name stays as the accessible label.
@media (max-width: 359.98px) {
  .toolbar__button {
    justify-content: center;
    padding: 0;
  }

  .toolbar__label {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .toolbar__button:active {
    transform: none;
  }
}
</style>
