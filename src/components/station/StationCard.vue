<script setup lang="ts">
import { computed } from 'vue'
import { X, Flag, ImageOff } from 'lucide-vue-next'
import { useI18n, type MessageKey } from '@/i18n'
import { useNetwork } from '@/stores/network'
import { useExplore } from '@/stores/explore'
import { useUi } from '@/stores/ui'
import { plateFill } from '@/domain/plate'
import { stationServices } from '@/domain/service'
import { formerName } from '@/domain/signage'
import { walkMinutes, walksFrom } from '@/domain/walks'
import type { NetworkLine } from '@/data/network'
import IconButton from '@/components/ui/IconButton.vue'
import LinePlate from '@/components/network/LinePlate.vue'
import WalkIcon from '@/components/ui/WalkIcon.vue'
import StationDepartures from './StationDepartures.vue'

/**
 * Station card (right panel on desktop, a full screen on the phone). Facts come from the GTFS:
 * official name, lines, scheduled departures, destinations by direction, interchanges. Photos have
 * their place reserved and say plainly that they are not there yet.
 */
const props = withDefaults(defineProps<{ stationId: string; variant?: 'panel' | 'sheet' }>(), {
  variant: 'panel',
})
const { t, locale } = useI18n()
const network = useNetwork()
const explore = useExplore()
const ui = useUi()

const station = computed(() => network.data?.stations.get(props.stationId) ?? null)
const former = computed(() =>
  station.value ? formerName(station.value.id, station.value.name) : null,
)
const services = computed(() =>
  network.data ? stationServices(props.stationId, network.data) : [],
)
/** Official walking connections: the station at the other end, its lines and the source. */
const walks = computed(() =>
  walksFrom(props.stationId, network.data?.transfers).map(({ transfer, to }) => ({
    transfer,
    to,
    minutes: walkMinutes(transfer),
    lines: network.data?.stations.get(to)?.lines ?? [],
    source: transfer.sources[0],
  })),
)
const day = (iso: string) =>
  new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${iso}T00:00:00Z`),
  )
const lineById = (id: string): NetworkLine | undefined =>
  network.data?.lines.find((l) => l.id === id)

const KIND_LABEL: Record<string, MessageKey> = {
  interchange: 'station.kindInterchange',
  shared: 'station.kindShared',
  'branch-point': 'station.kindBranch',
  single: 'station.kindSingle',
}

const servedLines = computed(() => services.value.map((s) => s.line))
const regularLines = computed(() => services.value.filter((s) => !s.occasional).map((s) => s.line))

/**
 * «Ir hasta aquí» takes the colour of the line in play: the selected line when it stops here, or
 * the only line of the station. Its accessible shade, so the white label always reads (plate.ts).
 * Several lines and none chosen: ink, the interface's neutral accent.
 */
const accent = computed(() => {
  const chosen =
    explore.lineId && servedLines.value.includes(explore.lineId) ? explore.lineId : null
  const id = chosen ?? (servedLines.value.length === 1 ? servedLines.value[0] : null)
  const line = id ? lineById(id) : undefined
  return line ? plateFill(line.color) : null
})

function goHere() {
  explore.setDestination(props.stationId)
  if (!explore.origin) ui.askOrigin = true
}

function refs(ids: string[]) {
  return ids.map((id) => lineById(id)?.ref ?? id).join(', ')
}

function names(ids: { station: string }[]) {
  return ids.map((d) => network.stationName(d.station)).join(', ')
}
</script>

<template>
  <article v-if="station" class="card" :aria-labelledby="`station-${stationId}`">
    <header class="card__header">
      <div class="card__heading">
        <p class="card__kind">{{ t(KIND_LABEL[station.kind] ?? 'station.kindSingle') }}</p>
        <h2 :id="`station-${stationId}`" class="card__title">{{ station.name }}</h2>
        <p v-if="former" class="card__former">{{ t('station.formerly', { name: former }) }}</p>
        <p class="card__plates" :aria-label="`${t('station.linesLabel')}: ${refs(servedLines)}`">
          <template v-for="id in servedLines" :key="id">
            <LinePlate
              v-if="lineById(id)"
              :ref-label="lineById(id)!.ref"
              :color="lineById(id)!.color"
              aria-hidden="true"
            />
          </template>
        </p>
      </div>
      <IconButton
        v-if="variant !== 'sheet'"
        :label="t('station.close')"
        @click="explore.closeStation()"
      >
        <X aria-hidden="true" />
      </IconButton>
    </header>

    <button
      type="button"
      class="card__go"
      :class="{ 'card__go--line': accent }"
      :style="accent ? { '--go-bg': accent } : undefined"
      :aria-pressed="explore.destination === stationId"
      @click="goHere"
    >
      <Flag aria-hidden="true" />{{ t('station.toHere') }}
    </button>

    <StationDepartures class="card__section" :station-id="stationId" />

    <section class="card__section">
      <h3 class="card__section-title">{{ t('station.servicesTitle') }}</h3>
      <ul class="services">
        <li v-for="service in services" :key="service.line" class="services__line">
          <LinePlate
            v-if="lineById(service.line)"
            :ref-label="lineById(service.line)!.ref"
            :color="lineById(service.line)!.color"
          />
          <div class="services__dirs">
            <p v-if="service.occasional" class="services__note">{{ t('station.occasional') }}</p>
            <div v-for="(dir, i) in service.directions" :key="i" class="services__dir">
              <p class="services__main">
                {{
                  t('station.towards', { name: network.stationName(dir.destinations[0]!.station) })
                }}
              </p>
              <p v-if="dir.destinations.length > 1" class="services__also">
                {{ t('station.alsoTo', { list: names(dir.destinations.slice(1)) }) }}
              </p>
            </div>
          </div>
        </li>
      </ul>
      <p v-if="!services.length" class="card__muted">{{ t('station.terminusOnly') }}</p>
    </section>

    <section class="card__section">
      <h3 class="card__section-title">{{ t('station.transfersTitle') }}</h3>
      <p class="card__muted">
        {{
          regularLines.length > 1
            ? t('station.transfersBody', { lines: refs(regularLines) })
            : t('station.noTransfers')
        }}
      </p>
      <ul v-if="walks.length" class="walks" :aria-label="t('station.walksTitle')">
        <li v-for="walk in walks" :key="walk.transfer.id" class="walks__item">
          <button type="button" class="walks__go" @click="explore.selectStation(walk.to)">
            <WalkIcon />
            <span class="walks__text">
              <span class="walks__name">{{ network.stationName(walk.to) }}</span>
              <span class="walks__how">{{
                t(
                  walk.transfer.setting === 'underground'
                    ? 'station.walkUnderground'
                    : 'station.walkStreet',
                  { min: walk.minutes },
                )
              }}</span>
            </span>
            <span class="walks__plates" :aria-label="refs(walk.lines)">
              <template v-for="id in walk.lines" :key="id">
                <LinePlate
                  v-if="lineById(id)"
                  size="sm"
                  :ref-label="lineById(id)!.ref"
                  :color="lineById(id)!.color"
                  aria-hidden="true"
                />
              </template>
            </span>
          </button>
          <p class="walks__source">
            <template v-if="walk.transfer.walkBasis === 'estimated'">{{
              t('station.walkEstimated') + ' '
            }}</template>
            <a v-if="walk.source" :href="walk.source.url" target="_blank" rel="noopener">{{
              walk.source.publisher
            }}</a>, {{ t('station.walkVerified', { date: day(walk.transfer.verifiedOn) }) }}
          </p>
        </li>
      </ul>
    </section>

    <section class="card__section card__section--pending">
      <h3 class="card__section-title">
        <ImageOff aria-hidden="true" />{{ t('station.photoTitle') }}
      </h3>
      <p class="card__muted">{{ t('station.photoPending') }}</p>
    </section>
  </article>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.card {
  display: grid;
  gap: var(--space-5);
  padding: var(--space-5);
}

.card__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
}

.card__heading {
  display: grid;
  gap: var(--space-1);
  min-width: 0;
}

.card__kind {
  color: var(--ink-2);
  font-size: var(--text-sm);
  font-weight: 500;
}

.card__title {
  font-size: var(--text-xl);
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: -0.01em;
  text-wrap: balance;
}

.card__former {
  color: var(--ink-2);
  font-size: var(--text-sm);
}

.card__plates {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  margin-top: var(--space-2);
}

.card__go {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  width: 100%;
  min-height: 2.75rem;
  padding: 0 var(--space-4);
  border: 0;
  border-radius: var(--radius-control);
  background: var(--go-bg, var(--ink));
  color: #fff;
  font-size: var(--text-md);
  font-weight: 600;
  transition:
    filter var(--dur-fast) ease,
    transform var(--dur-press) var(--ease-out);

  svg {
    width: 1.125rem;
    height: 1.125rem;
    stroke-width: 2;
  }

  @include hover {
    filter: brightness(1.08);
  }

  &:active {
    transform: scale(0.98);
  }

  &:focus-visible {
    outline-offset: 3px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .card__go:active {
    transform: none;
  }
}

.card__section {
  display: grid;
  gap: var(--space-2);
  padding-top: var(--space-4);
  border-top: var(--rule) solid var(--rule-color);
}

.card__section-title {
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

.card__muted {
  color: var(--ink-2);
  font-size: var(--text-sm);
  text-wrap: pretty;
}

.walks {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.walks__go {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--space-3);
  width: calc(100% + 2 * var(--space-2));
  min-height: 2.75rem;
  margin: 0 calc(-1 * var(--space-2));
  padding: var(--space-1) var(--space-2);
  border: 0;
  border-radius: var(--radius-control);
  background: none;
  color: var(--ink);
  text-align: left;
  transition: background-color var(--dur-fast) ease;

  svg {
    width: 1.375rem;
    height: 1.375rem;
  }

  @include hover {
    background: var(--hover-wash);
  }

  &:active {
    background: var(--press-wash);
  }
}

.walks__text {
  display: grid;
  min-width: 0;
}

.walks__name {
  font-size: var(--text-sm);
  font-weight: 600;
}

.walks__how,
.walks__source {
  color: var(--ink-2);
  font-size: var(--text-xs);
  text-wrap: pretty;
}

.walks__source {
  // Under the name, past the pedestrian.
  padding-left: calc(1.375rem + var(--space-3));

  a {
    color: inherit;
  }
}

.walks__plates {
  display: inline-flex;
  gap: 0.125rem;
}

.services {
  display: grid;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.services__line {
  display: grid;
  grid-template-columns: 1.75rem 1fr;
  align-items: start;
  gap: var(--space-3);
}

.services__dirs {
  display: grid;
  gap: var(--space-2);
  padding-top: 0.125rem;
}

.services__main {
  font-size: var(--text-sm);
  font-weight: 600;
}

.services__also,
.services__note {
  color: var(--ink-2);
  font-size: var(--text-xs);
  text-wrap: pretty;
}
</style>
