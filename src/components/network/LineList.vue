<script setup lang="ts">
import { useI18n } from '@/i18n'
import { useNetwork } from '@/stores/network'
import type { NetworkLine } from '@/data/network'
import LinePlate from './LinePlate.vue'

/** The ten commercial lines with their main destinations. Selection arrives in Phase 2.3. */
const { t } = useI18n()
const network = useNetwork()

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
    <li v-for="line in network.lines" :key="line.id" class="lines__item" :aria-label="label(line)">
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
    </li>
  </ul>
</template>

<style scoped lang="scss">
.lines {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
}

.lines__item {
  display: grid;
  grid-template-columns: 1.75rem 1fr;
  align-items: start;
  gap: var(--space-3);
  padding: var(--space-2) 0;

  & + & {
    box-shadow: inset 0 1px 0 var(--rule-color);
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
</style>
