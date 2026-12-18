<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { NetworkData } from '@/data/network'
import { item, must } from '@/domain/assert'
import { LANE_WIDTH, type Point, type Schematic, type SchematicMark } from '@/domain/schematic'
import type { PlanRoute } from '@/domain/schematicRoute'
import { PLATE_TEXT, plateFill } from '@/domain/plate'
import { walkMinutes } from '@/domain/walks'
import { lineStations } from '@/composables/useMapSync'
import { useI18n } from '@/i18n'
import { WALK_ICON } from '@/components/ui/walkIcon'
import PlanRouteLayer from './PlanRouteLayer.vue'
import { landmarkOf } from '@/domain/landmarks'
import { zoneLayer, ZONE_MARK } from '@/domain/fareZones'
import { PLANE_PATH } from '@/components/ui/landmarkIcon'

/**
 * The schematic plan as SVG content, drawn once from the layout and the network data. Selection
 * only switches classes (dimmed, selected): nothing is rebuilt. Camera, pointer and keyboard live
 * in PlanStage; this component carries the names, roles and data attributes they rely on.
 */
const props = defineProps<{
  network: NetworkData
  plan: Schematic
  lineId: string | null
  stationId: string | null
  route: PlanRoute | null
  /** The station that takes the Tab stop (roving tabindex). */
  tabStation: string | null
  animate: boolean
  /** The fare zone layer under the network. */
  zones: boolean
}>()

const { t } = useI18n()
const ROW = 18

/** Built once, the first time the layer is shown. */
const zoneData = computed(() =>
  props.zones
    ? zoneLayer(props.plan, props.network, (id) => props.network.stations.get(id)?.zone ?? null)
    : null,
)

const lineOf = computed(() => new Map(props.network.lines.map((l) => [l.id, l])))
const walks = computed(() =>
  props.plan.walks.map((walk) => {
    const transfer = must(
      props.network.transfers.find((tr) => tr.id === walk.id),
      walk.id,
    )
    return { ...walk, minutes: walkMinutes(transfer) }
  }),
)

/** What stays at full strength: everything, the selected line's world, or the itinerary. */
const focus = computed(() => {
  if (props.route)
    return {
      lines: new Set<string>(),
      stations: new Set(props.route.stations),
      walks: new Set(props.route.walks),
    }
  if (props.lineId) {
    const stations = lineStations(props.network, props.lineId)
    const touching = props.network.transfers.filter((w) =>
      stations.some((s) => s === w.from || s === w.to),
    )
    return {
      lines: new Set([props.lineId]),
      stations: new Set([...stations, ...touching.flatMap((w) => [w.from, w.to])]),
      walks: new Set(touching.map((w) => w.id)),
    }
  }
  return null
})

const keyStops = computed(
  () => new Set(props.route?.stops.filter((s) => s.kind !== 'stop').map((s) => s.station) ?? []),
)

const lineOff = (id: string) => !!focus.value && !focus.value.lines.has(id)
const stationOff = (id: string) => !!focus.value && !focus.value.stations.has(id)
const walkOff = (id: string) => !!focus.value && !focus.value.walks.has(id)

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

/** Target around a station symbol: a comfortable margin beyond its widest dot. */
function hitRadius(mark: SchematicMark): number {
  const [cx, cy] = must(props.plan.stationAt.get(mark.station))
  const reach = Math.max(...mark.groups.flat().map((d) => Math.hypot(d.at[0] - cx, d.at[1] - cy)))
  return reach + 13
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

function stationLabel(id: string): string {
  const station = must(props.network.stations.get(id), id)
  const refs = station.lines.map((l) => lineOf.value.get(l)?.ref ?? l)
  const list = refs.join(', ')
  return t('plan.station', {
    name: station.name,
    lines: t(refs.length > 1 ? 'plan.stationLines' : 'plan.stationLine', { lines: list }),
  })
}

/**
 * The plane after «Aeroport» (by id). SVG text cannot hold an icon, so it is placed after the
 * name once the name has been laid out (and again when the web font arrives).
 */
const root = ref<SVGGElement | null>(null)
const landmarks = ref<{ station: string; x: number; y: number; size: number }[]>([])
function placeLandmarks() {
  const placed: typeof landmarks.value = []
  for (const mark of props.plan.marks) {
    if (!landmarkOf(mark.station)) continue
    const row = root.value?.querySelector<SVGTSpanElement>(
      `.names text[data-station="${mark.station}"] tspan:last-of-type`,
    )
    if (!row || typeof row.getBBox !== 'function') continue
    const box = row.getBBox()
    const size = 15
    placed.push({
      station: mark.station,
      x: box.x + box.width + 5,
      y: box.y + (box.height - size) / 2,
      size,
    })
  }
  landmarks.value = placed
}
onMounted(() => {
  placeLandmarks()
  void document.fonts?.ready.then(placeLandmarks)
})

const selectedAt = computed(() =>
  props.stationId ? (props.plan.stationAt.get(props.stationId) ?? null) : null,
)
/** The selection ring hugs the symbol: just outside a single dot, around a whole capsule. */
const selectedRadius = computed(() => {
  const mark = props.plan.marks.find((m) => m.station === props.stationId)
  return mark ? hitRadius(mark) - (mark.kind === 'single' ? 2 : 3) : 12
})
</script>

<template>
  <g
    ref="root"
    class="plan"
    :class="{ 'plan--focus': focus, 'plan--route': route }"
    :data-line-focus="lineId ?? undefined"
  >
    <g v-if="zoneData" class="zones" aria-hidden="true" data-layer="fare-zones">
      <defs>
        <!-- Overlap: both washes in fine stripes, so it reads as «A and B», not as a third zone. -->
        <pattern
          id="zone-ab"
          width="12"
          height="12"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="12" height="12" style="fill: var(--zone-b)" />
          <rect width="6" height="12" style="fill: var(--zone-a)" />
        </pattern>
      </defs>
      <g v-for="band in zoneData.bands" :key="band.zone" :data-zone="band.zone">
        <path class="zone-edge" :class="`zone-edge--${band.zone}`" :d="band.d" />
        <path class="zone-fill" :class="`zone-fill--${band.zone}`" :d="band.d" />
      </g>
      <g
        v-for="(marker, i) in zoneData.markers"
        :key="i"
        class="zone-mark"
        :class="`zone-mark--${marker.zone}`"
        :transform="`translate(${marker.at.join(' ')})`"
        :data-zone-mark="marker.zone"
      >
        <circle r="15" />
        <text y="5.5">{{ ZONE_MARK[marker.zone] }}</text>
      </g>
    </g>

    <g class="walks">
      <path
        v-for="walk in walks"
        :key="walk.id"
        class="walk"
        :class="{ off: walkOff(walk.id) }"
        :d="walk.path"
        :data-walk="walk.id"
      />
    </g>

    <g class="lines">
      <g
        v-for="line in plan.lines"
        :key="line.id"
        class="line"
        :class="[line.mode, { off: lineOff(line.id), on: line.id === lineId }]"
        :data-line="line.id"
      >
        <template v-if="line.id === lineId">
          <path
            v-for="d in line.paths"
            :key="`glow${d}`"
            class="glow"
            :d="d"
            :stroke="line.color"
            :stroke-width="LANE_WIDTH[line.mode] + 9"
          />
        </template>
        <path
          v-for="d in line.paths"
          :key="d"
          class="stroke"
          :d="d"
          :stroke="line.color"
          :stroke-width="LANE_WIDTH[line.mode]"
        />
        <path v-for="d in line.paths" :key="`hit${d}`" class="hit" :d="d" />
      </g>
    </g>

    <g class="marks">
      <g
        v-for="mark in plan.marks"
        :key="mark.station"
        :class="[
          'mark',
          mark.kind,
          { off: stationOff(mark.station), selected: mark.station === stationId },
        ]"
        :data-station="mark.station"
        role="button"
        :tabindex="mark.station === tabStation ? 0 : -1"
        :aria-label="stationLabel(mark.station)"
        :aria-pressed="mark.station === stationId"
      >
        <circle
          class="hit"
          :cx="plan.stationAt.get(mark.station)?.[0]"
          :cy="plan.stationAt.get(mark.station)?.[1]"
          :r="hitRadius(mark)"
        />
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
    </g>

    <PlanRouteLayer v-if="route" :route="route" :animate="animate" />

    <g class="walk-plates" aria-hidden="true">
      <g
        v-for="walk in walks"
        :key="walk.id"
        class="walk-plate"
        :class="{ off: walkOff(walk.id) }"
        :transform="`translate(${walk.plate.join()})`"
      >
        <rect x="-33" y="-10" width="66" height="20" rx="10" />
        <path :d="WALK_ICON" transform="translate(-28 -6.5) scale(0.54)" />
        <text x="-12" y="4.4">≈ {{ walk.minutes }} min</text>
      </g>
    </g>

    <circle
      v-if="selectedAt"
      class="selected-ring"
      :cx="selectedAt[0]"
      :cy="selectedAt[1]"
      :r="selectedRadius"
      aria-hidden="true"
    />

    <g class="names" aria-hidden="true">
      <text
        v-for="mark in plan.marks"
        :key="mark.station"
        :class="[
          'name',
          {
            strong: mark.terminus || mark.kind === 'interchange' || keyStops.has(mark.station),
            off: stationOff(mark.station),
            selected: mark.station === stationId,
          },
        ]"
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
      <path
        v-for="l in landmarks"
        :key="`landmark-${l.station}`"
        class="landmark strong"
        :class="{ off: stationOff(l.station), selected: l.station === stationId }"
        :d="PLANE_PATH"
        :transform="`translate(${l.x} ${l.y}) scale(${l.size / 24})`"
        :data-landmark="l.station"
      />
    </g>

    <g class="plates">
      <g
        v-for="({ line, at }, i) in plan.plates"
        :key="i"
        class="plate"
        :class="{
          off: lineOff(line) && !(route && route.legs.some((l) => 'line' in l && l.line === line)),
        }"
        :transform="`translate(${at.join()})`"
        :data-line="line"
      >
        <title>{{ t('plan.line', { ref: lineOf.get(line)?.ref ?? line }) }}</title>
        <rect
          x="-12"
          y="-12"
          width="24"
          height="24"
          rx="4"
          :fill="plateFill(lineOf.get(line)?.color ?? '#000000')"
        />
        <text y="6" :fill="PLATE_TEXT">{{ lineOf.get(line)?.ref }}</text>
      </g>
    </g>
  </g>
</template>

<style scoped lang="scss">
.plan {
  font-family: var(--font-ui);
}

// Dimming is one opacity per group, switched by class: cheap, and nothing is redrawn.
.off {
  opacity: 0.16;
}

.names .off {
  opacity: 0.3;
}

.plates .off {
  opacity: 0.28;
}

// Fare zones: wide, soft bands that follow the track, with a fine edge. Opaque washes, so the
// stretches of one zone merge into a single area.
.zone-edge,
.zone-fill {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.zone-edge {
  stroke-width: 66;
}

.zone-fill {
  stroke-width: 63;
}

.zone-edge--A {
  stroke: var(--zone-a-edge);
}
.zone-fill--A {
  stroke: var(--zone-a);
}
.zone-edge--B {
  stroke: var(--zone-b-edge);
}
.zone-fill--B {
  stroke: var(--zone-b);
}
.zone-edge--AB {
  stroke: var(--zone-ab-edge);
}
.zone-fill--AB {
  stroke: url(#zone-ab);
}
.zone-edge--plus {
  stroke: var(--zone-plus-edge);
}
.zone-fill--plus {
  stroke: var(--zone-plus);
}

.zone-mark {
  pointer-events: none;

  circle {
    fill: var(--paper);
    stroke-width: 2;
  }

  text {
    fill: var(--zone-ink);
    font-size: 15px;
    font-weight: 700;
    text-anchor: middle;
  }
}

.zone-mark--A circle {
  stroke: var(--zone-a-edge);
}
.zone-mark--B circle {
  stroke: var(--zone-b-edge);
}
.zone-mark--AB {
  circle {
    stroke: var(--zone-ab-edge);
  }
  text {
    font-size: 11.5px;
    transform: translateY(-1px);
  }
}
.zone-mark--plus {
  circle {
    stroke: var(--zone-plus-edge);
  }
  text {
    font-size: 20px;
    transform: translateY(1.5px);
  }
}

// Under a selection or an itinerary the zones step back with everything else.
.plan--focus .zones {
  opacity: 0.45;
}

.zones {
  transition: opacity var(--dur-fast) var(--ease-out);
}

.line,
.walk,
.mark,
.name,
.plate,
.walk-plate {
  transition: opacity var(--dur-fast) var(--ease-out);
}

.line path,
.walk {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.line .glow {
  opacity: 0.22;
}

.line .hit {
  stroke: transparent;
  stroke-width: 22;
  pointer-events: stroke;
}

.line,
.plate,
.mark,
.name {
  cursor: pointer;
}

.walk {
  stroke: var(--ink-2);
  stroke-width: 3;
  stroke-linecap: butt;
  stroke-dasharray: 5 5;
}

.mark {
  outline: none;

  .hit {
    fill: transparent;
    stroke: none;
  }

  // Keyboard focus: a ring around the symbol, in the interface's focus colour.
  &:focus-visible .hit {
    fill: var(--paper);
    fill-opacity: 0.6;
    stroke: var(--focus-ring);
    stroke-width: 3;
  }
}

.mark circle:not(.dot, .hit) {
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

.selected-ring {
  fill: none;
  stroke: var(--ink);
  stroke-width: 3;
  pointer-events: none;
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

// The plane after Aeroport: Lucide's stroke, in the colour of the name, with its paper halo.
.landmark {
  fill: none;
  stroke: var(--ink);
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: opacity var(--dur-fast) var(--ease-out);
}

.name.selected {
  font-weight: 700;
  stroke-width: 7;
  text-decoration: underline;
  text-decoration-thickness: 2px;
  text-underline-offset: 3px;
}

.plate text {
  font-family: var(--font-plate);
  font-size: 18px;
  font-weight: 700;
  text-anchor: middle;
  pointer-events: none;
}

.walk-plate {
  pointer-events: none;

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
