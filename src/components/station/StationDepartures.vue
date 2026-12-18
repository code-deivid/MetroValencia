<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { Clock } from 'lucide-vue-next'
import { useI18n, type MessageKey } from '@/i18n'
import { useNetwork } from '@/stores/network'
import { useNow } from '@/composables/useNow'
import { loadTimetable, type ServiceCalendar, type StationTimetable } from '@/data/timetable'
import type { NetworkLine, NetworkVariant } from '@/data/network'
import { serviceIndex } from '@/domain/service'
import { clockAt, dateAt, toIso } from '@/domain/serviceTime'
import {
  dayKind,
  directionGroups,
  firstDepartureAfter,
  mainDestinations,
  upcomingDepartures,
  type DayKind,
  type DepartureFilter,
} from '@/domain/timetable'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import LinePlate from '@/components/network/LinePlate.vue'
import DepartureBoard from './DepartureBoard.vue'
import DayTimetable from './DayTimetable.vue'

/**
 * Departures of a station: the next ones, as on the displays travellers read in the station, or the
 * whole timetable of a date. Scheduled times of the official GTFS, loaded when the card opens; they
 * are presented as a timetable, never as live information.
 */
const props = defineProps<{ stationId: string }>()
const { t, locale } = useI18n()
const network = useNetwork()
const now = useNow()

const PAGE = 6

const data = shallowRef<{ calendar: ServiceCalendar; timetable: StationTimetable } | null>(null)
const failed = ref(false)

async function load() {
  failed.value = false
  try {
    data.value = await loadTimetable(network.data?.baseUrl ?? '', props.stationId)
  } catch (error) {
    if (import.meta.env.DEV) console.warn('[timetable]', error)
    failed.value = true
  }
}
// The card is created again for each station (AppShell, :key), so one load is enough.
void load()

const variants = computed<ReadonlyMap<string, NetworkVariant>>(() =>
  network.data ? serviceIndex(network.data).variants : new Map(),
)

// ── Filters ─────────────────────────────────────────────────────────────────────────────────
const view = ref<'next' | 'day'>('next')
const line = ref<string | null>(null)
const direction = ref('')
const shown = ref(PAGE)

const groups = computed(() => (network.data ? directionGroups(props.stationId, network.data) : []))
const lines = computed<NetworkLine[]>(() => {
  const here = new Set(groups.value.flatMap((g) => g.destinations.map((d) => d.line)))
  return network.lines.filter((l) => here.has(l.id))
})
const directions = computed(() =>
  groups.value
    .filter((g) => !line.value || g.destinations.some((d) => d.line === line.value))
    .map((group) => ({
      group,
      label: mainDestinations(group, line.value).map(network.stationName).join(' · '),
    })),
)
const chosen = computed(() => directions.value.find((d) => d.group.id === direction.value) ?? null)
const filter = computed<DepartureFilter>(() => ({
  line: line.value,
  variants: chosen.value?.group.variants ?? null,
}))

function pickLine(id: string | null) {
  line.value = id
  shown.value = PAGE
  // The chosen direction may not exist for this line.
  if (!chosen.value) direction.value = ''
}

// ── Next departures ─────────────────────────────────────────────────────────────────────────
const utc = (date: string) => new Date(`${toIso(date)}T12:00:00Z`)
const dayName = (date: string) =>
  new Intl.DateTimeFormat(locale.value, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(utc(date))
const longDate = (date: string) =>
  new Intl.DateTimeFormat(locale.value, { dateStyle: 'long', timeZone: 'UTC' }).format(utc(date))

const today = computed(() => dateAt(now.value))
const upcoming = computed(() =>
  data.value && view.value === 'next'
    ? upcomingDepartures(
        data.value.timetable,
        data.value.calendar,
        variants.value,
        now.value,
        filter.value,
      )
    : [],
)
/** When the list runs out, the first train of the next day with service. */
const following = computed(() => {
  if (!data.value || view.value !== 'next' || upcoming.value.length >= PAGE) return null
  const first = firstDepartureAfter(
    data.value.timetable,
    data.value.calendar,
    variants.value,
    today.value,
    filter.value,
  )
  if (!first) return null
  return t('departures.following', {
    day: dayName(dateAt(first.at)),
    time: clockAt(first.at),
    name: network.stationName(first.destination),
  })
})

const kind = computed<DayKind | null>(() =>
  data.value ? dayKind(data.value.calendar, today.value) : null,
)
const KIND_NOTE: Partial<Record<DayKind, MessageKey>> = {
  holiday: 'departures.todayHoliday',
  special: 'departures.todaySpecial',
}
const todayNote = computed(() => {
  const key = kind.value ? KIND_NOTE[kind.value] : undefined
  return key ? t(key) : null
})

const emptyMessage = computed(() => {
  const calendar = data.value?.calendar
  if (!calendar) return ''
  if (kind.value === 'after') return t('departures.expired', { date: longDate(calendar.validTo) })
  if (kind.value === 'before') return t('departures.notYet', { date: longDate(calendar.validFrom) })
  return t('departures.ended')
})

const published = computed(() => {
  const date = network.data?.manifest.sources.gtfs.napUpdated
  return date ? longDate(date.replace(/-/g, '')) : ''
})
</script>

<template>
  <section class="departures" :aria-label="t('departures.title')">
    <div class="departures__head">
      <h3 class="departures__title"><Clock aria-hidden="true" />{{ t('departures.title') }}</h3>
      <SegmentedControl
        v-model="view"
        size="sm"
        :label="t('departures.viewLabel')"
        :options="[
          { value: 'next', label: t('departures.viewNext') },
          { value: 'day', label: t('departures.viewDay') },
        ]"
      />
    </div>

    <div v-if="lines.length > 1 || directions.length > 1" class="filters">
      <div
        v-if="lines.length > 1"
        class="filters__lines"
        role="group"
        :aria-label="t('departures.lineFilter')"
      >
        <button
          type="button"
          class="filters__line filters__line--all"
          :aria-pressed="line === null"
          @click="pickLine(null)"
        >
          {{ t('departures.allLines') }}
        </button>
        <button
          v-for="l in lines"
          :key="l.id"
          type="button"
          class="filters__line"
          :aria-pressed="line === l.id"
          :aria-label="t('departures.onlyLine', { ref: l.ref })"
          @click="pickLine(line === l.id ? null : l.id)"
        >
          <LinePlate :ref-label="l.ref" :color="l.color" />
        </button>
      </div>
      <select
        v-if="directions.length > 1"
        v-model="direction"
        class="filters__direction"
        :aria-label="t('departures.directionFilter')"
        @change="shown = PAGE"
      >
        <option value="">{{ t('departures.allDirections') }}</option>
        <option v-for="d in directions" :key="d.group.id" :value="d.group.id">
          {{ t('departures.towards', { names: d.label }) }}
        </option>
      </select>
    </div>

    <div v-if="failed" class="departures__error" role="alert">
      <p>{{ t('departures.error') }}</p>
      <button type="button" class="button button--quiet" @click="load">
        {{ t('departures.retry') }}
      </button>
    </div>

    <template v-else-if="view === 'next'">
      <DepartureBoard
        :key="`${line}|${direction}`"
        :departures="upcoming.slice(0, shown)"
        :now="now"
        :loading="!data"
        :skeletons="PAGE"
        :empty="emptyMessage"
        :following="following"
        :note="todayNote"
      />
      <button
        v-if="upcoming.length > shown"
        type="button"
        class="departures__more"
        @click="shown += PAGE"
      >
        {{ t('departures.more') }}
      </button>
    </template>

    <DayTimetable
      v-else-if="data"
      :calendar="data.calendar"
      :timetable="data.timetable"
      :variants="variants"
      :filter="filter"
      :directions="chosen ? [chosen] : directions"
      :now="now"
    />

    <p class="departures__source">{{ t('departures.source', { date: published }) }}</p>
  </section>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.departures {
  display: grid;
  // Long destinations wrap inside the rows, they never widen the card.
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-3);
}

.departures__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.departures__title {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-sm);
  font-weight: 700;

  svg {
    width: 0.9375rem;
    height: 0.9375rem;
    color: var(--ink-2);
    stroke-width: 2;
  }
}

.filters {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-2);
}

.filters__lines {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
}

.filters__line {
  display: inline-grid;
  place-items: center;
  min-width: 2.375rem;
  height: 2.25rem;
  padding: 0 var(--space-1);
  border: 0;
  border-radius: var(--radius-control);
  background: none;
  font-size: var(--text-sm);
  font-weight: 600;
  transition: background-color var(--dur-fast) ease;

  &--all {
    padding: 0 var(--space-3);
  }

  @include hover {
    background: var(--hover-wash);
  }

  &:active {
    background: var(--press-wash);
  }

  &[aria-pressed='true'] {
    background: var(--selected-wash);
    box-shadow: inset 0 0 0 1.5px var(--ink);
  }
}

.filters__direction {
  width: 100%;
  height: 2.5rem;
  padding: 0 var(--space-3);
  border: 0;
  border-radius: var(--radius-control);
  background: var(--paper-sunk);
  box-shadow: inset 0 0 0 var(--rule) var(--rule-strong);
  font-size: var(--text-sm);
  font-weight: 500;
  text-overflow: ellipsis;
}

.departures__more {
  justify-self: center;
  min-height: 2.25rem;
  padding: 0 var(--space-3);
  border: 0;
  border-radius: var(--radius-control);
  background: none;
  font-size: var(--text-sm);
  font-weight: 600;
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 0.2em;

  @include hover {
    background: var(--hover-wash);
  }
}

.departures__error {
  display: grid;
  justify-items: start;
  gap: var(--space-3);
  padding: var(--space-4);
  border-radius: var(--radius-control);
  background: var(--paper-sunk);
  font-size: var(--text-sm);
}

.departures__source {
  color: var(--ink-2);
  font-size: var(--text-xs);
  text-wrap: pretty;
}

@include touch {
  .filters__line {
    min-width: 2.75rem;
    height: 2.75rem;
  }

  .filters__direction,
  .departures__more {
    min-height: 2.75rem;
  }

  // «Próximas | Por día»: a 44 px target with the control's own 2 px frame.
  :deep(.segmented__option) {
    height: 2.5rem;
  }
}
</style>
