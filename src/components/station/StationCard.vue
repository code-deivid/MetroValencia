<script setup lang="ts">
import { computed } from 'vue'
import { X, CornerDownRight, Flag, Clock, ImageOff } from 'lucide-vue-next'
import { useI18n, type MessageKey } from '@/i18n'
import { useNetwork } from '@/stores/network'
import { useExplore } from '@/stores/explore'
import { stationServices } from '@/domain/service'
import { formerName } from '@/domain/signage'
import type { NetworkLine } from '@/data/network'
import IconButton from '@/components/ui/IconButton.vue'
import LinePlate from '@/components/network/LinePlate.vue'

/**
 * Station card (right panel on desktop, bottom sheet on mobile). Facts come from the GTFS:
 * official name, lines, departures by direction with their destinations, interchanges. Photos and
 * timetables have their place reserved and say plainly that they are not there yet.
 */
const props = withDefaults(defineProps<{ stationId: string; variant?: 'panel' | 'sheet' }>(), {
  variant: 'panel',
})
const { t } = useI18n()
const network = useNetwork()
const explore = useExplore()

const station = computed(() => network.data?.stations.get(props.stationId) ?? null)
const former = computed(() =>
  station.value ? formerName(station.value.id, station.value.name) : null,
)
const services = computed(() =>
  network.data ? stationServices(props.stationId, network.data) : [],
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
              :text-color="lineById(id)!.textColor"
              aria-hidden="true"
            />
          </template>
        </p>
      </div>
      <IconButton :label="t('station.close')" @click="explore.closeStation()">
        <X aria-hidden="true" />
      </IconButton>
    </header>

    <div class="card__actions">
      <button
        type="button"
        class="card__action"
        :aria-pressed="explore.origin === stationId"
        @click="explore.setOrigin(stationId)"
      >
        <CornerDownRight aria-hidden="true" />{{ t('station.fromHere') }}
      </button>
      <button
        type="button"
        class="card__action card__action--strong"
        :aria-pressed="explore.destination === stationId"
        @click="explore.setDestination(stationId)"
      >
        <Flag aria-hidden="true" />{{ t('station.toHere') }}
      </button>
    </div>

    <section class="card__section">
      <h3 class="card__section-title">{{ t('station.servicesTitle') }}</h3>
      <ul class="services">
        <li v-for="service in services" :key="service.line" class="services__line">
          <LinePlate
            v-if="lineById(service.line)"
            :ref-label="lineById(service.line)!.ref"
            :color="lineById(service.line)!.color"
            :text-color="lineById(service.line)!.textColor"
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
    </section>

    <section class="card__section card__section--pending">
      <h3 class="card__section-title">
        <Clock aria-hidden="true" />{{ t('station.scheduleTitle') }}
      </h3>
      <p class="card__muted">{{ t('station.schedulePending') }}</p>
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

.card__actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-2);
}

.card__action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  height: 2.5rem;
  padding: 0 var(--space-3);
  border: 0;
  border-radius: var(--radius-control);
  background: var(--paper-sunk);
  box-shadow: inset 0 0 0 var(--rule) var(--rule-strong);
  color: var(--ink);
  font-size: var(--text-sm);
  font-weight: 600;
  transition:
    background-color var(--dur-fast) ease,
    transform var(--dur-press) var(--ease-out);

  svg {
    width: 1rem;
    height: 1rem;
    stroke-width: 2;
  }

  @include hover {
    background: var(--hover-wash);
  }

  &:active {
    transform: scale(0.97);
  }

  &--strong,
  &[aria-pressed='true'] {
    background: var(--ink);
    box-shadow: none;
    color: var(--paper-raised);

    @include hover {
      background: var(--ink);
      opacity: 0.92;
    }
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
