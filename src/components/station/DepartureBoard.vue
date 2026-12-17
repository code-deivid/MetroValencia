<script setup lang="ts">
import { useI18n } from '@/i18n'
import { useNetwork } from '@/stores/network'
import { clockAt } from '@/domain/serviceTime'
import { minutesUntil, type Departure } from '@/domain/timetable'
import type { NetworkLine } from '@/data/network'
import ModeIcon from '@/components/network/ModeIcon.vue'

/**
 * The next departures as a station display: a block in the colour of the line, where the train ends
 * and, above all, how long until it leaves. It is the timetable, and says so: no live data.
 */
defineProps<{
  departures: Departure[]
  now: number
  loading: boolean
  skeletons: number
  empty: string
  /** First departure of the next day, when there are few or none left today. */
  following: string | null
  note: string | null
}>()
const { t } = useI18n()
const network = useNetwork()
const lineById = (id: string): NetworkLine | undefined => network.lines.find((l) => l.id === id)

/** «4 min», «1 h 05 min»: figures and units apart, so the figures can be large. */
function countdown(at: number, now: number): { figure: string; unit: string }[] {
  const minutes = minutesUntil(at, now)
  if (minutes < 1) return [{ figure: '<1', unit: 'min' }]
  if (minutes < 60) return [{ figure: String(minutes), unit: 'min' }]
  return [
    { figure: String(Math.floor(minutes / 60)), unit: 'h' },
    { figure: String(minutes % 60).padStart(2, '0'), unit: 'min' },
  ]
}

function spokenLine(id: string): string {
  const line = lineById(id)
  return t(line?.mode === 'tram' ? 'departures.tramLine' : 'departures.metroLine', {
    ref: line?.ref ?? id,
  })
}
</script>

<template>
  <div class="board" :aria-busy="loading">
    <p class="board__head">
      <span>{{ t('departures.scheduled') }}</span>
      <span class="board__clock tabular">
        <span class="visually-hidden">{{ t('departures.clock') }}</span>
        {{ clockAt(now) }}
      </span>
    </p>
    <p v-if="note" class="board__note">{{ note }}</p>

    <div v-if="loading" class="board__rows" role="status">
      <span class="visually-hidden">{{ t('departures.loading') }}</span>
      <div v-for="i in skeletons" :key="i" class="row" aria-hidden="true">
        <span class="row__line" />
        <span class="row__bar" />
      </div>
    </div>

    <TransitionGroup
      v-else-if="departures.length"
      tag="ol"
      name="row"
      class="board__rows"
      :aria-label="t('departures.listLabel')"
    >
      <li v-for="d in departures" :key="d.key" class="row">
        <span
          class="row__line"
          :style="{
            '--line-bg': lineById(d.line)?.color,
            '--line-fg': lineById(d.line)?.textColor,
          }"
        >
          <span class="visually-hidden">{{ spokenLine(d.line) }}</span>
          <span class="row__ref tabular" aria-hidden="true">{{ lineById(d.line)?.ref }}</span>
          <ModeIcon :mode="lineById(d.line)?.mode ?? 'metro'" />
        </span>
        <span class="row__text">
          <span class="row__name">{{ network.stationName(d.destination) }}</span>
          <span class="row__time tabular">
            <span class="row__clock">{{ clockAt(d.at) }}</span>
            <span v-if="d.last" class="row__last">{{ t('departures.last') }}</span>
          </span>
        </span>
        <span class="row__wait tabular">
          <span v-for="part in countdown(d.at, now)" :key="part.unit" class="row__part">
            <span class="row__figure">{{ part.figure }}</span>
            <span class="row__unit">{{ part.unit }}</span>
          </span>
        </span>
      </li>
    </TransitionGroup>
    <p v-else class="board__empty">{{ empty }}</p>

    <p v-if="!loading && following" class="board__following">{{ following }}</p>
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

// The one ink surface of the app: an object with its own ground, like the displays of a station.
.board {
  --board-ink-2: rgb(255 255 255 / 0.72);
  --board-rule: rgb(255 255 255 / 0.14);

  overflow: hidden;
  border-radius: var(--radius-control);
  background: var(--ink);
  color: var(--paper);
}

.board__head {
  display: flex;
  justify-content: space-between;
  padding: var(--space-2) var(--space-3);
  color: var(--board-ink-2);
  font-size: var(--text-xs);
  font-weight: 500;
}

.board__clock {
  color: var(--paper);
  font-weight: 600;
}

.board__note,
.board__following,
.board__empty {
  padding: var(--space-2) var(--space-3);
  border-top: var(--rule) solid var(--board-rule);
  font-size: var(--text-sm);
  text-wrap: pretty;
}

.board__following {
  color: var(--board-ink-2);
}

.board__empty {
  padding-block: var(--space-4);
  font-weight: 600;
}

.board__rows {
  position: relative;
  margin: 0;
  padding: 0;
  list-style: none;
}

.row {
  display: grid;
  grid-template-columns: 3.75rem minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--space-3);
  width: 100%;
  min-height: 3.5rem;
  padding-right: var(--space-3);
  border-top: var(--rule) solid var(--board-rule);
  background: var(--ink);
}

.row__line {
  display: flex;
  align-items: center;
  align-self: stretch;
  justify-content: center;
  gap: 0.3125rem;
  background: var(--line-bg, rgb(255 255 255 / 0.08));
  color: var(--line-fg);

  svg {
    width: 1.125rem;
    height: 1.125rem;
    stroke-width: 2;
  }
}

.row__ref {
  font-family: var(--font-plate);
  font-size: 1.375rem;
  font-weight: 700;
  line-height: 1;
}

.row__text {
  display: grid;
  gap: 0.125rem;
  padding: var(--space-2) 0;
}

.row__name {
  font-size: var(--text-md);
  font-weight: 600;
  line-height: 1.2;
  text-wrap: balance;
}

.row__time {
  display: flex;
  flex-wrap: wrap;
  column-gap: var(--space-2);
  color: var(--board-ink-2);
  font-size: var(--text-sm);
  line-height: 1.2;
}

.row__last {
  color: var(--paper);
  font-weight: 600;
}

.row__wait {
  display: inline-flex;
  align-items: baseline;
  gap: 0.375rem;
}

.row__part {
  display: inline-flex;
  align-items: baseline;
  gap: 0.1875rem;
}

.row__figure {
  font-family: var(--font-plate);
  font-size: 2.125rem;
  font-weight: 700;
  line-height: 1;
}

// Over an hour away: the clock time matters more than the wait.
.row__part:not(:only-child) .row__figure {
  font-size: 1.5rem;
}

.row__unit {
  color: var(--board-ink-2);
  font-size: var(--text-xs);
  font-weight: 500;
}

.row__bar {
  width: 60%;
  height: 0.75rem;
  border-radius: 4px;
  background: rgb(255 255 255 / 0.1);
}

// Once a minute at most: the train that has left fades out and the rest move up into place.
.row-move {
  transition: transform var(--dur-panel) var(--ease-out);
}

.row-leave-active {
  position: absolute;
  transition: opacity var(--dur-fast) var(--ease-out);
}

.row-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .row-move {
    transition: none;
  }
}
</style>
