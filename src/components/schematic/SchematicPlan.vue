<script setup lang="ts">
import { computed } from 'vue'
import layoutFile from '../../../data/manual/schematic.json'
import type { NetworkData } from '@/data/network'
import { item, must } from '@/domain/assert'
import {
  buildSchematic,
  LANE_WIDTH,
  type Point,
  type SchematicLayout,
  type SchematicMark,
} from '@/domain/schematic'
import { walkMinutes } from '@/domain/walks'
import { WALK_ICON } from '@/components/ui/walkIcon'

/** The schematic plan of the network, as a vector drawing. Static for now: no selection yet. */
const props = defineProps<{ network: NetworkData; label: string }>()

const VIEW = { x: 20, y: 70, width: 2030, height: 2206 }
const ROW = 18

const layout = layoutFile as unknown as SchematicLayout
const plan = computed(() => buildSchematic(layout, props.network))
const lineOf = computed(() => new Map(props.network.lines.map((l) => [l.id, l])))
const walks = computed(() =>
  plan.value.walks.map((walk) => {
    const transfer = must(
      props.network.transfers.find((t) => t.id === walk.id),
      walk.id,
    )
    return { ...walk, minutes: walkMinutes(transfer) }
  }),
)

/** A capsule over the lanes of each group of platforms. */
const capsules = ({ groups }: SchematicMark) =>
  groups.map((g) => `M${item(g, 0).at.join()}L${item(g, -1).at.join()}`).join('')

/** A narrower passage between separate platforms, so both read as one station. */
function passage({ groups }: SchematicMark): string | null {
  if (groups.length < 2) return null
  const centre = (g: { at: Point }[]) => {
    const [a, b] = [item(g, 0).at, item(g, -1).at]
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2].join()
  }
  return `M${groups.map(centre).join('L')}`
}

const ANCHOR = {
  l: 'end',
  r: 'start',
  a: 'middle',
  b: 'middle',
  al: 'end',
  bl: 'end',
  ar: 'start',
  br: 'start',
} as const

function firstRow({ label: { side, rows, at } }: SchematicMark): number {
  const extra = (rows.length - 1) * ROW
  if (side.startsWith('a')) return at[1] - extra
  if (side.startsWith('b')) return at[1] + 11
  return at[1] + 5 - extra / 2
}
</script>

<template>
  <svg
    class="plan"
    :viewBox="`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`"
    role="img"
    :aria-label="label"
  >
    <g v-for="walk in walks" :key="walk.id" class="walk">
      <path :d="walk.path" />
    </g>

    <g v-for="line in plan.lines" :key="line.id" class="line" :data-line="line.id">
      <path
        v-for="d in line.paths"
        :key="d"
        :d="d"
        :stroke="line.color"
        :stroke-width="LANE_WIDTH[line.mode]"
      />
    </g>

    <g v-for="mark in plan.marks" :key="mark.station" :class="['mark', mark.kind]">
      <template v-if="mark.kind === 'single'">
        <circle
          v-for="dot in mark.groups.flat()"
          :key="dot.line"
          :cx="dot.at[0]"
          :cy="dot.at[1]"
          :r="mark.terminus ? 6.4 : 4.6"
          :stroke="lineOf.get(dot.line)?.color"
        />
      </template>
      <template v-else>
        <path v-if="passage(mark)" class="passage-edge" :d="passage(mark) ?? ''" />
        <path class="edge" :d="capsules(mark)" />
        <path v-if="passage(mark)" class="passage-body" :d="passage(mark) ?? ''" />
        <path class="body" :d="capsules(mark)" />
        <circle
          v-for="dot in mark.groups.flat()"
          :key="dot.line"
          class="dot"
          :cx="dot.at[0]"
          :cy="dot.at[1]"
          :r="mark.kind === 'interchange' ? 3.5 : 2.8"
          :fill="lineOf.get(dot.line)?.color"
        />
      </template>
    </g>

    <g
      v-for="walk in walks"
      :key="walk.id"
      class="walk-plate"
      :transform="`translate(${walk.plate.join()})`"
    >
      <rect x="-33" y="-10" width="66" height="20" rx="10" />
      <path :d="WALK_ICON" transform="translate(-28 -6.5) scale(0.54)" />
      <text x="-12" y="4.4">≈ {{ walk.minutes }} min</text>
    </g>

    <text
      v-for="mark in plan.marks"
      :key="mark.station"
      :class="['name', { strong: mark.terminus || mark.kind === 'interchange' }]"
      :text-anchor="ANCHOR[mark.label.side]"
      :data-station="mark.station"
    >
      <tspan
        v-for="(row, i) in mark.label.rows"
        :key="row"
        :x="mark.label.at[0]"
        :y="firstRow(mark) + i * ROW"
      >
        {{ row }}
      </tspan>
    </text>

    <g
      v-for="({ line, at }, i) in plan.plates"
      :key="i"
      class="plate"
      :transform="`translate(${at.join()})`"
    >
      <rect x="-12" y="-12" width="24" height="24" rx="4" :fill="lineOf.get(line)?.color" />
      <text y="6" :fill="lineOf.get(line)?.textColor">{{ lineOf.get(line)?.ref }}</text>
    </g>
  </svg>
</template>

<style scoped lang="scss">
.plan {
  display: block;
  width: 100%;
  background: var(--paper);
  font-family: var(--font-ui);
}

.line path,
.walk path {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.walk path {
  stroke: var(--ink-2);
  stroke-width: 3;
  stroke-linecap: butt;
  stroke-dasharray: 5 5;
}

.mark circle:not(.dot) {
  fill: var(--paper);
  stroke-width: 2.6;
}

.mark path {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.edge,
.passage-edge {
  stroke: var(--ink);
  stroke-width: 14;
}

.body,
.passage-body {
  stroke: var(--paper);
  stroke-width: 11.2;
}

.interchange .edge {
  stroke-width: 19;
}

.interchange .body {
  stroke-width: 13.6;
}

.mark .passage-edge {
  stroke-width: 12;
}

.mark .passage-body {
  stroke-width: 6.6;
}

.name {
  fill: var(--ink);
  font-size: 16.5px;
  font-weight: 500;
  stroke: var(--paper);
  stroke-width: 4;
  stroke-linejoin: round;
  paint-order: stroke;
}

.strong {
  font-weight: 700;
}

.plate text {
  font-family: var(--font-plate);
  font-size: 18px;
  font-weight: 700;
  text-anchor: middle;
}

.walk-plate {
  rect {
    fill: var(--paper);
    stroke: var(--rule-strong);
  }

  path {
    fill: none;
    stroke: var(--ink);
    stroke-width: 2.4;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  text {
    fill: var(--ink);
    font-size: 12px;
    font-weight: 600;
  }
}
</style>
