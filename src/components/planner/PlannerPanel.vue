<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  PanelLeftClose,
  ArrowUpDown,
  Route,
  Info,
  Ban,
  X,
  Search,
  CalendarClock,
  Clock,
  TriangleAlert,
  Share2,
} from 'lucide-vue-next'
import { useI18n } from '@/i18n'
import { useUi } from '@/stores/ui'
import { useNetwork } from '@/stores/network'
import { useExplore } from '@/stores/explore'
import type { SearchResult } from '@/domain/search'
import type { Journey } from '@/domain/planner'
import { clockAt, dateAt, fromIso, MINUTE, toIso } from '@/domain/serviceTime'
import { useJourneySummary } from '@/composables/useJourneySummary'
import { useScreens } from '@/composables/useScreens'
import PanelHeader from '@/components/ui/PanelHeader.vue'
import IconButton from '@/components/ui/IconButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import WalkIcon from '@/components/ui/WalkIcon.vue'
import StationCombobox from '@/components/search/StationCombobox.vue'
import LinePlate from '@/components/network/LinePlate.vue'
import JourneyDiagram from './JourneyDiagram.vue'
import PreviewControls from './PreviewControls.vue'
import JourneyNotices from './JourneyNotices.vue'
import { usePlannerShare } from '@/composables/usePlannerShare'

/**
 * Journey planner: origin and destination among the 143 stations, a departure time (now or a
 * chosen day and time), itineraries on the scheduled trips of the GTFS (domain/schedulePlanner),
 * a diagram of the chosen one and the itinerary drawn on the map. Times are always labelled as
 * scheduled: nothing here is live. Without the timetable file it falls back to the theoretical
 * itinerary, said so.
 */
defineProps<{ variant?: 'panel' | 'sheet' }>()
const { t, locale } = useI18n()
const ui = useUi()
const network = useNetwork()
const explore = useExplore()

const originName = computed(() => (explore.origin ? network.stationName(explore.origin) : ''))
const destinationName = computed(() =>
  explore.destination ? network.stationName(explore.destination) : '',
)

const journeys = computed<Journey[]>(() =>
  explore.result?.status === 'ok' ? explore.result.journeys : [],
)

function pick(set: (id: string | null) => void) {
  return (result: SearchResult) => {
    if (result.kind === 'station') set(result.station.id)
  }
}

const { minutes, walkingMinutes, transfers, legLines, duration } = useJourneySummary()

// When to leave -------------------------------------------------------------------------------

const whenMode = computed<'now' | 'at'>({
  get: () => explore.departure.mode,
  set: (mode) => {
    if (mode === explore.departure.mode) return
    const now = Date.now()
    explore.setDeparture(
      mode === 'now' ? { mode } : { mode, date: dateAt(now), time: clockAt(now) },
    )
  },
})
const whenDate = computed({
  get: () => (explore.departure.mode === 'at' ? toIso(explore.departure.date) : ''),
  // Clearing the field sends an empty value: keep the date.
  set: (iso: string) => {
    if (explore.departure.mode !== 'at' || !/^\d{4}-\d\d-\d\d$/.test(iso)) return
    explore.setDeparture({ ...explore.departure, date: fromIso(iso) })
  },
})
const whenTime = computed({
  get: () => (explore.departure.mode === 'at' ? explore.departure.time : ''),
  set: (time: string) => {
    if (explore.departure.mode !== 'at' || !/^\d\d:\d\d$/.test(time)) return
    explore.setDeparture({ ...explore.departure, time })
  },
})
/** The published validity bounds the date field, once the timetables are known. */
const validity = computed(() => explore.scheduleCalendar)
// Choosing a day fetches the timetables (a few KiB): the field can then show their limits.
watch(whenMode, (mode) => {
  if (mode === 'at') void explore.ensureSchedule()
})

// Times on screen -----------------------------------------------------------------------------

const dayFormat = (at: number, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale.value, { ...options, timeZone: 'Europe/Madrid' }).format(at)
const dateFormat = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale.value, { ...options, timeZone: 'UTC' }).format(
    new Date(`${toIso(date)}T12:00:00Z`),
  )

/** «Saliendo ahora, viernes 18 de diciembre a las 09:00». */
const requested = computed(() => {
  const at = explore.requestedAt
  if (at === null) return null
  const day = dayFormat(at, { weekday: 'long', day: 'numeric', month: 'long' })
  return t(explore.requestedMode === 'now' ? 'planner.requestedNow' : 'planner.requestedAt', {
    day,
    time: clockAt(at),
  })
})

/** The short day of an option that leaves on a later service day («sáb 19»). */
const nextDayLabel = (j: Journey) =>
  j.schedule?.nextDay
    ? dateFormat(j.schedule.serviceDate, { weekday: 'short', day: 'numeric' })
    : ''

/** How long until the first train, said for the active itinerary. */
const startNote = computed(() => {
  const s = explore.journey?.schedule
  if (!s) return null
  const first = explore.journey?.legs[0]
  const wait = Math.round((s.depart - s.requested) / MINUTE)
  if (s.nextDay)
    return t('planner.nextDay', {
      day: dateFormat(s.serviceDate, { weekday: 'long', day: 'numeric', month: 'long' }),
      time: clockAt(s.depart),
    })
  if (first?.kind === 'walk') return t('planner.walkNow')
  if (wait >= 60) return t('planner.noTrainsUntil', { time: clockAt(s.depart) })
  if (explore.requestedMode === 'now')
    return wait <= 0 ? t('planner.leavesNow') : t('planner.leavesIn', { n: wait })
  return wait <= 0 ? t('planner.leavesNow') : t('planner.leavesAfter', { n: wait })
})

const TAG_KEYS = {
  recommended: 'planner.tagRecommended',
  fastest: 'planner.tagFastest',
  fewest: 'planner.tagFewest',
} as const

const { share, shareState, shareHint } = usePlannerShare(dayFormat)

const noneText = computed(() => {
  const r = explore.result
  if (r?.status !== 'none') return { title: t('planner.noneTitle'), body: t('planner.noneRoute') }
  if (r.reason === 'disconnected')
    return { title: t('planner.noneTitle'), body: t('planner.noneDisconnected') }
  if (r.reason === 'no-service')
    return { title: t('planner.noneTitleService'), body: t('planner.noneService') }
  if (r.reason === 'out-of-range') {
    const c = explore.scheduleCalendar
    const long = (d: string) => dateFormat(d, { dateStyle: 'long' })
    return {
      title: t('planner.noneTitleRange'),
      body: c ? t('planner.noneRange', { from: long(c.validFrom), to: long(c.validTo) }) : '',
    }
  }
  return { title: t('planner.noneTitle'), body: t('planner.noneRoute') }
})

// «Ir hasta aquí» with no origin yet: the cursor waits in the origin field (after the phone's
// screen has slid in, so the keyboard does not push a moving page).
const originField = ref<InstanceType<typeof StationCombobox> | null>(null)
function askOrigin() {
  if (!ui.askOrigin) return
  ui.askOrigin = false
  if (explore.origin) return
  window.setTimeout(() => originField.value?.focus(), ui.compact ? 320 : 0)
}
onMounted(askOrigin)
watch(() => ui.askOrigin, askOrigin)

const screens = useScreens()
const blockerText = computed(() => (explore.searchBlocker === 'same' ? t('planner.same') : null))
/** Official site, for the programme of special services (link only, nothing copied). */
const OPERATOR_URL = 'https://www.metrovalencia.es/'

/**
 * «Buscar trayecto»: calculates, then on the phone folds the keyboard and the planner away so the
 * itinerary is on the map (or the plan) at once, framed and animated. The selection bar keeps a
 * summary that opens the directions again. With no itinerary the screen stays, with the reason.
 */
async function search() {
  if (explore.searchBlocker || explore.searching) return
  const result = await explore.search()
  if (result?.status !== 'ok' || !ui.compact) return
  ;(document.activeElement as HTMLElement | null)?.blur?.()
  void screens.close()
}
</script>

<template>
  <div class="panel-body">
    <PanelHeader v-if="variant !== 'sheet'" :title="t('planner.title')">
      <template #icon><Route /></template>
      <IconButton :label="t('panel.collapse')" @click="ui.toggleLeftPanel(false)">
        <PanelLeftClose aria-hidden="true" />
      </IconButton>
    </PanelHeader>

    <div class="panel-section">
      <div class="form">
        <div class="form__rail" aria-hidden="true">
          <span class="form__node form__node--origin" />
          <span class="form__line" />
          <span class="form__node form__node--destination" />
        </div>
        <div class="form__fields">
          <StationCombobox
            ref="originField"
            variant="field"
            :label="t('planner.originLabel')"
            :placeholder="t('planner.originPlaceholder')"
            :value="originName"
            @select="pick(explore.setOrigin)($event)"
            @clear="explore.setOrigin(null)"
          />
          <StationCombobox
            variant="field"
            :label="t('planner.destinationLabel')"
            :placeholder="t('planner.destinationPlaceholder')"
            :value="destinationName"
            @select="pick(explore.setDestination)($event)"
            @clear="explore.setDestination(null)"
          />
        </div>
        <IconButton
          class="form__swap"
          :label="t('planner.swap')"
          :disabled="!explore.origin && !explore.destination"
          @click="explore.swap()"
        >
          <ArrowUpDown aria-hidden="true" />
        </IconButton>
      </div>
      <div class="when" data-testid="planner-when">
        <SegmentedControl
          v-model="whenMode"
          size="sm"
          :label="t('planner.whenLabel')"
          :options="[
            { value: 'now', label: t('planner.leaveNow') },
            { value: 'at', label: t('planner.leaveAt') },
          ]"
        />
        <div v-if="whenMode === 'at'" class="when__fields">
          <label class="when__field">
            <span class="when__label">{{ t('planner.dateLabel') }}</span>
            <input
              v-model="whenDate"
              type="date"
              class="when__input tabular"
              data-testid="planner-date"
              :min="validity ? toIso(validity.validFrom) : undefined"
              :max="validity ? toIso(validity.validTo) : undefined"
            />
          </label>
          <label class="when__field">
            <span class="when__label">{{ t('planner.timeLabel') }}</span>
            <input
              v-model.lazy="whenTime"
              type="time"
              class="when__input tabular"
              data-testid="planner-time"
            />
          </label>
        </div>
      </div>
      <button
        type="button"
        class="form__search"
        data-testid="planner-search"
        :disabled="explore.searchBlocker !== null"
        :aria-busy="explore.searching"
        :aria-describedby="blockerText || explore.specialStop ? 'planner-blocker' : undefined"
        @click="search"
      >
        <Search aria-hidden="true" />{{
          explore.searching ? t('planner.loadingSchedule') : t('planner.search')
        }}
      </button>
      <p v-if="blockerText" id="planner-blocker" class="form__blocker" role="status">
        {{ blockerText }}
      </p>
      <div
        v-else-if="explore.specialStop"
        id="planner-blocker"
        class="notice notice--special"
        role="status"
        data-testid="planner-special"
      >
        <CalendarClock aria-hidden="true" />
        <p>
          <strong>{{ t('planner.specialTitle', { name: explore.specialStop.name }) }}</strong>
          {{ t('planner.specialBody') }}
          <a :href="OPERATOR_URL" target="_blank" rel="noopener">{{ t('planner.specialLink') }}</a>.
        </p>
      </div>
      <div class="form__foot">
        <p class="form__hint">{{ t('planner.mapHint') }}</p>
        <button
          v-if="explore.origin || explore.destination"
          type="button"
          class="form__clear"
          @click="explore.clearPlan()"
        >
          <X aria-hidden="true" />{{ t('planner.clear') }}
        </button>
      </div>
    </div>

    <div class="panel-section panel-section--ruled results" aria-live="polite">
      <template v-if="!explore.result">
        <!-- With a special-service station chosen, the notice above already says why. -->
        <EmptyState
          v-if="explore.searchBlocker !== 'special'"
          :title="
            explore.searchBlocker === null ? t('planner.readyTitle') : t('planner.emptyTitle')
          "
          :body="explore.searchBlocker === null ? t('planner.readyBody') : t('planner.emptyBody')"
        >
          <template #icon><Route /></template>
        </EmptyState>
      </template>

      <p v-else-if="explore.result.status === 'same'" class="results__message">
        {{ t('planner.same') }}
      </p>

      <EmptyState
        v-else-if="explore.result.status === 'none' || explore.result.status === 'unknown'"
        :title="noneText.title"
        :body="noneText.body"
      >
        <template #icon><Ban /></template>
      </EmptyState>

      <template v-else>
        <!-- Scheduled times, never live: said before any time is shown. -->
        <div
          v-if="explore.journey?.schedule"
          class="notice"
          role="note"
          data-testid="planner-scheduled"
        >
          <Clock aria-hidden="true" />
          <p>
            <strong>{{ t('planner.scheduled') }}.</strong> {{ t('planner.scheduledBody') }}
          </p>
        </div>
        <div v-else class="notice" role="note">
          <Info aria-hidden="true" />
          <p>
            <strong>{{ t('planner.theoretical') }}.</strong>
            {{
              explore.scheduleStatus === 'error'
                ? t('planner.theoreticalOffline')
                : t('planner.theoreticalBody')
            }}
          </p>
        </div>
        <p v-if="requested" class="results__requested">{{ requested }}</p>

        <div
          v-if="journeys.length > 1"
          class="options"
          role="radiogroup"
          :aria-label="t('planner.optionsLabel')"
        >
          <button
            v-for="(j, i) in journeys"
            :key="i"
            type="button"
            class="option"
            role="radio"
            :aria-checked="explore.activeJourney === i"
            @click="explore.chooseJourney(i)"
          >
            <span v-if="j.schedule" class="option__times tabular">
              <strong>{{ clockAt(j.schedule.depart) }}</strong>
              <span class="option__arrow" aria-hidden="true">→</span>
              {{ clockAt(j.schedule.arrive) }}
              <span v-if="j.schedule.nextDay" class="tag">{{ nextDayLabel(j) }}</span>
              <span v-if="j.schedule.last" class="tag tag--last">{{ t('planner.last') }}</span>
              <span v-if="j.schedule.tags.length" class="option__kinds">
                <span
                  v-for="tag in j.schedule.tags"
                  :key="tag"
                  class="kind"
                  :class="`kind--${tag}`"
                  >{{ t(TAG_KEYS[tag]) }}</span
                >
              </span>
            </span>
            <span class="option__plates" aria-hidden="true">
              <template v-for="(line, k) in legLines(j)" :key="k">
                <span v-if="k" class="option__sep">›</span>
                <LinePlate v-if="line" size="sm" :ref-label="line.ref" :color="line.color" />
                <WalkIcon v-else class="option__walk" />
              </template>
            </span>
            <span class="option__meta">
              <template v-if="j.schedule"
                >{{ t('planner.duration', { n: duration(j) }) }} ·
              </template>
              {{ transfers(j) }}
              <template v-if="j.seconds && !j.schedule">
                · {{ t('planner.minutes', { n: minutes(j) }) }}</template
              >
              <template v-if="j.walkSeconds">
                · {{ t('planner.walking', { n: walkingMinutes(j) }) }}</template
              >
            </span>
            <span class="visually-hidden">{{ t('planner.option', { n: i + 1 }) }}</span>
          </button>
        </div>

        <div v-if="explore.journey?.schedule" class="summary" data-testid="planner-summary">
          <p class="summary__main">
            <strong class="tabular">{{
              t('planner.times', {
                depart: clockAt(explore.journey.schedule.depart),
                arrive: clockAt(explore.journey.schedule.arrive),
              })
            }}</strong>
            <span :title="t('planner.durationHint')">{{
              t('planner.duration', { n: duration(explore.journey) })
            }}</span>
            <span>{{ transfers(explore.journey) }}</span>
            <span v-if="explore.journey.stops">{{
              t('planner.stops', { n: explore.journey.stops })
            }}</span>
          </p>
          <p v-if="startNote" class="summary__start">{{ startNote }}</p>
          <p v-if="explore.journey.schedule.last" class="summary__hint">
            <span class="tag tag--last">{{ t('planner.last') }}</span>
            {{ t('planner.lastBody') }}
          </p>
          <p v-if="explore.journey.schedule.unconfirmed.length" class="summary__warn">
            <TriangleAlert aria-hidden="true" />{{ t('planner.walkUnconfirmed') }}
          </p>
          <JourneyNotices :ids="explore.journey.schedule.notices" planned />
        </div>

        <div v-else-if="explore.journey" class="summary">
          <p class="summary__main">
            <strong v-if="explore.journey.seconds" :title="t('planner.minutesHint')">{{
              t('planner.minutes', { n: minutes(explore.journey) })
            }}</strong>
            <strong v-if="explore.journey.walkSeconds">{{
              t('planner.walking', { n: walkingMinutes(explore.journey) })
            }}</strong>
            <span>{{ transfers(explore.journey) }}</span>
            <span v-if="explore.journey.stops">{{
              t('planner.stops', { n: explore.journey.stops })
            }}</span>
          </p>
          <p v-if="explore.journey.seconds" class="summary__hint">
            {{ t('planner.minutesHint') }}
          </p>
          <p v-if="explore.journey.occasional" class="summary__hint">
            {{ t('planner.occasional') }}
          </p>
        </div>

        <div v-if="explore.journey" class="actions">
          <PreviewControls />
          <div class="share">
            <button
              type="button"
              class="button button--quiet share__button"
              data-testid="planner-share"
              @click="share"
            >
              <Share2 aria-hidden="true" />{{ t('planner.share') }}
            </button>
            <p class="share__hint" role="status">
              {{
                shareState === 'copied'
                  ? t('planner.shareCopied')
                  : shareState === 'failed'
                    ? t('planner.shareFailed')
                    : shareHint
              }}
            </p>
          </div>
        </div>

        <JourneyDiagram v-if="explore.journey" :journey="explore.journey" />

        <p v-if="explore.trackStatus === 'loading'" class="results__message" role="status">
          {{ t('planner.loadingTrack') }}
        </p>
        <p v-else-if="explore.trackStatus === 'error'" class="results__message" role="alert">
          {{ t('planner.trackError') }}
        </p>
      </template>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/panel' as *;
@use '@/styles/tokens' as *;

.form {
  display: grid;
  grid-template-columns: 1rem 1fr auto;
  align-items: center;
  gap: var(--space-2);
}

.form__rail {
  display: grid;
  justify-items: center;
  align-self: stretch;
  grid-template-rows: 2.375rem 1fr 2.375rem;
  padding: 0;
}

.form__node {
  align-self: center;
  width: 0.75rem;
  height: 0.75rem;
  border-radius: 50%;

  &--origin {
    box-shadow: inset 0 0 0 3px var(--ink);
  }

  &--destination {
    background: var(--ink);
  }
}

.form__line {
  width: 2px;
  margin: -0.25rem 0;
  background: repeating-linear-gradient(var(--ink-3) 0 3px, transparent 3px 6px);
}

.form__fields {
  display: grid;
  gap: var(--space-2);
  min-width: 0;
}

.form__search {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  width: 100%;
  min-height: 2.75rem;
  margin-top: var(--space-3);
  border: 0;
  border-radius: var(--radius-control);
  background: var(--ink);
  color: var(--paper-raised);
  font-size: var(--text-md);
  font-weight: 600;
  transition:
    transform 120ms var(--ease-out),
    background-color var(--dur-fast) ease;

  svg {
    width: 1.0625rem;
    height: 1.0625rem;
    stroke-width: 2.1;
  }

  &:active:not(:disabled) {
    transform: scale(0.98);
  }

  &:disabled {
    background: var(--paper-sunk);
    box-shadow: inset 0 0 0 var(--rule) var(--rule-color);
    color: var(--ink-3);
    cursor: not-allowed;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: background-color var(--dur-fast) ease;

    &:active:not(:disabled) {
      transform: none;
    }
  }
}

// When to leave: a segmented switch; a chosen day and time open two native fields under it.
.when {
  display: grid;
  justify-items: start;
  gap: var(--space-2);
  margin-top: var(--space-3);
}

.when__fields {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
  gap: var(--space-2);
  width: 100%;
}

.when__field {
  display: grid;
  gap: 0.125rem;
  min-width: 0;
}

.when__label {
  color: var(--ink-2);
  font-size: var(--text-xs);
  font-weight: 600;
}

.when__input {
  width: 100%;
  min-width: 0;
  height: 2.5rem;
  padding: 0 var(--space-3);
  border: 0;
  border-radius: var(--radius-control);
  background: var(--paper-sunk);
  box-shadow: inset 0 0 0 var(--rule) var(--rule-strong);
  color: var(--ink);
  // 16 px or more: iOS does not zoom the page into the field.
  font-size: max(1rem, var(--text-md));
  font-weight: 600;

  &:focus-visible {
    outline: 2px solid var(--focus-ring);
    outline-offset: 1px;
  }
}

.form__blocker {
  margin-top: var(--space-2);
  color: var(--ink-2);
  font-size: var(--text-xs);
}

.form__foot {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
  margin-top: var(--space-3);
}

.form__hint {
  color: var(--ink-2);
  font-size: var(--text-xs);
  text-wrap: pretty;
}

.form__clear {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: var(--space-1);
  padding: var(--space-1) var(--space-2);
  border: 0;
  border-radius: var(--radius-control);
  background: none;
  color: var(--ink);
  font-size: var(--text-xs);
  font-weight: 600;

  svg {
    width: 0.875rem;
    height: 0.875rem;
    stroke-width: 2;
  }

  @include hover {
    background: var(--hover-wash);
  }
}

.results {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
  align-content: start;
}

.results__requested {
  margin-top: calc(-1 * var(--space-2));
  color: var(--ink-2);
  font-size: var(--text-xs);
  font-weight: 600;
}

.results__message {
  color: var(--ink-2);
  font-size: var(--text-sm);
}

.notice {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--space-2);
  padding: var(--space-3);
  border-radius: var(--radius-control);
  background: var(--paper-sunk);
  color: var(--ink-2);
  font-size: var(--text-xs);
  text-wrap: pretty;

  svg {
    width: 0.9375rem;
    height: 0.9375rem;
    margin-top: 0.0625rem;
    stroke-width: 2;
  }

  strong {
    color: var(--ink);
  }

  a {
    color: var(--ink);
    text-underline-offset: 0.15em;
  }
}

// A station with a special service only: said right under the button it disables.
.notice--special {
  margin-top: var(--space-2);
  font-size: var(--text-sm);

  strong {
    display: block;
    margin-bottom: var(--space-1);
  }
}

.options {
  display: grid;
  gap: var(--space-1);
}

.option {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-1) var(--space-3);
  min-height: 2.5rem;
  padding: var(--space-2) var(--space-3);
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  box-shadow: inset 0 0 0 var(--rule) var(--rule-color);
  color: var(--ink);
  text-align: left;

  @include hover {
    box-shadow: inset 0 0 0 var(--rule) var(--rule-strong);
  }

  &[aria-checked='true'] {
    background: var(--selected-wash);
    box-shadow: inset 0 0 0 1.5px var(--ink);
  }
}

// Scheduled option: departure and arrival first, on a line of their own.
.option__times {
  display: flex;
  flex-basis: 100%;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.375rem;
  color: var(--ink-2);
  font-size: var(--text-md);
  font-weight: 600;

  strong {
    color: var(--ink);
    font-weight: 700;
  }
}

.option__arrow {
  color: var(--ink-3);
}

// Small labels on a time: another day, the last departure.
.tag {
  align-self: center;
  padding: 0.0625rem 0.375rem;
  border-radius: 999px;
  background: var(--paper-sunk);
  box-shadow: inset 0 0 0 var(--rule) var(--rule-strong);
  color: var(--ink);
  font-size: var(--text-xs);
  font-weight: 600;
  white-space: nowrap;
}

.tag--last {
  background: var(--ink);
  box-shadow: none;
  color: var(--paper-raised);
}

// What sets an option apart, when it really is different: in words, quiet.
.option__kinds {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  margin-left: auto;
}

.kind {
  padding: 0.0625rem 0.375rem;
  border-radius: 999px;
  box-shadow: inset 0 0 0 var(--rule) var(--rule-strong);
  color: var(--ink-2);
  font-size: var(--text-xs);
  font-weight: 600;
  white-space: nowrap;
}

.kind--recommended {
  background: var(--paper-raised);
  box-shadow: inset 0 0 0 1px var(--ink);
  color: var(--ink);
}

.actions {
  display: grid;
  gap: var(--space-2);
}

.share {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-3);
}

.share__button svg {
  width: 1rem;
  height: 1rem;
}

.share__hint {
  flex: 1 1 12rem;
  margin: 0;
  color: var(--ink-2);
  font-size: var(--text-xs);
}

.option__plates {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}

.option__walk {
  width: 1.125rem;
  height: 1.125rem;
}

.option__sep {
  color: var(--ink-3);
  font-weight: 600;
}

.option__meta {
  color: var(--ink-2);
  font-size: var(--text-xs);
  font-weight: 600;
}

.summary {
  display: grid;
  gap: var(--space-1);
}

.summary__main {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-1) var(--space-3);
  color: var(--ink-2);
  font-size: var(--text-sm);
  font-weight: 600;

  strong {
    color: var(--ink);
    font-size: var(--text-lg);
    font-weight: 700;
  }
}

.summary__start {
  color: var(--ink);
  font-size: var(--text-sm);
  font-weight: 600;
  text-wrap: pretty;
}

.summary__warn {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--space-2);
  margin-top: var(--space-1);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-control);
  background: var(--paper-sunk);
  color: var(--ink);
  font-size: var(--text-xs);
  text-wrap: pretty;

  svg {
    width: 0.9375rem;
    height: 0.9375rem;
    margin-top: 0.0625rem;
    stroke-width: 2;
  }
}

.summary__hint {
  color: var(--ink-3);
  font-size: var(--text-xs);
  text-wrap: pretty;
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
