<script setup lang="ts">
import { useI18n } from '@/i18n'

/**
 * Legend of the network grammar (DESIGN.md, «Red»), drawn in ink only: it explains how lines are
 * read without standing for any one line, so no line colour is used here.
 */
const { t } = useI18n()
</script>

<template>
  <section class="legend" aria-labelledby="legend-title">
    <h3 id="legend-title" class="legend__title">{{ t('network.legendTitle') }}</h3>
    <ul class="legend__list">
      <li class="legend__item">
        <svg viewBox="0 0 56 24" aria-hidden="true">
          <path d="M4 12h48" class="rail" />
        </svg>
        <span>{{ t('network.legendLine') }}</span>
      </li>
      <li class="legend__item">
        <svg viewBox="0 0 56 24" aria-hidden="true">
          <path d="M4 12h48" class="rail" />
          <circle cx="28" cy="12" r="5" class="node" />
        </svg>
        <span>{{ t('network.legendStation') }}</span>
      </li>
      <li class="legend__item">
        <svg viewBox="0 0 56 24" aria-hidden="true">
          <path d="M4 8.5h48M4 15.5h48" class="rail rail--thin" />
          <rect x="20" y="3" width="16" height="18" rx="8" class="node" />
        </svg>
        <span>{{ t('network.legendInterchange') }}</span>
      </li>
      <li class="legend__item">
        <svg viewBox="0 0 56 24" aria-hidden="true">
          <path d="M4 15h48" class="rail" />
          <path d="M16 15c10 0 10-10 20-10h16" class="rail rail--branch" />
          <circle cx="12" cy="15" r="3.6" class="node" />
        </svg>
        <span>{{ t('network.legendBranch') }}</span>
      </li>
      <li class="legend__item">
        <svg viewBox="0 0 56 24" aria-hidden="true">
          <path d="M4 7.5h48" class="rail rail--thin" />
          <path d="M4 12h48" class="rail rail--thin rail--mid" />
          <path d="M4 16.5h48" class="rail rail--thin rail--soft" />
        </svg>
        <span>{{ t('network.legendShared') }}</span>
      </li>
      <li class="legend__item">
        <svg viewBox="0 0 56 24" aria-hidden="true">
          <path d="M4 12h48" class="rail" />
          <path d="M4 12h48" class="rail rail--core" />
        </svg>
        <span>{{ t('network.legendTunnel') }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped lang="scss">
.legend__title {
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--ink);
}

.legend__list {
  display: grid;
  gap: var(--space-1);
  margin: var(--space-3) 0 0;
  padding: 0;
  list-style: none;
}

.legend__item {
  display: grid;
  grid-template-columns: 3.5rem 1fr;
  align-items: center;
  gap: var(--space-3);
  min-height: 2rem;
  font-size: var(--text-sm);
  color: var(--ink-2);

  svg {
    width: 3.5rem;
    height: 1.5rem;
    overflow: visible;
  }
}

.rail {
  fill: none;
  stroke: var(--ink);
  stroke-width: 4;
  stroke-linecap: round;

  &--thin {
    stroke-width: 3;
  }

  &--mid {
    stroke: var(--ink-2);
  }

  &--soft {
    stroke: var(--ink-3);
  }

  &--branch {
    stroke: var(--ink-2);
  }

  // Underground: the line keeps its edge and lightens its core, as on the map.
  &--core {
    stroke: color-mix(in srgb, var(--ink) 45%, var(--paper));
    stroke-width: 2;
  }
}

.node {
  fill: var(--paper);
  stroke: var(--ink);
  stroke-width: 2.5;
}
</style>
