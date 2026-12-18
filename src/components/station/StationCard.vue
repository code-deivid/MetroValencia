<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { X, Flag, ImageOff, MapPin, CalendarClock } from 'lucide-vue-next'
import { useI18n, type MessageKey } from '@/i18n'
import { useNetwork } from '@/stores/network'
import { useExplore } from '@/stores/explore'
import { useUi } from '@/stores/ui'
import { plateFill } from '@/domain/plate'
import { stationServices } from '@/domain/service'
import { formerName } from '@/domain/signage'
import { walkMinutes, walksFrom } from '@/domain/walks'
import { stationProfile } from '@/domain/stationProfile'
import { describeStation } from '@/domain/stationDescription'
import { loadStationInfo, type StationInfo } from '@/data/stationInfo'
import type { NetworkLine } from '@/data/network'
import IconButton from '@/components/ui/IconButton.vue'
import LinePlate from '@/components/network/LinePlate.vue'
import StationName from './StationName.vue'
import WalkIcon from '@/components/ui/WalkIcon.vue'
import StationDepartures from './StationDepartures.vue'
import JourneyNotices from '@/components/planner/JourneyNotices.vue'
import { INCIDENTS } from '@/data/incidents'
import { currentIncidents } from '@/domain/incidents'

/**
 * Station card (right panel on desktop, a full screen on the phone), in reading order: photo,
 * official name, municipality and mode, line plates, fare zone, a short description, the address,
 * «Ir hasta aquí», departures, then connections. Facts come from the GTFS; the place, address and
 * photo from public/stations/info.json (OSM, Wikidata, Wikimedia Commons), fetched the first time
 * a card opens. Anything without a source is left out, and a station without a photo says so.
 */
const props = withDefaults(defineProps<{ stationId: string; variant?: 'panel' | 'sheet' }>(), {
  variant: 'panel',
})
const { t, locale } = useI18n()
const network = useNetwork()
const explore = useExplore()
const ui = useUi()

const station = computed(() => network.data?.stations.get(props.stationId) ?? null)
/** Service notices in force or announced for this station (none while the register is empty). */
const notices = computed(() =>
  currentIncidents(INCIDENTS, props.stationId, Date.now()).map((i) => i.id),
)
/** Served only during some events, outside the GTFS (Fira València): no times, no departures. */
const special = computed(() => station.value?.special ?? null)
/** Official site, for the programme of special services (link only, nothing copied). */
const OPERATOR_URL = 'https://www.metrovalencia.es/'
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

/** Card details beyond the GTFS. null while loading or when the file cannot be read. */
const info = ref<StationInfo | null>(null)
const infoState = ref<'loading' | 'ready' | 'error'>('loading')
watch(
  () => props.stationId,
  async (id) => {
    info.value = null
    infoState.value = 'loading'
    try {
      const file = await loadStationInfo()
      if (props.stationId !== id) return
      info.value = file.stations[id] ?? null
      infoState.value = 'ready'
    } catch {
      if (props.stationId === id) infoState.value = 'error'
    }
  },
  { immediate: true },
)

const profile = computed(() =>
  network.data ? stationProfile(props.stationId, network.data, info.value, locale.value) : null,
)
const description = computed(() =>
  profile.value && infoState.value !== 'loading'
    ? describeStation(profile.value, locale.value, { lineRef: (id) => lineById(id)?.ref ?? id })
    : '',
)
const MODE_LABEL: Record<'metro' | 'tram' | 'both', MessageKey> = {
  metro: 'station.modeMetro',
  tram: 'station.modeTram',
  both: 'station.modeBoth',
}
const mode = computed(() => {
  const modes = profile.value?.modes ?? []
  return t(MODE_LABEL[modes.length > 1 ? 'both' : (modes[0] ?? 'metro')])
})
const zoneText = computed(() => {
  const zone = station.value?.zone
  if (!zone) return null
  return zone === 'AB'
    ? t('station.zoneAB')
    : t('station.zone', { zone: zone === 'plus' ? '+' : zone })
})

const photo = computed(() => info.value?.photo ?? null)
const photoLoaded = ref(false)
watch(photo, () => (photoLoaded.value = false))
const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`
/** Line colours of the station, for the no-photo panel. */
const stripes = computed(() =>
  servedLines.value.map((id) => lineById(id)?.color).filter((c): c is string => !!c),
)

// A station with a special service only has no GTFS services: its line comes from our register.
const servedLines = computed(() =>
  special.value ? (station.value?.lines ?? []) : services.value.map((s) => s.line),
)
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
    <figure v-if="photo" class="photo" :class="{ 'photo--in': photoLoaded }">
      <img
        class="photo__img"
        :src="asset(photo.srcSmall)"
        :srcset="`${asset(photo.srcSmall)} 400w, ${asset(photo.src)} 800w`"
        sizes="(max-width: 40rem) 100vw, 22rem"
        :width="photo.width"
        :height="photo.height"
        :alt="photo.alt[locale] ?? t('station.photoAlt')"
        decoding="async"
        @load="photoLoaded = true"
      />
      <figcaption class="photo__credit">
        {{ t('station.photoCredit') }}:
        <a :href="photo.source" target="_blank" rel="noopener">{{ photo.author }}</a> ·
        <a
          v-if="photo.licenseUrl"
          :href="photo.licenseUrl"
          target="_blank"
          rel="license noopener"
          >{{ photo.license }}</a><template v-else>{{ photo.license }}</template>
      </figcaption>
    </figure>
    <div v-else-if="infoState === 'loading'" class="photo photo--wait" aria-hidden="true" />
    <div v-else class="photo photo--none" data-testid="photo-none">
      <span class="photo__stripes" aria-hidden="true">
        <span v-for="(c, i) in stripes" :key="i" :style="{ background: c }" />
      </span>
      <ImageOff aria-hidden="true" />{{ t('station.photoNone') }}
    </div>

    <header class="card__header">
      <div class="card__heading">
        <h2 :id="`station-${stationId}`" class="card__title">
          <StationName :id="station.id" :name="station.name" />
        </h2>
        <p class="card__meta">
          <template v-if="profile?.place">{{ profile.place.town }} · </template>{{ mode }}
        </p>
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
        class="card__close"
        :label="t('station.close')"
        @click="explore.closeStation()"
      >
        <X aria-hidden="true" />
      </IconButton>
    </header>

    <p v-if="zoneText" class="card__zone">
      <span class="zone-chip" :class="`zone-chip--${station.zone}`">{{ zoneText }}</span>
      <span class="card__zone-label">{{ t('station.zoneLabel') }}</span>
    </p>

    <aside v-if="special" class="special" data-testid="station-special">
      <CalendarClock class="special__icon" aria-hidden="true" />
      <p>
        <strong>{{ t('station.specialTitle') }}.</strong> {{ t('station.specialBody') }}
        <a :href="OPERATOR_URL" target="_blank" rel="noopener">{{ t('station.specialLink') }}</a>.
      </p>
    </aside>

    <p v-if="description" class="card__about" data-testid="station-about">{{ description }}</p>
    <p v-else class="card__about card__about--wait" aria-hidden="true" />

    <p v-if="info?.address" class="card__address">
      <MapPin aria-hidden="true" />
      <span>
        <span class="visually-hidden">{{ t('station.addressLabel') }}: </span
        >{{ info.address.text }}
        <a class="card__source" :href="info.address.ref" target="_blank" rel="noopener">{{
          info.address.source === 'osm' ? 'OpenStreetMap' : 'Wikidata'
        }}</a>
      </span>
    </p>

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

    <section v-if="notices.length" class="card__section" data-testid="station-notices">
      <h3 class="card__section-title">{{ t('station.incidentsTitle') }}</h3>
      <JourneyNotices :ids="notices" />
    </section>

    <StationDepartures v-if="!special" class="card__section" :station-id="stationId" />

    <section v-if="special" class="card__section">
      <h3 class="card__section-title">{{ t('station.servicesTitle') }}</h3>
      <div class="services__line">
        <LinePlate
          v-for="id in station.lines"
          :key="id"
          :ref-label="lineById(id)?.ref ?? id"
          :color="lineById(id)?.color ?? '#000000'"
        />
        <div class="services__dirs">
          <p class="services__main">
            {{
              t('station.specialBranch', {
                line: refs(station.lines),
                name: network.stationName(special.branchFrom),
              })
            }}
          </p>
          <p class="services__also">{{ t('station.specialNoTimes') }}</p>
        </div>
      </div>
      <p class="special__sources">
        {{ t('station.specialSources') }}:
        <template v-for="(source, i) in special.sources.filter((x) => x.url)" :key="i"
          ><template v-if="i">, </template
          ><a :href="source.url ?? undefined" target="_blank" rel="noopener">{{
            source.publisher
          }}</a></template
        >.
      </p>
    </section>

    <section v-else class="card__section">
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

    <section v-if="info?.platforms?.length" class="card__section">
      <h3 class="card__section-title">{{ t('station.platformsTitle') }}</h3>
      <ul class="platforms">
        <li v-for="p in info.platforms" :key="p.label">
          <strong>{{ p.label }}</strong> ·
          {{ p.towards.map((id) => network.stationName(id)).join(', ') }}
        </li>
      </ul>
    </section>

    <p v-if="description" class="card__sources">{{ t('station.aboutSources') }}</p>
  </article>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.card {
  position: relative;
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

/* Photo first, edge to edge of the card's text column, 3:2. */
.photo {
  position: relative;
  margin: 0;
  overflow: hidden;
  border-radius: var(--radius-control);
  background: var(--paper-sunk);
}

.photo__img {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 3 / 2;
  object-fit: cover;
  opacity: 0;
  transition: opacity var(--dur-panel) var(--ease-out);
}

.photo--in .photo__img {
  opacity: 1;
}

.photo__credit {
  padding: var(--space-1) var(--space-2);
  background: var(--paper);
  color: var(--ink-3);
  font-size: var(--text-2xs);
  line-height: 1.35;
  overflow-wrap: anywhere;

  a {
    color: inherit;
    text-underline-offset: 2px;
  }
}

.photo--wait {
  aspect-ratio: 3 / 2;
}

/* No authorised photo: a quiet panel in the station's line colours, saying so. */
.photo--none {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 3.5rem;
  padding: var(--space-3) var(--space-4) var(--space-3) calc(var(--space-4) + 6px);
  color: var(--ink-2);
  font-size: var(--text-sm);

  svg {
    flex: none;
    width: 1rem;
    height: 1rem;
    stroke-width: 2;
  }
}

.photo__stripes {
  position: absolute;
  inset: 0 auto 0 0;
  display: flex;
  flex-direction: column;
  width: 6px;

  span {
    flex: 1;
  }
}

/* The close button sits over the photo, top right, on its own paper. */
.card__close {
  position: absolute;
  top: calc(var(--space-5) + var(--space-2));
  right: calc(var(--space-5) + var(--space-2));
  background: var(--paper);
  box-shadow: var(--shadow-raised);
}

.card__meta {
  color: var(--ink-2);
  font-size: var(--text-sm);
  font-weight: 500;
}

.card__zone {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-top: calc(-1 * var(--space-3));
}

.card__zone-label {
  color: var(--ink-3);
  font-size: var(--text-xs);
}

.zone-chip {
  display: inline-flex;
  align-items: center;
  min-height: 1.5rem;
  padding: 0 var(--space-2);
  border: var(--rule) solid var(--chip-edge);
  border-radius: var(--radius-pill);
  background: var(--chip);
  color: var(--zone-ink);
  font-size: var(--text-xs);
  font-weight: 700;

  &--A {
    --chip: var(--zone-a);
    --chip-edge: var(--zone-a-edge);
  }

  &--B {
    --chip: var(--zone-b);
    --chip-edge: var(--zone-b-edge);
  }

  &--AB {
    --chip: var(--zone-ab);
    --chip-edge: var(--zone-b-edge);
  }

  &--plus {
    --chip: var(--zone-plus);
    --chip-edge: var(--zone-plus-edge);
  }
}

.card__about {
  max-width: 65ch;
  color: var(--ink);
  font-size: var(--text-md);
  line-height: 1.5;
  text-wrap: pretty;
}

.card__about--wait {
  min-height: 4.5em;
}

.card__address {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  margin-top: calc(-1 * var(--space-2));
  color: var(--ink-2);
  font-size: var(--text-sm);

  svg {
    flex: none;
    width: 1rem;
    height: 1rem;
    margin-top: 0.125rem;
    stroke-width: 2;
  }
}

.card__source {
  margin-left: var(--space-1);
  color: var(--ink-3);
  font-size: var(--text-xs);
  text-underline-offset: 2px;
}

.card__sources {
  color: var(--ink-3);
  font-size: var(--text-xs);
  line-height: 1.45;
}

.platforms {
  display: grid;
  gap: var(--space-1);
  font-size: var(--text-sm);
}

@media (prefers-reduced-motion: reduce) {
  .photo__img {
    transition-duration: 1ms;
  }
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

// Served only during some events: the one fact a rider must see before going, in the line's own
// grammar of the plan (a double rule), on the warm wash used for warnings.
.special {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--space-2);
  padding: var(--space-3);
  border-radius: var(--radius-control);
  background: var(--warn-wash);
  color: var(--ink);
  font-size: var(--text-sm);
  line-height: 1.45;
  text-wrap: pretty;

  a {
    color: var(--ink);
    font-weight: 600;
    text-underline-offset: 0.15em;
  }
}

.special__icon {
  width: 1.125rem;
  height: 1.125rem;
  margin-top: 0.0625rem;
  color: var(--warn);
}

.special__sources {
  margin-top: var(--space-3);
  color: var(--ink-3);
  font-size: var(--text-xs);

  a {
    color: var(--ink-2);
    text-underline-offset: 0.15em;
  }
}
</style>
