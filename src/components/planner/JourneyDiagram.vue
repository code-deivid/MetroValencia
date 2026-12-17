<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowRight, ChevronDown } from 'lucide-vue-next'
import { useI18n } from '@/i18n'
import { useNetwork } from '@/stores/network'
import { useExplore } from '@/stores/explore'
import { item, must } from '@/domain/assert'
import { mainRide, type Journey, type RideOption } from '@/domain/planner'
import { rideDirection } from '@/domain/signage'
import { walkMinutes } from '@/domain/walks'
import type { NetworkLine } from '@/data/network'
import { lineColours } from '@/map/style/network'
import LinePlate from '@/components/network/LinePlate.vue'
import ModeIcon from '@/components/network/ModeIcon.vue'
import WalkIcon from '@/components/ui/WalkIcon.vue'

/**
 * Vertical itinerary diagram (Git-Graph grammar): a rail in the colour of each line, a node per
 * station. Origin, transfers and destination are key nodes; the stations in between fold away.
 * A transfer is a station where you get off one train and board another: the rail changes colour
 * there, it never continues as if the same train changed line.
 *
 * A walk to another station is a step of its own, neutral and dashed, with both stations named.
 *
 * Each ride says what is needed on the platform, in the order it is needed: which line, metro or
 * tram, the destination shown on the train (set like a platform sign), the next stop to confirm
 * the direction, and where to get off.
 */
const props = defineProps<{ journey: Journey }>()
const { t } = useI18n()
const network = useNetwork()
const explore = useExplore()

const open = ref<Set<number>>(new Set())

const steps = computed(() => {
  const data = network.data
  if (!data) return []
  const describe = (ride: RideOption) => ({
    line: must(
      data.lines.find((l): l is NetworkLine => l.id === ride.line),
      ride.line,
    ),
    direction: rideDirection(ride, data),
  })
  return props.journey.legs.map((leg) => {
    if (leg.kind === 'walk') {
      const name = network.stationName(leg.to)
      const { transfer } = leg
      return {
        kind: 'walk' as const,
        leg,
        name,
        minutes: walkMinutes(transfer),
        transfer,
        color: undefined,
        contour: undefined,
      }
    }
    const ride = mainRide(leg)
    const { line, direction } = describe(ride)
    const colours = lineColours(line)
    return {
      kind: 'ride' as const,
      leg,
      ride,
      line,
      direction,
      color: colours.fill,
      contour: colours.contour,
      // Other lines that make the same ride, each with its own direction.
      others: leg.options
        .slice(1)
        .filter((o) => !o.occasional || ride.occasional)
        .map(describe),
      between: ride.stops.slice(1, -1),
      minutes: Math.max(1, Math.round(ride.seconds / 60)),
    }
  })
})

/** What to do at the station where step `i` starts (or, past the last one, at the destination). */
function actionAt(i: number): string {
  const before = steps.value[i - 1]
  const after = steps.value[i]
  if (!before) return t('planner.depart')
  if (before.kind === 'walk') return t('planner.walkArrive')
  return after?.kind === 'ride' ? t('planner.transferHere') : t('planner.alight')
}

const arrival = computed(() => item(props.journey.legs, -1).to)

function toggle(i: number) {
  const next = new Set(open.value)
  if (next.has(i)) next.delete(i)
  else next.add(i)
  open.value = next
}

function locate(id: string) {
  explore.selectStation(id)
}

const isCurrent = (id: string) => (explore.stationId === id ? 'true' : undefined)
</script>

<template>
  <ol class="diagram" :aria-label="t('planner.diagramLabel')">
    <template v-for="(step, i) in steps" :key="i">
      <!-- Boarding station: origin, or the transfer where the previous train is left. -->
      <li
        class="row row--station"
        :class="i === 0 ? 'row--origin' : 'row--transfer'"
        :style="{
          '--in': steps[i - 1]?.color,
          '--in-contour': steps[i - 1]?.contour,
          '--out': step.color,
          '--out-contour': step.contour,
        }"
      >
        <span class="gutter" aria-hidden="true">
          <span
            v-if="i > 0"
            class="rail rail--in"
            :class="{ 'rail--walk': steps[i - 1]?.kind === 'walk' }"
          />
          <span class="rail rail--out" :class="{ 'rail--walk': step.kind === 'walk' }" />
          <span class="node node--key" />
        </span>
        <div class="row__body">
          <p class="row__action">{{ actionAt(i) }}</p>
          <button
            type="button"
            class="row__station"
            :aria-current="isCurrent(step.leg.from)"
            @click="locate(step.leg.from)"
          >
            {{ network.stationName(step.leg.from) }}
          </button>
        </div>
      </li>

      <!-- On foot to another station: no line, no colour, dashed like on the map. -->
      <li v-if="step.kind === 'walk'" class="row row--walk">
        <span class="gutter" aria-hidden="true">
          <span class="rail rail--through rail--walk" />
          <span class="walker"><WalkIcon /></span>
        </span>
        <div class="row__body walk">
          <p class="walk__main">
            {{
              t(
                step.transfer.setting === 'underground'
                  ? 'planner.walkUnderground'
                  : 'planner.walkStreet',
                { name: step.name },
              )
            }}
          </p>
          <p class="walk__time">
            {{ t('planner.walkTime', { min: step.minutes, m: step.transfer.meters }) }}
          </p>
          <p v-if="step.transfer.walkBasis === 'estimated'" class="ride__note">
            {{ t('planner.walkEstimated') }}
          </p>
          <p
            v-if="step.transfer.leavesNetwork && step.transfer.revalidateMinutes"
            class="ride__note"
          >
            {{
              t('planner.walkRevalidate', { name: step.name, min: step.transfer.revalidateMinutes })
            }}
          </p>
          <p v-if="step.transfer.geometry === 'schematic'" class="ride__note">
            {{ t('planner.walkSchematic') }}
          </p>
        </div>
      </li>

      <!-- The ride: line and mode, direction, next stop, alternatives, length. -->
      <li
        v-else
        class="row row--ride"
        :style="{ '--out': step.color, '--out-contour': step.contour }"
      >
        <span class="gutter" aria-hidden="true"><span class="rail rail--through" /></span>
        <div class="row__body ride">
          <p class="ride__board">
            {{
              t(step.line.mode === 'metro' ? 'planner.boardMetro' : 'planner.boardTram', {
                ref: step.line.ref,
              })
            }}
          </p>
          <div class="ride__direction">
            <p class="ride__label">{{ t('planner.direction') }}</p>
            <p
              class="sign"
              :style="{ '--sign-bg': step.line.color, '--sign-fg': step.line.textColor }"
            >
              <span class="sign__line" aria-hidden="true">
                <span class="sign__ref tabular">{{ step.line.ref }}</span>
                <ModeIcon :mode="step.line.mode" />
              </span>
              <ArrowRight class="sign__arrow" aria-hidden="true" />
              <span class="sign__name">{{ step.direction.destination.name }}</span>
            </p>
            <p v-if="step.direction.destination.formerName" class="ride__note">
              {{ t('planner.oldSigns', { name: step.direction.destination.formerName }) }}
            </p>
            <p v-if="step.direction.terminal" class="ride__note">
              {{ t('planner.partial', { name: step.direction.terminal.name }) }}
            </p>
          </div>
          <p class="ride__next">
            {{ t('planner.nextStop') }}
            <strong>{{ step.direction.nextStop.name }}</strong>
          </p>

          <div v-if="step.direction.alternatives.length || step.others.length" class="also">
            <p class="ride__label">{{ t('planner.alsoServes') }}</p>
            <ul class="also__list">
              <li v-for="d in step.direction.alternatives" :key="d.station" class="also__item">
                <LinePlate
                  size="sm"
                  :ref-label="step.line.ref"
                  :color="step.line.color"
                  :text-color="step.line.textColor"
                />
                <span>{{ t('planner.directionTo', { name: d.name }) }}</span>
              </li>
              <li v-for="o in step.others" :key="o.line.id" class="also__item">
                <LinePlate
                  size="sm"
                  :ref-label="o.line.ref"
                  :color="o.line.color"
                  :text-color="o.line.textColor"
                />
                <span>{{ t('planner.directionTo', { name: o.direction.destination.name }) }}</span>
              </li>
            </ul>
          </div>

          <p v-if="step.ride.occasional" class="ride__note">{{ t('planner.occasionalBody') }}</p>
          <button
            v-if="step.between.length"
            type="button"
            class="ride__toggle"
            :aria-expanded="open.has(i)"
            @click="toggle(i)"
          >
            {{ t('planner.ride', { n: step.ride.stops.length - 1, min: step.minutes }) }}
            <ChevronDown aria-hidden="true" />
          </button>
          <p v-else class="ride__note">
            {{ t('planner.rideOne', { min: step.minutes }) }}
          </p>
        </div>
      </li>

      <template v-if="step.kind === 'ride' && open.has(i)">
        <li
          v-for="stop in step.between"
          :key="`${i}-${stop}`"
          class="row row--stop"
          :style="{ '--out': step.color, '--out-contour': step.contour }"
        >
          <span class="gutter" aria-hidden="true">
            <span class="rail rail--through" />
            <span class="node" />
          </span>
          <div class="row__body">
            <button
              type="button"
              class="row__stop"
              :aria-current="isCurrent(stop)"
              @click="locate(stop)"
            >
              {{ network.stationName(stop) }}
            </button>
          </div>
        </li>
      </template>
    </template>

    <li
      class="row row--station row--destination"
      :style="{ '--in': steps.at(-1)?.color, '--in-contour': steps.at(-1)?.contour }"
    >
      <span class="gutter" aria-hidden="true">
        <span class="rail rail--in" :class="{ 'rail--walk': steps.at(-1)?.kind === 'walk' }" />
        <span class="node node--key node--end" />
      </span>
      <div class="row__body">
        <p class="row__action">{{ actionAt(steps.length) }}</p>
        <button
          type="button"
          class="row__station"
          :aria-current="isCurrent(arrival)"
          @click="locate(arrival)"
        >
          {{ network.stationName(arrival) }}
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
  position: relative;
  display: grid;
  grid-template-columns: 2rem minmax(0, 1fr);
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
}

.rail--through,
.rail--out {
  background: var(--out);
  box-shadow:
    -1px 0 var(--out-contour),
    1px 0 var(--out-contour);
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
  box-shadow:
    -1px 0 var(--in-contour),
    1px 0 var(--in-contour);
}

// On foot: neutral dashes, thinner than any line. After the modifiers above, to override them.
.rail--walk {
  width: 0.1875rem;
  background: repeating-linear-gradient(var(--ink-2) 0 0.3125rem, transparent 0.3125rem 0.5625rem);
  box-shadow: none;
}

.walker {
  position: absolute;
  top: 1.125rem;
  left: 50%;
  display: grid;
  place-items: center;
  width: 1.625rem;
  height: 1.625rem;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: var(--paper-raised);
  color: var(--ink);

  svg {
    width: 1.25rem;
    height: 1.25rem;
  }
}

.walk {
  display: grid;
  gap: var(--space-1);
  padding: var(--space-2) 0 var(--space-4);
}

.walk__main {
  font-size: var(--text-sm);
  font-weight: 600;
  text-wrap: pretty;
}

.walk__time {
  color: var(--ink-2);
  font-size: var(--text-sm);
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
  box-shadow: none;

  &::after {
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

  // The whole row answers, its node on the rail included.
  &::after {
    content: '';
    position: absolute;
    inset: 0 calc(-1 * var(--space-2)) 0 0;
    border-radius: var(--radius-control);
  }

  &:focus-visible {
    outline: none;

    &::after {
      outline: 2px solid var(--focus-ring);
      outline-offset: -2px;
    }
  }

  &[aria-current='true']::after {
    background: var(--selected-wash);
  }

  @include hover {
    text-decoration-color: currentColor;

    &::after {
      background: var(--hover-wash);
    }
  }
}

.row__station {
  font-size: var(--text-md);
  font-weight: 700;
  line-height: 1.25;
}

.row__stop {
  color: var(--ink-2);
  font-size: var(--text-sm);
}

@media (pointer: coarse) {
  .row--stop {
    min-height: 2.75rem;

    .row__body {
      align-self: center;
    }

    .node {
      top: 50%;
    }
  }
}

.ride {
  display: grid;
  justify-items: start;
  gap: var(--space-3);
  padding: var(--space-2) 0 var(--space-4);
}

.ride__board {
  font-size: var(--text-sm);
  font-weight: 600;
}

.ride__direction,
.also {
  display: grid;
  justify-items: start;
  gap: var(--space-1);
  max-width: 100%;
}

.ride__label {
  color: var(--ink-2);
  font-size: var(--text-xs);
  font-weight: 600;
}

// A platform sign: the line and its mode, an arrow and the destination, on the line's colour.
.sign {
  display: inline-flex;
  align-items: stretch;
  max-width: 100%;
  border-radius: var(--radius-control);
  overflow: hidden;
  background: var(--sign-bg);
  // Light colours (L1, L8, L10) keep their edge on paper.
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.14);
  color: var(--sign-fg);
}

.sign__line {
  display: inline-flex;
  align-items: center;
  gap: 0.3125rem;
  padding: 0 0.625rem;
  background: rgb(255 255 255 / 0.16);

  svg {
    width: 1.125rem;
    height: 1.125rem;
    stroke-width: 2;
  }
}

.sign__ref {
  font-family: var(--font-plate);
  font-size: 1.375rem;
  font-weight: 700;
  line-height: 1;
}

.sign__arrow {
  flex: none;
  align-self: center;
  width: 1.125rem;
  height: 1.125rem;
  margin-left: 0.625rem;
  stroke-width: 2.5;
}

.sign__name {
  min-width: 0;
  padding: 0.4375rem 0.75rem 0.4375rem 0.4375rem;
  font-size: 1.1875rem;
  font-weight: 700;
  line-height: 1.15;
  text-wrap: balance;
}

.ride__next {
  color: var(--ink-2);
  font-size: var(--text-sm);

  strong {
    color: var(--ink);
    font-weight: 700;
  }
}

.ride__note {
  color: var(--ink-2);
  font-size: var(--text-xs);
  text-wrap: pretty;
}

.also__list {
  display: grid;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;
}

.also__item {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-sm);
}

.ride__toggle {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  min-height: 2rem;
  margin: 0 0 0 calc(-1 * var(--space-2));
  padding: 0 var(--space-2);
  border: 0;
  border-radius: var(--radius-control);
  background: none;
  color: var(--ink-2);
  font-size: var(--text-xs);
  font-weight: 600;

  @media (pointer: coarse) {
    min-height: 2.75rem;
  }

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
