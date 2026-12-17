<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { useI18n, type MessageKey } from '@/i18n'
import { useNetwork } from '@/stores/network'
import type { ServiceCalendar, StationTimetable } from '@/data/timetable'
import type { NetworkLine, NetworkVariant } from '@/data/network'
import { item } from '@/domain/assert'
import { addDays, clockAt, dateAt, fromIso, toIso } from '@/domain/serviceTime'
import {
  dayDepartures,
  dayKind,
  type DayKind,
  type Departure,
  type DepartureFilter,
  type DirectionGroup,
} from '@/domain/timetable'
import IconButton from '@/components/ui/IconButton.vue'
import LinePlate from '@/components/network/LinePlate.vue'

/** The timetable of one service day: first and last trains per direction, and every departure. */
const props = defineProps<{
  calendar: ServiceCalendar
  timetable: StationTimetable
  variants: ReadonlyMap<string, NetworkVariant>
  filter: DepartureFilter
  directions: { group: DirectionGroup; label: string }[]
  now: number
}>()
const { t, locale } = useI18n()
const network = useNetwork()
const lineById = (id: string): NetworkLine | undefined => network.lines.find((l) => l.id === id)

const date = ref(dateAt(props.now))
const isoDate = computed({
  get: () => toIso(date.value),
  // Clearing the field sends an empty value: keep the date.
  set: (iso: string) => {
    if (/^\d{4}-\d\d-\d\d$/.test(iso)) date.value = fromIso(iso)
  },
})

const format = (value: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale.value, { ...options, timeZone: 'UTC' }).format(
    new Date(`${toIso(value)}T12:00:00Z`),
  )
const dayName = computed(() => {
  const name = format(date.value, { weekday: 'long', day: 'numeric', month: 'long' })
  return name.charAt(0).toLocaleUpperCase(locale.value) + name.slice(1)
})

const KIND: Record<DayKind, MessageKey> = {
  usual: 'departures.kindUsual',
  holiday: 'departures.kindHoliday',
  special: 'departures.kindSpecial',
  none: 'departures.noService',
  before: 'departures.notYet',
  after: 'departures.expired',
}
const kind = computed(() => dayKind(props.calendar, date.value))
const runs = computed(() => ['usual', 'holiday', 'special'].includes(kind.value))
const kindText = computed(() =>
  t(KIND[kind.value], {
    date: format(kind.value === 'before' ? props.calendar.validFrom : props.calendar.validTo, {
      dateStyle: 'long',
    }),
  }),
)

const departures = computed(() =>
  dayDepartures(props.timetable, props.calendar, props.variants, date.value, props.filter),
)

const ends = computed(() =>
  props.directions.flatMap(({ group, label }) => {
    const list = departures.value.filter((d) => group.variants.has(d.variant))
    return list.length
      ? [{ id: group.id, label, trains: [item(list, 0), item(list, list.length - 1)] }]
      : []
  }),
)

interface Hour {
  id: string
  hour: string
  /** Set on the first hour past midnight: the calendar day those trains run on. */
  nextDay: string | null
  list: Departure[]
}
const hours = computed(() => {
  const out: Hour[] = []
  for (const d of departures.value) {
    const day = dateAt(d.at)
    const hour = clockAt(d.at).slice(0, 2)
    const id = `${day}-${hour}`
    const current = out[out.length - 1]
    if (current?.id === id) current.list.push(d)
    else {
      const turned = day !== date.value && !out.some((h) => h.nextDay)
      out.push({ id, hour, nextDay: turned ? format(day, { weekday: 'long' }) : null, list: [d] })
    }
  }
  return out
})

/** Only open hours are rendered: a busy station has over 700 departures a day. */
const open = ref(new Set<string>())
watch(
  () => [date.value, props.filter],
  () => {
    const current = `${dateAt(props.now)}-${clockAt(props.now).slice(0, 2)}`
    open.value = new Set(hours.value.some((h) => h.id === current) ? [current] : [])
  },
  { immediate: true },
)
function toggle(id: string) {
  const next = new Set(open.value)
  if (!next.delete(id)) next.add(id)
  open.value = next
}
</script>

<template>
  <div class="day">
    <div class="day__pick">
      <IconButton
        :label="t('departures.previousDay')"
        :disabled="date <= calendar.validFrom"
        @click="date = addDays(date, -1)"
      >
        <ChevronLeft aria-hidden="true" />
      </IconButton>
      <input
        v-model="isoDate"
        type="date"
        class="day__date tabular"
        :aria-label="t('departures.date')"
        :min="toIso(calendar.validFrom)"
        :max="toIso(calendar.validTo)"
      />
      <IconButton
        :label="t('departures.nextDay')"
        :disabled="date >= calendar.validTo"
        @click="date = addDays(date, 1)"
      >
        <ChevronRight aria-hidden="true" />
      </IconButton>
    </div>
    <p class="day__name" role="status">
      <strong>{{ dayName }}</strong>
      <span class="day__kind">{{ kindText }}</span>
    </p>

    <template v-if="departures.length">
      <table class="ends" :aria-label="t('departures.endsTitle')">
        <thead>
          <tr>
            <th scope="col">{{ t('departures.direction') }}</th>
            <th scope="col">{{ t('departures.first') }}</th>
            <th scope="col">{{ t('departures.lastTrain') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="end in ends" :key="end.id">
            <th scope="row">{{ end.label }}</th>
            <td v-for="(d, i) in end.trains" :key="i">
              <span class="ends__time tabular">{{ clockAt(d.at) }}</span>
              <LinePlate
                size="sm"
                :ref-label="lineById(d.line)?.ref ?? ''"
                :color="lineById(d.line)?.color ?? ''"
                :text-color="lineById(d.line)?.textColor ?? ''"
              />
            </td>
          </tr>
        </tbody>
      </table>

      <ol class="hours" :aria-label="t('departures.hoursLabel')">
        <li v-for="h in hours" :key="h.id">
          <p v-if="h.nextDay" class="hours__next">
            {{ t('departures.afterMidnight', { day: h.nextDay }) }}
          </p>
          <button
            type="button"
            class="hours__head"
            :aria-expanded="open.has(h.id)"
            @click="toggle(h.id)"
          >
            <span class="hours__hour tabular">{{ h.hour }}<span class="hours__unit">h</span></span>
            <span class="hours__count">{{
              h.list.length === 1
                ? t('departures.countOne')
                : t('departures.count', { n: h.list.length })
            }}</span>
            <ChevronDown aria-hidden="true" />
          </button>
          <ol v-if="open.has(h.id)" class="times">
            <li v-for="d in h.list" :key="d.key" class="times__row">
              <span class="times__at tabular">{{ clockAt(d.at) }}</span>
              <LinePlate
                size="sm"
                :ref-label="lineById(d.line)?.ref ?? ''"
                :color="lineById(d.line)?.color ?? ''"
                :text-color="lineById(d.line)?.textColor ?? ''"
              />
              <span>{{ network.stationName(d.destination) }}</span>
            </li>
          </ol>
        </li>
      </ol>
    </template>
    <p v-else-if="runs" class="day__empty">
      {{ t(filter.line || filter.variants ? 'departures.noneForFilter' : 'departures.noneHere') }}
    </p>
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.day {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-3);
}

.day__pick {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: var(--space-1);
}

.day__date {
  width: 100%;
  min-width: 0;
  height: 2.5rem;
  padding: 0 var(--space-3);
  border: 0;
  border-radius: var(--radius-control);
  background: var(--paper-sunk);
  box-shadow: inset 0 0 0 var(--rule) var(--rule-strong);
  font-size: var(--text-md);
  font-weight: 600;
}

.day__name {
  display: grid;
  font-size: var(--text-sm);
}

.day__kind,
.day__empty {
  color: var(--ink-2);
  font-size: var(--text-sm);
  text-wrap: pretty;
}

.ends {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--text-sm);

  th,
  td {
    padding: var(--space-2) var(--space-3) var(--space-2) 0;
    border-bottom: var(--rule) solid var(--rule-color);
    text-align: left;
    vertical-align: top;
  }

  thead th {
    padding-top: 0;
    color: var(--ink-2);
    font-size: var(--text-xs);
    font-weight: 500;
  }

  tbody th {
    font-weight: 500;
    text-wrap: pretty;
  }

  td {
    white-space: nowrap;
  }

  th:last-child,
  td:last-child {
    padding-right: 0;
  }
}

.ends__time {
  margin-right: 0.375rem;
  font-size: var(--text-md);
  font-weight: 700;
}

.hours,
.times {
  margin: 0;
  padding: 0;
  list-style: none;
}

.hours__next {
  padding: var(--space-3) 0 var(--space-1);
  color: var(--ink-2);
  font-size: var(--text-xs);
}

.hours__head {
  display: grid;
  grid-template-columns: 3rem 1fr auto;
  align-items: center;
  gap: var(--space-2);
  width: calc(100% + 2 * var(--space-2));
  min-height: 2.5rem;
  margin: 0 calc(-1 * var(--space-2));
  padding: 0 var(--space-2);
  border: 0;
  border-radius: var(--radius-control);
  background: none;
  text-align: left;
  transition: background-color var(--dur-fast) ease;

  svg {
    width: 1rem;
    height: 1rem;
    color: var(--ink-2);
    transition: transform var(--dur-fast) var(--ease-out);
  }

  &[aria-expanded='true'] svg {
    transform: rotate(180deg);
  }

  @include hover {
    background: var(--hover-wash);
  }

  &:active {
    background: var(--press-wash);
  }
}

.hours__hour {
  font-family: var(--font-plate);
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1;
}

.hours__unit {
  margin-left: 0.125rem;
  color: var(--ink-2);
  font-size: var(--text-sm);
  font-weight: 500;
}

.hours__count {
  color: var(--ink-2);
  font-size: var(--text-sm);
}

.times {
  padding-bottom: var(--space-3);
}

.times__row {
  display: grid;
  grid-template-columns: 3rem auto minmax(0, 1fr);
  align-items: center;
  gap: var(--space-2);
  padding: 0.1875rem 0;
  font-size: var(--text-sm);
}

.times__at {
  font-weight: 700;
}

@include below(tablet) {
  .hours__head {
    min-height: 2.75rem;
  }
}
</style>
