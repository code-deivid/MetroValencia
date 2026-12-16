<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { useI18n } from '@/i18n'

defineProps<{ compact?: boolean }>()
const { t } = useI18n()
const items = [
  { to: { name: 'map' }, key: 'nav.map' },
  { to: { name: 'planner' }, key: 'nav.planner' },
  { to: { name: 'future' }, key: 'nav.future' },
] as const
</script>

<template>
  <nav class="tabs" :class="{ 'tabs--compact': compact }" :aria-label="t('nav.label')">
    <RouterLink v-for="item in items" :key="item.key" :to="item.to" class="tabs__link">
      {{ t(item.key) }}
    </RouterLink>
  </nav>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.tabs {
  display: flex;
  align-items: stretch;
  gap: var(--space-1);
  height: 100%;
}

.tabs__link {
  position: relative;
  display: inline-flex;
  align-items: center;
  padding: 0 var(--space-3);
  color: var(--ink-2);
  font-weight: 500;
  font-size: var(--text-md);
  text-decoration: none;
  white-space: nowrap;
  transition: color var(--dur-fast) ease;

  &::after {
    content: '';
    position: absolute;
    left: var(--space-3);
    right: var(--space-3);
    bottom: -1px;
    height: 2px;
    background: var(--ink);
    transform: scaleX(0);
    transition: transform var(--dur-panel) var(--ease-out);
  }

  @include hover {
    color: var(--ink);
  }

  &.router-link-exact-active {
    color: var(--ink);
    font-weight: 600;

    &::after {
      transform: scaleX(1);
    }
  }

  &:focus-visible {
    outline-offset: -4px;
    border-radius: var(--radius-control);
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
