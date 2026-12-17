<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import { useI18n } from '@/i18n'
import { useNetwork } from '@/stores/network'
import { useExplore } from '@/stores/explore'
import { usePreferences } from '@/stores/preferences'
import { mainRide, type Journey, type JourneyLeg } from '@/domain/planner'
import type { NetworkLine } from '@/data/network'
import { lineColours } from '@/map/style/network'
import { PALETTES } from '@/map/style/palettes'
import LinePlate from '@/components/network/LinePlate.vue'

/**
 * Vertical itinerary diagram (Git-Graph grammar): a rail in the colour of each line, a node per
 * station. Origin, transfers and destination are key nodes; the stations in between fold away.
 * A transfer is a station where you get off one train and board another: the rail changes colour
 * there, it never continues as if the same train changed line.
 */
const props = defineProps<{ journey: Journey }>()
const { t } = useI18n()
const network = useNetwork()
const explore = useExplore()
const prefs = usePreferences()

const open = ref<Set<number>>(new Set())

const lineById = (id: string): NetworkLine | undefined =>
  network.data?.lines.find((l) => l.id === id)

const legs = computed(() =>
  props.journey.legs.map((leg: JourneyLeg) => {
    const ride = mainRide(leg)
    const line = lineById(ride.line)
    const colours = line ? lineColours(line, PALETTES[prefs.resolvedTheme]) : null
    return {
      leg,
      ride,
      line,
      color: colours?.fill ?? 'var(--ink-2)',
      contour: colours?.contour ?? 'var(--ink-2)',
      others: leg.options.slice(1).filter((o) => !o.occasional || ride.occasional),
      between: ride.stops.slice(1, -1),
      minutes: Math.max(1, Math.round(ride.seconds / 60)),
    }
  }),
)

function toggle(i: number) {
  const next = new Set(open.value)
  if (next.has(i)) next.delete(i)
  else next.add(i)
  open.value = next
}

function towards(ids: string[]) {
  return ids
    .slice(0, 2)
    .map((id) => network.stationName(id))
    .join(', ')
}

function locate(id: string) {
  explore.selectStation(id)
}
</script>

<template>
  <ol class="diagram" :aria-label="t('planner.diagramLabel')">
    <template v-for="(item, i) in legs" :key="i">
      <!-- Boarding station: origin, or the transfer where the previous train is left. -->
      <li
        class="row row--station"
        :class="i === 0 ? 'row--origin' : 'row--transfer'"
        :style="{
          '--in': legs[i - 1]?.color,
          '--in-contour': legs[i - 1]?.contour,
          '--out': item.color,
          '--out-contour': item.contour,
        }"
      >
        <span class="gutter" aria-hidden="true">
          <span v-if="i > 0" class="rail rail--in" />
          <span class="rail rail--out" />
          <span class="node node--key" />
        </span>
        <div class="row__body">
          <p class="row__action">
            {{ i === 0 ? t('planner.depart') : t('planner.transferHere') }}
          </p>
          <button type="button" class="row__station" @click="locate(item.leg.from)">
            {{ network.stationName(item.leg.from) }}
          </button>
        </div>
      </li>

      <!-- The ride: which line, towards where, how many stops. -->
      <li class="row row--ride" :style="{ '--out': item.color, '--out-contour': item.contour }">
        <span class="gutter" aria-hidden="true"><span class="rail rail--through" /></span>
        <div class="row__body ride">
          <p class="ride__line">
            <LinePlate
              v-if="item.line"
              :ref-label="item.line.ref"
              :color="item.line.color"
              :text-color="item.line.textColor"
            />
            <span class="ride__what">
              <strong>{{
                i === 0
                  ? t('planner.take', { ref: item.line?.ref ?? '' })
                  : t('planner.changeTo', { ref: item.line?.ref ?? '' })
              }}</strong>
              <span>{{ t('planner.towards', { list: towards(item.ride.destinations) }) }}</span>
            </span>
          </p>
          <p v-if="item.others.length" class="ride__others">
            {{
              t('planner.orLines', {
                refs: item.others.map((o) => lineById(o.line)?.ref ?? o.line).join(', '),
              })
            }}
          </p>
          <p v-if="item.ride.occasional" class="ride__others">{{ t('planner.occasionalBody') }}</p>
          <button
            v-if="item.between.length"
            type="button"
            class="ride__toggle"
            :aria-expanded="open.has(i)"
            @click="toggle(i)"
          >
            {{
              item.ride.stops.length - 1 === 1
                ? t('planner.rideOne', { min: item.minutes })
                : t('planner.ride', { n: item.ride.stops.length - 1, min: item.minutes })
            }}
            <ChevronDown aria-hidden="true" />
          </button>
          <p v-else class="ride__count">
            {{ t('planner.rideOne', { min: item.minutes }) }}
          </p>
        </div>
      </li>

      <template v-if="open.has(i)">
        <li
          v-for="stop in item.between"
          :key="`${i}-${stop}`"
          class="row row--stop"
          :style="{ '--out': item.color, '--out-contour': item.contour }"
        >
          <span class="gutter" aria-hidden="true">
            <span class="rail rail--through" />
            <span class="node" />
          </span>
          <button type="button" class="row__body row__stop" @click="locate(stop)">
            {{ network.stationName(stop) }}
          </button>
        </li>
      </template>
    </template>

    <li
      class="row row--station row--destination"
      :style="{ '--in': legs.at(-1)?.color, '--in-contour': legs.at(-1)?.contour }"
    >
      <span class="gutter" aria-hidden="true">
        <span class="rail rail--in" />
        <span class="node node--key node--end" />
      </span>
      <div class="row__body">
        <p class="row__action">{{ t('planner.arrive') }}</p>
        <button type="button" class="row__station" @click="locate(journey.legs.at(-1)!.to)">
          {{ network.stationName(journey.legs.at(-1)!.to) }}
        </button>
      </div>
    </li>
  </ol>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.diagram {
  margin: 0;
  padding: 0;
  list-style: none;
}

.row {
  display: grid;
  grid-template-columns: 2rem 1fr;
  gap: var(--space-2);
  min-height: 2rem;
}

.gutter {
  position: relative;
}

// Rails: the line colour with its contour, as on the map.
.rail {
  position: absolute;
  left: 50%;
  width: 0.375rem;
  transform: translateX(-50%);
  border-radius: 2px;
}

.rail--through,
.rail--out {
  background: var(--out);
  box-shadow: 0 0 0 1px var(--out-contour);
}

.rail--through {
  top: 0;
  bottom: 0;
}

.rail--out {
  top: 1rem;
  bottom: 0;
}

.rail--in {
  top: 0;
  height: 1rem;
  background: var(--in);
  box-shadow: 0 0 0 1px var(--in-contour);
}

.node {
  position: absolute;
  top: 1rem;
  left: 50%;
  width: 0.6875rem;
  height: 0.6875rem;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: var(--paper-raised);
  box-shadow: inset 0 0 0 2px var(--out-contour);
}

// Origin, transfers and destination: large nodes ringed in ink (destination solid ink).
.node--key {
  width: 1.125rem;
  height: 1.125rem;
  box-shadow: inset 0 0 0 3.5px var(--ink);
}

.row--origin .node--key::after,
.node--end::after {
  content: '';
  position: absolute;
  inset: 0.3125rem;
  border-radius: 50%;
  background: var(--ink);
}

.node--end {
  background: var(--ink);
  box-shadow: inset 0 0 0 0 transparent;

  &::after {
    inset: 0.3125rem;
    background: var(--paper-raised);
  }
}

.row__body {
  min-width: 0;
  padding: 0.3125rem 0;
}

.row--station .row__body {
  padding: 0.4375rem 0 0.25rem;
}

.row__action {
  color: var(--ink-2);
  font-size: var(--text-xs);
  font-weight: 600;
}

.row__station,
.row__stop {
  display: block;
  max-width: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: var(--ink);
  text-align: left;
  text-decoration: underline transparent;
  text-underline-offset: 0.2em;

  @include hover {
    text-decoration-color: currentColor;
  }
}

.row__station {
  font-size: var(--text-md);
  font-weight: 700;
  line-height: 1.25;
}

.row--transfer .row__station {
  font-size: var(--text-md);
}

.row__stop {
  font-size: var(--text-sm);
  color: var(--ink-2);
}

.ride {
  display: grid;
  gap: var(--space-1);
  padding: var(--space-3) 0 var(--space-4);
}

.ride__line {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
}

.ride__what {
  display: grid;
  font-size: var(--text-sm);
  line-height: 1.3;

  strong {
    font-weight: 700;
  }

  span {
    color: var(--ink-2);
  }
}

.ride__others,
.ride__count {
  color: var(--ink-2);
  font-size: var(--text-xs);
}

.ride__toggle {
  display: inline-flex;
  align-items: center;
  justify-self: start;
  gap: var(--space-1);
  margin-left: calc(-1 * var(--space-2));
  padding: var(--space-1) var(--space-2);
  border: 0;
  border-radius: var(--radius-control);
  background: none;
  color: var(--ink-2);
  font-size: var(--text-xs);
  font-weight: 600;

  svg {
    width: 0.875rem;
    height: 0.875rem;
    stroke-width: 2;
    transition: transform var(--dur-fast) var(--ease-out);
  }

  &[aria-expanded='true'] svg {
    transform: rotate(180deg);
  }

  @include hover {
    background: var(--hover-wash);
    color: var(--ink);
  }
}
</style>
