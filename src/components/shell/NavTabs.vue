<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { Map as MapIcon, Route, Clock } from 'lucide-vue-next'
import { useI18n } from '@/i18n'

defineProps<{ compact?: boolean }>()
const { t } = useI18n()
const items = [
  { to: { name: 'map' }, key: 'nav.map', short: 'nav.map', icon: MapIcon },
  { to: { name: 'planner' }, key: 'nav.planner', short: 'nav.planner', icon: Route },
  { to: { name: 'future' }, key: 'nav.future', short: 'nav.futureShort', icon: Clock },
] as const
</script>

<template>
  <nav class="tabs" :class="{ 'tabs--compact': compact }" :aria-label="t('nav.label')">
    <RouterLink
      v-for="item in items"
      :key="item.key"
      :to="item.to"
      class="tabs__link"
      :title="compact ? undefined : t(item.key)"
    >
      <component :is="item.icon" v-if="!compact" class="tabs__icon" aria-hidden="true" />
      <span class="tabs__label">{{ t(compact ? item.short : item.key) }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.tabs {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  height: 100%;
}

// Sections as quiet pills; the current one sits on an ink wash (the interface accent is ink).
.tabs__link {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  height: 2.25rem;
  padding: 0 var(--space-3);
  border-radius: var(--radius-control);
  color: var(--ink-2);
  font-weight: 500;
  font-size: var(--text-md);
  text-decoration: none;
  white-space: nowrap;
  transition:
    color var(--dur-fast) ease,
    background-color var(--dur-fast) ease;

  @include hover {
    color: var(--ink);
    background: var(--hover-wash);
  }

  &.router-link-exact-active {
    color: var(--ink);
    font-weight: 600;
    background: var(--selected-wash);
  }

  &:focus-visible {
    outline-offset: 2px;
  }
}

.tabs__icon {
  width: 1.125rem;
  height: 1.125rem;
  stroke-width: 1.75;
}

// Narrow desktops and tablets: icons only (the label stays for assistive technology and as a
// tooltip-free accessible name), so the search keeps its width and the tools stay visible.
@media (max-width: 1199.98px) {
  .tabs:not(.tabs--compact) {
    .tabs__link {
      padding: 0 var(--space-2);
      width: 2.5rem;
      justify-content: center;
    }

    .tabs__label {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  }
}

.tabs--compact {
  height: auto;
  gap: 0;
  padding: 2px;
  border-radius: var(--radius-control);
  background: var(--paper-sunk);
  box-shadow: inset 0 0 0 var(--rule) var(--rule-color);

  .tabs__link {
    flex: 1;
    justify-content: center;
    height: 2rem;
    border-radius: calc(var(--radius-control) - 2px);
    font-size: var(--text-sm);

    &::after {
      display: none;
    }

    &.router-link-exact-active {
      background: var(--paper-raised);
      box-shadow:
        0 0 0 var(--rule) var(--rule-color),
        0 1px 2px rgb(0 0 0 / 0.08);
    }
  }
}
</style>
