<script setup lang="ts">
import { useI18n } from '@/i18n'
import { useNetwork } from '@/stores/network'
import { clockAt } from '@/domain/serviceTime'
import { minutesUntil, type Departure } from '@/domain/timetable'
import type { NetworkLine } from '@/data/network'
import ModeIcon from '@/components/network/ModeIcon.vue'
import LinePlate from '@/components/network/LinePlate.vue'
import StationName from './StationName.vue'

/**
 * The next departures as a quiet list on paper: the line plate and its mode, where the train ends,
 * its scheduled time and, on the right, how long until it leaves. It is the timetable, and says so:
 * no live data. The line's colour lives in its plate only.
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
        <span class="row__line">
          <span class="visually-hidden">{{ spokenLine(d.line) }}</span>
          <LinePlate
            aria-hidden="true"
            :ref-label="lineById(d.line)?.ref ?? d.line"
            :color="lineById(d.line)?.color ?? '#55565a'"
          />
          <ModeIcon class="row__mode" :mode="lineById(d.line)?.mode ?? 'metro'" />
        </span>
        <span class="row__text">
          <StationName :id="d.destination" class="row__name" />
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

// A list on paper, like the rest of the card: a hairline frame and soft rules between rows.
.board {
  overflow: hidden;
  border-radius: var(--radius-control);
  background: var(--paper-raised);
  box-shadow: inset 0 0 0 var(--rule) var(--rule-color);
  color: var(--ink);
}

.board__head {
  display: flex;
  justify-content: space-between;
  padding: var(--space-2) var(--space-3);
  color: var(--ink-2);
  font-size: var(--text-xs);
  font-weight: 500;
}

.board__clock {
  color: var(--ink);
  font-weight: 600;
}

.board__note,
.board__following,
.board__empty {
  padding: var(--space-2) var(--space-3);
  border-top: var(--rule) solid var(--rule-color);
  font-size: var(--text-sm);
  text-wrap: pretty;
}

.board__note,
.board__following {
  color: var(--ink-2);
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
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--space-3);
  width: 100%;
  min-height: 3.5rem;
  padding: var(--space-2) var(--space-3);
  border-top: var(--rule) solid var(--rule-color);
  background: var(--paper-raised);
}

.row__line {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  min-width: 3.25rem;
}

.row__mode {
  width: 1.125rem;
  height: 1.125rem;
  color: var(--ink-2);
  stroke-width: 1.9;
}

.row__text {
  display: grid;
  gap: 0.125rem;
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
  color: var(--ink-2);
  font-size: var(--text-sm);
  line-height: 1.2;
}

.row__last {
  color: var(--ink);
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
  font-size: 1.75rem;
  font-weight: 700;
  line-height: 1;
}

// Over an hour away: the clock time matters more than the wait.
.row__part:not(:only-child) .row__figure {
  font-size: 1.25rem;
}

.row__unit {
  color: var(--ink-2);
  font-size: var(--text-xs);
  font-weight: 500;
}

.row__bar {
  width: 60%;
  height: 0.75rem;
  border-radius: 4px;
  background: var(--paper-sunk);
}

// Skeleton plate.
div.row .row__line {
  width: 1.75rem;
  min-width: 0;
  height: 1.5rem;
  border-radius: var(--radius-plate);
  background: var(--paper-sunk);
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
