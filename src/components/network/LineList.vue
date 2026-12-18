<script setup lang="ts">
import { computed } from 'vue'
import { ChevronRight } from 'lucide-vue-next'
import { useI18n } from '@/i18n'
import { useNetwork } from '@/stores/network'
import { useExplore } from '@/stores/explore'
import { useUi } from '@/stores/ui'
import { useScreens } from '@/composables/useScreens'
import type { LineMode, NetworkLine } from '@/data/network'
import LinePlate from './LinePlate.vue'
import ModeIcon from './ModeIcon.vue'

/**
 * The ten commercial lines, metro and tram apart, with their main destinations. The mode is said
 * once, in the heading of each group. Choosing a line focuses it on the map.
 */
const { t } = useI18n()
const network = useNetwork()
const explore = useExplore()
const ui = useUi()
const screens = useScreens()

/**
 * Desktop: the line opens in the side panel (its diagram), as before. Phone: the list has done its
 * job, so it folds away and the line is shown at once on the map or the plan, framed and in its
 * colour; the selection bar opens its diagram again.
 */
async function choose(id: string) {
  if (!ui.compact) return explore.toggleLine(id)
  await screens.close()
  explore.selectLine(id)
}

const modeName = (mode: LineMode) => t(mode === 'metro' ? 'network.modeMetro' : 'network.modeTram')

const groups = computed(() =>
  (['metro', 'tram'] as const).map((mode) => ({
    mode,
    lines: network.lines.filter((l) => l.mode === mode),
  })),
)

function side(ids: string[]): string {
  return ids.map((id) => network.stationName(id)).join(' / ')
}

function label(line: NetworkLine): string {
  return t('network.lineLabel', {
    ref: line.ref,
    from: side(line.destinations[0]),
    to: side(line.destinations[1]),
    mode: modeName(line.mode),
  })
}
</script>

<template>
  <div class="lines" role="group" :aria-label="t('network.linesLabel')">
    <section v-for="group in groups" :key="group.mode" class="lines__group">
      <h3 :id="`lines-${group.mode}`" class="lines__mode">
        <ModeIcon :mode="group.mode" />{{ modeName(group.mode) }}
      </h3>
      <ul class="lines__list" :aria-labelledby="`lines-${group.mode}`">
        <li v-for="line in group.lines" :key="line.id">
          <button
            type="button"
            class="lines__item"
            :aria-label="label(line)"
            :aria-pressed="explore.lineId === line.id"
            @click="choose(line.id)"
          >
            <LinePlate :ref-label="line.ref" :color="line.color" />
            <span class="lines__route" aria-hidden="true">
              {{ side(line.destinations[0]) }}<span class="lines__sep"> – </span
              >{{ side(line.destinations[1]) }}
            </span>
            <ChevronRight class="lines__go" aria-hidden="true" />
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.lines {
  display: grid;
  gap: var(--space-4);
  padding-top: var(--space-2);
}

.lines__group {
  display: grid;
  gap: var(--space-1);
}

.lines__mode {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--ink);
  font-size: var(--text-md);
  font-weight: 700;

  svg {
    width: 1.25rem;
    height: 1.25rem;
    // Centred over the plates below.
    margin-left: 0.25rem;
    margin-right: 0.25rem;
    stroke-width: 2;
  }
}

.lines__list {
  display: grid;
  margin: 0 calc(-1 * var(--space-2));
  padding: 0;
  list-style: none;
}

// Rows without rules: the plates make the rhythm.
.lines__item {
  display: grid;
  grid-template-columns: 1.75rem 1fr auto;
  align-items: center;
  gap: var(--space-3);
  width: 100%;
  min-height: 2.25rem;
  padding: 0.1875rem var(--space-2);
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: inherit;
  text-align: left;
  transition: background-color var(--dur-fast) ease;

  @media (pointer: coarse) {
    min-height: 2.75rem;
  }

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

.lines__route {
  min-width: 0;
  color: var(--ink);
  font-size: var(--text-sm);
  font-weight: 600;
  line-height: 1.25;
  text-wrap: pretty;
}

.lines__sep {
  color: var(--ink-3);
  font-weight: 400;
}

.lines__go {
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
