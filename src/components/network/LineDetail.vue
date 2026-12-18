<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeft } from 'lucide-vue-next'
import { useI18n } from '@/i18n'
import { useNetwork } from '@/stores/network'
import { useExplore } from '@/stores/explore'
import { lineRoutes } from '@/domain/service'
import { walksFrom } from '@/domain/walks'
import type { NetworkLine } from '@/data/network'
import { lineColours } from '@/map/style/network'
import LinePlate from './LinePlate.vue'
import StationName from '@/components/station/StationName.vue'
import ModeIcon from './ModeIcon.vue'
import WalkIcon from '@/components/ui/WalkIcon.vue'

/**
 * A selected line: what it is, between which terminals it runs, and its stations in route order as
 * a vertical rail with a node per station. Branches follow the trunk as their own groups, named
 * after where they go. Every station row is a button: it opens the station card.
 */
const props = defineProps<{ lineId: string }>()
const { t } = useI18n()
const network = useNetwork()
const explore = useExplore()

const line = computed(() => network.data?.lines.find((l) => l.id === props.lineId) ?? null)
const colours = computed(() => (line.value ? lineColours(line.value) : null))
const terminals = computed(() =>
  (line.value?.destinations ?? [])
    .map((side) => side.map((id) => network.stationName(id)).join(' / '))
    .join(' – '),
)

/** Trunk (busiest full route) then each branch: the stations it adds, after the shared part. */
const groups = computed(() => {
  if (!network.data) return []
  const routes = lineRoutes(props.lineId, network.data)
  const main = routes[0]
  if (!main) return []
  const seen = new Set<string>()
  const out: { title: string | null; stations: string[]; special?: boolean }[] = []
  for (const route of routes.filter((r) => r.direction === main.direction)) {
    const fresh = route.stops.filter((s) => !seen.has(s))
    if (!fresh.length) continue
    fresh.forEach((s) => seen.add(s))
    out.push({
      title: out.length
        ? t('line.branchTo', { name: network.stationName(route.destination) })
        : null,
      stations: fresh,
    })
  }
  // Stations with a special service only (Fira València), last and apart: not in the count.
  const special = [...network.data.stations.values()]
    .filter((s) => s.special && s.lines.includes(props.lineId))
    .map((s) => s.id)
  if (special.length)
    out.push({ title: t('network.legendSpecial'), stations: special, special: true })
  return out
})

const stationCount = computed(() =>
  groups.value.filter((g) => !g.special).reduce((n, g) => n + g.stations.length, 0),
)

/** Stations reached on foot from here, by an official connection. */
const onFoot = (stationId: string) =>
  walksFrom(stationId, network.data?.transfers)
    .map((w) => network.stationName(w.to))
    .join(', ')

function locateLabel(stationId: string): string {
  const label = t('line.locate', { name: network.stationName(stationId) })
  const walks = onFoot(stationId)
  return walks ? `${label}. ${t('line.onFoot', { names: walks })}` : label
}

function otherLines(stationId: string) {
  const station = network.data?.stations.get(stationId)
  return (station?.lines ?? [])
    .filter((id) => id !== props.lineId)
    .map((id) => network.data?.lines.find((l) => l.id === id))
    .filter((l): l is NetworkLine => !!l)
}
</script>

<template>
  <div
    v-if="line && colours"
    class="detail"
    :style="{ '--line': colours.fill, '--line-contour': colours.contour }"
  >
    <button type="button" class="detail__back" @click="explore.selectLine(null)">
      <ArrowLeft aria-hidden="true" />{{ t('line.back') }}
    </button>

    <header class="detail__header">
      <LinePlate :ref-label="line.ref" :color="line.color" />
      <div>
        <h2 class="detail__title">{{ line.name }}</h2>
        <p class="detail__terminals">{{ terminals }}</p>
        <p class="detail__meta">
          <ModeIcon :mode="line.mode" />
          {{ t(line.mode === 'metro' ? 'network.modeMetro' : 'network.modeTram') }} ·
          {{ t('line.stationsCount', { n: stationCount }) }}
        </p>
      </div>
    </header>

    <section class="detail__section">
      <h3 class="detail__section-title">{{ t('line.stationsTitle') }}</h3>
      <div v-for="(group, g) in groups" :key="g" class="rail-group">
        <p v-if="group.title" class="rail-group__title">{{ group.title }}</p>
        <ol class="rail" :class="{ 'rail--branch': g > 0, 'rail--special': group.special }">
          <li v-for="id in group.stations" :key="id" class="rail__stop">
            <button
              type="button"
              class="rail__button"
              :aria-current="explore.stationId === id ? 'true' : undefined"
              :aria-label="locateLabel(id)"
              @click="explore.selectStation(id)"
            >
              <span class="rail__node" aria-hidden="true" />
              <span class="rail__text">
                <StationName :id="id" class="rail__name" />
                <span v-if="onFoot(id)" class="rail__walk">
                  <WalkIcon />{{ t('line.onFoot', { names: onFoot(id) }) }}
                </span>
              </span>
              <span class="rail__links" aria-hidden="true">
                <LinePlate
                  v-for="other in otherLines(id)"
                  :key="other.id"
                  size="sm"
                  :ref-label="other.ref"
                  :color="other.color"
                />
              </span>
            </button>
          </li>
        </ol>
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.detail {
  display: grid;
  gap: var(--space-4);
}

.detail__back {
  display: inline-flex;
  align-items: center;
  justify-self: start;
  gap: var(--space-2);
  height: 2rem;
  margin-left: calc(-1 * var(--space-2));
  padding: 0 var(--space-2);
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--ink-2);
  font-size: var(--text-sm);
  font-weight: 600;

  svg {
    width: 1rem;
    height: 1rem;
    stroke-width: 2;
  }

  @include hover {
    background: var(--hover-wash);
    color: var(--ink);
  }
}

.detail__header {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: start;
  gap: var(--space-3);
}

.detail__title {
  font-size: var(--text-lg);
  font-weight: 700;
  line-height: 1.2;
}

.detail__terminals {
  margin-top: 0.125rem;
  font-size: var(--text-sm);
  line-height: 1.3;
  text-wrap: pretty;
}

.detail__meta {
  display: flex;
  align-items: center;
  gap: 0.3em;
  margin-top: var(--space-1);
  color: var(--ink-2);
  font-size: var(--text-xs);

  svg {
    width: 0.9375rem;
    height: 0.9375rem;
    stroke-width: 2;
  }
}

.detail__section {
  display: grid;
  gap: var(--space-2);
}

.detail__section-title {
  font-size: var(--text-sm);
  font-weight: 700;
}

.rail-group__title {
  margin: var(--space-2) 0 var(--space-1) 1.75rem;
  color: var(--ink-2);
  font-size: var(--text-xs);
  font-weight: 600;
}

// The line itself: a coloured rail with a white node per station, like the map.
.rail {
  position: relative;
  margin: 0;
  padding: 0;
  list-style: none;

  &::before {
    content: '';
    position: absolute;
    top: 0.875rem;
    bottom: 0.875rem;
    left: 0.6875rem;
    width: 0.3125rem;
    border-radius: 3px;
    background: var(--line);
    box-shadow: 0 0 0 1px var(--line-contour);
  }

  &--branch::before {
    top: 0;
  }

  // Special service only: the double rule of the plan and the map (line colour, paper inside).
  &--special::before {
    background: var(--paper);
    box-shadow: inset 0 0 0 1.5px var(--line);
  }
}

.rail__button {
  position: relative;
  display: grid;
  grid-template-columns: 1.75rem 1fr auto;
  align-items: center;
  gap: var(--space-2);
  width: 100%;
  min-height: 1.75rem;
  padding: 0.125rem var(--space-1) 0.125rem 0;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--ink);
  text-align: left;
  transition: background-color var(--dur-fast) ease;

  @media (pointer: coarse) {
    min-height: 2.75rem;
  }

  @include hover {
    background: var(--hover-wash);
  }

  &:active {
    background: var(--press-wash);
  }

  &[aria-current='true'] {
    background: var(--selected-wash);

    .rail__name {
      font-weight: 700;
    }
  }
}

.rail__node {
  justify-self: center;
  width: 0.75rem;
  height: 0.75rem;
  border-radius: 50%;
  background: var(--paper-raised);
  box-shadow: inset 0 0 0 2.5px var(--line-contour);
}

.rail__name {
  overflow: hidden;
  font-size: var(--text-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rail__text {
  display: grid;
  min-width: 0;
}

.rail__walk {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  color: var(--ink-2);
  font-size: var(--text-xs);
  line-height: 1.3;

  svg {
    flex: none;
    width: 0.9375rem;
    height: 0.9375rem;
  }
}

.rail__links {
  display: inline-flex;
  gap: 0.125rem;
}
</style>
