<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import { useI18n } from '@/i18n'
import { useNetwork } from '@/stores/network'
import { useExplore } from '@/stores/explore'
import type { NetworkLine } from '@/data/network'
import LinePlate from './LinePlate.vue'

/** The ten commercial lines with their main destinations. Choosing one focuses it on the map. */
const { t } = useI18n()
const network = useNetwork()
const explore = useExplore()

function side(ids: string[]): string {
  return ids.map((id) => network.stationName(id)).join(' / ')
}

function label(line: NetworkLine): string {
  return t('network.lineLabel', {
    ref: line.ref,
    from: side(line.destinations[0]),
    to: side(line.destinations[1]),
    mode: t(line.mode === 'metro' ? 'network.modeMetro' : 'network.modeTram'),
  })
}
</script>

<template>
  <ul class="lines" :aria-label="t('network.linesLabel')">
    <li v-for="line in network.lines" :key="line.id">
      <button
        type="button"
        class="lines__item"
        :aria-label="label(line)"
        :aria-pressed="explore.lineId === line.id"
        :style="{ '--line': line.color }"
        @click="explore.toggleLine(line.id)"
      >
        <LinePlate :ref-label="line.ref" :color="line.color" :text-color="line.textColor" />
        <span class="lines__text" aria-hidden="true">
          <span class="lines__route">
            <span>{{ side(line.destinations[0]) }}</span>
            <span class="lines__sep">–</span>
            <span>{{ side(line.destinations[1]) }}</span>
          </span>
          <span class="lines__mode">{{
            t(line.mode === 'metro' ? 'network.modeMetro' : 'network.modeTram')
          }}</span>
        </span>
        <ChevronRight class="lines__go" aria-hidden="true" />
      </button>
    </li>
  </ul>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.lines {
  display: grid;
  margin: 0 calc(-1 * var(--space-2));
  padding: 0;
  list-style: none;
}

// Rows without rules, as in the reference: the plates make the rhythm.
.lines__item {
  display: grid;
  grid-template-columns: 1.75rem 1fr auto;
  align-items: start;
  gap: var(--space-3);
  width: 100%;
  padding: 0.4375rem var(--space-2);
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: inherit;
  text-align: left;
  transition: background-color var(--dur-fast) ease;

  @include hover {
    background: var(--hover-wash);

    .lines__go {
      opacity: 1;
    }
  }

  &:active {
    background: var(--press-wash);
  }
}

.lines__text {
  display: grid;
  gap: 0.0625rem;
  min-width: 0;
  padding-top: 0.0625rem;
}

.lines__route {
  color: var(--ink);
  font-size: var(--text-sm);
  font-weight: 600;
  line-height: 1.3;
  text-wrap: pretty;
}

.lines__sep {
  padding: 0 0.3em;
  color: var(--ink-3);
  font-weight: 400;
}

.lines__mode {
  color: var(--ink-2);
  font-size: var(--text-xs);
}

.lines__go {
  align-self: center;
  width: 1rem;
  height: 1rem;
  color: var(--ink-3);
  opacity: 0;
  stroke-width: 2;
  transition: opacity var(--dur-fast) ease;

  @media (hover: none) {
    opacity: 1;
  }
}
</style>
