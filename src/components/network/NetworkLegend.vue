<script setup lang="ts">
import { ChevronDown } from 'lucide-vue-next'
import { useI18n } from '@/i18n'

/**
 * Legend of the network grammar (DESIGN.md, «Red»), drawn in ink only: it explains how lines are
 * read without standing for any one line, so no line colour is used here.
 */
const { t } = useI18n()
</script>

<template>
  <!-- Folded by default: the map explains itself; the grammar is there for whoever asks. -->
  <details class="legend">
    <summary class="legend__title">
      {{ t('network.legendTitle') }}
      <ChevronDown class="legend__chevron" aria-hidden="true" />
    </summary>
    <ul class="legend__list">
      <li class="legend__item">
        <svg viewBox="0 0 56 24" aria-hidden="true"><path d="M4 12h48" class="rail" /></svg>
        <span>{{ t('network.legendMetro') }}</span>
      </li>
      <li class="legend__item">
        <svg viewBox="0 0 56 24" aria-hidden="true">
          <path d="M4 12h48" class="rail rail--tram" />
        </svg>
        <span>{{ t('network.legendTram') }}</span>
      </li>
      <li class="legend__item">
        <svg viewBox="0 0 56 24" aria-hidden="true">
          <path d="M4 12h48" class="rail" />
          <circle cx="28" cy="12" r="4.5" class="node" />
        </svg>
        <span>{{ t('network.legendStation') }}</span>
      </li>
      <li class="legend__item">
        <svg viewBox="0 0 56 24" aria-hidden="true">
          <path d="M4 8h48" class="rail" />
          <path d="M4 16h48" class="rail rail--soft" />
          <rect x="22.5" y="2.5" width="11" height="19" rx="5.5" class="node node--shared" />
          <circle cx="28" cy="8" r="2.75" class="dot" />
          <circle cx="28" cy="16" r="2.75" class="dot dot--soft" />
        </svg>
        <span>{{ t('network.legendShared') }}</span>
      </li>
      <li class="legend__item">
        <svg viewBox="0 0 56 24" aria-hidden="true">
          <path d="M4 8h48" class="rail" />
          <path d="M4 16h48" class="rail rail--soft" />
          <rect x="21.5" y="1.5" width="13" height="21" rx="6.5" class="node" />
          <circle cx="28" cy="8" r="2.75" class="dot" />
          <circle cx="28" cy="16" r="2.75" class="dot dot--soft" />
        </svg>
        <span>{{ t('network.legendInterchange') }}</span>
      </li>
      <li class="legend__item">
        <svg viewBox="0 0 56 24" aria-hidden="true">
          <path d="M4 12h48" class="rail" />
          <path d="M4 12h48" class="rail rail--core" />
        </svg>
        <span>{{ t('network.legendTunnel') }}</span>
      </li>
      <li class="legend__item">
        <svg viewBox="0 0 56 24" aria-hidden="true">
          <path d="M11 12h34" class="walk" />
          <circle cx="6" cy="12" r="4.5" class="node" />
          <circle cx="50" cy="12" r="4.5" class="node" />
        </svg>
        <span>{{ t('network.legendWalk') }}</span>
      </li>
      <li class="legend__item">
        <svg viewBox="0 0 56 24" aria-hidden="true">
          <path d="M4 12h44" class="rail rail--special" />
          <path d="M4 12h44" class="rail rail--special-core" />
          <circle cx="48" cy="12" r="4.5" class="node" />
        </svg>
        <span>{{ t('network.legendSpecial') }}</span>
      </li>
    </ul>
  </details>
</template>

<style scoped lang="scss">
.legend__title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 2.25rem;
  margin: 0 calc(-1 * var(--space-2));
  padding: 0 var(--space-2);
  border-radius: var(--radius-control);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--ink);
  list-style: none;
  cursor: pointer;
  transition: background-color var(--dur-fast) ease;

  &::-webkit-details-marker {
    display: none;
  }

  @media (hover: hover) {
    &:hover {
      background: var(--hover-wash);
    }
  }
}

.legend__chevron {
  width: 1rem;
  height: 1rem;
  color: var(--ink-2);
  transition: transform var(--dur-fast) var(--ease-out);

  .legend[open] & {
    transform: rotate(180deg);
  }
}

.legend__list {
  display: grid;
  gap: var(--space-1);
  margin: var(--space-2) 0 0;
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
  stroke-width: 5;
  stroke-linecap: round;

  &--tram {
    stroke-width: 3.25;
  }

  &--soft {
    stroke: var(--ink-3);
  }

  // Special service only: two fine rules with the ground between them, as on the plan and map.
  &--special {
    stroke-width: 5.5;
    stroke-linecap: butt;
  }

  &--special-core {
    stroke: var(--paper);
    stroke-width: 2.5;
    stroke-linecap: butt;
  }

  // Underground: a light thread inside the line, as on the map.
  &--core {
    stroke: color-mix(in srgb, var(--paper) 62%, var(--ink));
    stroke-width: 1.25;
  }
}

.walk {
  fill: none;
  stroke: var(--ink-2);
  stroke-width: 2;
  stroke-dasharray: 4.5 3.5;
}

.node {
  fill: var(--paper);
  stroke: var(--ink);
  stroke-width: 2.5;

  &--shared {
    stroke-width: 1.25;
  }
}

.dot {
  fill: var(--ink);

  &--soft {
    fill: var(--ink-3);
  }
}
</style>
