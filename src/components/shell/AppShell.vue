<script setup lang="ts">
import { usePlannerUrl } from '@/composables/usePlannerUrl'
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { PanelLeftOpen, Map as MapIcon, Clock, ChevronRight } from 'lucide-vue-next'
import { useI18n, type MessageKey } from '@/i18n'
import { useLayout } from '@/composables/useLayout'
import { provideMapHandle } from '@/composables/useMapEngine'
import { useUi } from '@/stores/ui'
import { usePreferences } from '@/stores/preferences'
import { useNetwork } from '@/stores/network'
import { defaultDimension, type Padding } from '@/map/camera'
import AppHeader from './AppHeader.vue'
import ViewSwitch from './ViewSwitch.vue'
import MapStage from '@/components/map/MapStage.vue'
import SidePanel from '@/components/ui/SidePanel.vue'
import MobileToolbar from '@/components/mobile/MobileToolbar.vue'
import MobilePeek from '@/components/mobile/MobilePeek.vue'
import MobileScreen from '@/components/mobile/MobileScreen.vue'
import { useScreens } from '@/composables/useScreens'
import AboutPanel from '@/components/about/AboutPanel.vue'
import StationCard from '@/components/station/StationCard.vue'
import { useExplore } from '@/stores/explore'

const PANEL_LEFT_PX = 320
const PANEL_RIGHT_PX = 380

/** The plan is its own chunk, loaded the first time it is shown. */
const PlanStage = defineAsyncComponent(() => import('@/components/schematic/PlanStage.vue'))
// On the phone the section panels open as screens (the same lazy chunks as their routes).
const NetworkPanel = defineAsyncComponent(() => import('@/components/network/NetworkPanel.vue'))
const PlannerPanel = defineAsyncComponent(() => import('@/components/planner/PlannerPanel.vue'))
const FuturePanel = defineAsyncComponent(() => import('@/components/expansion/FuturePanel.vue'))

const { t } = useI18n()
const ui = useUi()
const prefs = usePreferences()
/** Mounted once on first use, then kept: switching views never rebuilds either of them. */
const planUsed = ref(prefs.view === 'plan')
watch(
  () => prefs.view,
  (view) => {
    if (view === 'plan') planUsed.value = true
  },
)
const route = useRoute()
const router = useRouter()
const explore = useExplore()
const contextLabel = computed(() =>
  ui.contextPanel === 'station' ? t('station.label') : t('about.title'),
)
const { mode, isMobile } = useLayout()
provideMapHandle()
const screens = useScreens()
// The itinerary in the URL: shared links open it, the URL follows what is on screen.
usePlannerUrl()
const screen = screens.screen
watch(isMobile, (compact) => (ui.compact = compact), { immediate: true })

// Opening state depends on the device: 3D and an open network panel on desktop only.
ui.dimension = defaultDimension(window.innerWidth, false)
ui.leftPanelOpen = mode.value === 'desktop'

const peekHeight = ref(0)

const insets = computed(() => {
  if (isMobile.value) return { left: 0, right: 0, bottom: peekHeight.value }
  return {
    left: ui.leftPanelOpen ? PANEL_LEFT_PX : 0,
    right: ui.contextPanel ? PANEL_RIGHT_PX : 0,
    bottom: 0,
  }
})

/** Camera padding: on the phone it also keeps clear of the floating toolbar and controls. */
const PHONE_TOOLBAR_PX = 56
const PHONE_CONTROLS_PX = 56
const padding = computed<Padding>(() =>
  isMobile.value
    ? { top: PHONE_TOOLBAR_PX, right: PHONE_CONTROLS_PX, bottom: insets.value.bottom, left: 0 }
    : { top: 0, ...insets.value },
)

const stageVars = computed(() => ({
  '--inset-left': `${insets.value.left}px`,
  '--inset-right': `${insets.value.right}px`,
  '--inset-bottom': `${insets.value.bottom}px`,
}))

// Phone screens follow the selection: a station chosen anywhere opens its screen, the menu opens
// the about screen, and putting either away (Escape, the card's own actions) closes it.
watch(
  () => [ui.contextPanel, explore.stationId] as const,
  ([panel, id], [oldPanel, oldId]) => {
    if (!ui.compact) return
    if (panel === 'station' && id && (oldPanel !== 'station' || id !== oldId)) {
      if (screen.value !== 'station') void screens.open('station')
    } else if (panel === 'about' && oldPanel !== 'about') {
      void screens.open('about')
    } else if (!panel && (route.query.panel === 'ficha' || route.query.panel === 'info')) {
      void screens.close()
    }
  },
)

// «Ir hasta aquí» takes the phone to the planner: the station's card has done its job.
watch(
  () => route.name,
  (name) => {
    if (ui.compact && name === 'planner' && ui.contextPanel === 'station') explore.closeStation()
  },
)

const screenTitle = computed(() => {
  switch (screen.value) {
    case 'station':
      return t('station.label')
    case 'about':
      return t('about.title')
    case 'planner':
      return t('planner.title')
    case 'future':
      return t('future.title')
    default:
      return t('network.title')
  }
})

/** The screen's action at its foot: back to the map with what it shows in view. */
const showOnMap = computed(() => {
  if (screen.value === 'planner' && explore.journey) return t('mobile.showRoute')
  if (screen.value === 'network' && explore.lineId) return t('mobile.showOnMap')
  if (screen.value === 'future') return t('mobile.showOnMap')
  return null
})

function backToMap() {
  const kind = screen.value
  void screens.close()
  if (kind === 'planner') explore.frame({ kind: 'journey' })
  else if (kind === 'network' && explore.lineId) explore.frame({ kind: 'line', id: explore.lineId })
}

/** From the about screen to the future network: that screen takes its place in the history. */
async function openFuture() {
  await router.replace({ name: 'future', query: { panel: 'futuro' } })
  ui.closeContext()
}

watch(
  [() => route.meta.titleKey, () => t('app.name')],
  ([key, name]) => {
    document.title = typeof key === 'string' ? `${t(key as MessageKey)} · ${name}` : name
  },
  { immediate: true },
)

function onKey(event: KeyboardEvent) {
  const typing = (event.target as HTMLElement).closest(
    'input, textarea, select, [contenteditable="true"]',
  )
  if (typing || event.metaKey || event.ctrlKey || event.altKey) return
  if (event.key === 'Escape' && screen.value) {
    if (screen.value === 'station' || screen.value === 'about') ui.closeContext()
    else void screens.close()
    return
  }
  if (event.key === '[' && !isMobile.value) ui.toggleLeftPanel()
  if (event.key === 'Escape' && ui.contextPanel) ui.closeContext()
}
const network = useNetwork()
onMounted(() => {
  document.addEventListener('keydown', onKey)
  // A link to /planificar or /futuro on the phone opens that section's screen, not a bare map.
  void router.isReady().then(() => {
    const name = router.currentRoute.value.name
    if (!ui.compact || router.currentRoute.value.query.panel) return
    if (name === 'planner') void screens.open('planner', { replace: true })
    else if (name === 'future') void screens.open('future', { replace: true })
  })
  void network.load()
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="shell" :data-layout="mode">
    <a class="skip-link" :href="prefs.view === 'plan' ? '#plan' : '#map'">{{
      t('app.skipToMap')
    }}</a>
    <AppHeader :mobile="isMobile" :inert="!!screen" />

    <main class="stage" :style="stageVars" :inert="!!screen">
      <MapStage :padding="padding" :compact="isMobile" :active="prefs.view === 'map'" />
      <PlanStage
        v-if="planUsed"
        :padding="padding"
        :compact="isMobile"
        :active="prefs.view === 'plan'"
      />
      <ViewSwitch v-if="!isMobile" />

      <template v-if="!isMobile">
        <SidePanel side="left" :open="ui.leftPanelOpen" :label="t('network.title')">
          <div class="scroll">
            <RouterView v-slot="{ Component }">
              <component :is="Component" variant="panel" />
            </RouterView>
          </div>
        </SidePanel>

        <Transition name="reveal">
          <button
            v-if="!ui.leftPanelOpen"
            type="button"
            class="panel-reveal"
            :aria-label="t('panel.expand')"
            :title="t('panel.expand')"
            aria-keyshortcuts="["
            @click="ui.toggleLeftPanel(true)"
          >
            <PanelLeftOpen aria-hidden="true" />
          </button>
        </Transition>

        <SidePanel side="right" :open="ui.contextPanel !== null" :label="contextLabel">
          <div class="scroll">
            <StationCard
              v-if="ui.contextPanel === 'station' && explore.stationId"
              :key="explore.stationId"
              :station-id="explore.stationId"
            />
            <AboutPanel v-else-if="ui.contextPanel === 'about'" :show-preferences="false" />
          </div>
        </SidePanel>
      </template>

      <template v-else>
        <MobileToolbar />
        <MobilePeek @height="peekHeight = $event" />
      </template>
    </main>

    <Transition name="screen">
      <MobileScreen
        v-if="screen"
        :key="screen"
        :title="screenTitle"
        :back-label="t('mobile.back')"
        :scroll-key="screen === 'station' ? explore.stationId : null"
        :data-screen="screen"
        @back="screens.close()"
      >
        <StationCard
          v-if="screen === 'station' && explore.stationId"
          :key="explore.stationId"
          :station-id="explore.stationId"
          variant="sheet"
        />
        <AboutPanel v-else-if="screen === 'about'" bare :show-preferences="true">
          <template #lead>
            <button type="button" class="screen-link" @click="void openFuture()">
              <Clock aria-hidden="true" /><span>{{ t('future.title') }}</span
              ><ChevronRight class="screen-link__chevron" aria-hidden="true" />
            </button>
          </template>
        </AboutPanel>
        <NetworkPanel v-else-if="screen === 'network'" variant="sheet" />
        <PlannerPanel v-else-if="screen === 'planner'" variant="sheet" />
        <FuturePanel v-else-if="screen === 'future'" variant="sheet" />

        <template v-if="showOnMap" #footer>
          <button type="button" class="screen-action" @click="backToMap">
            <MapIcon aria-hidden="true" />{{ showOnMap }}
          </button>
        </template>
      </MobileScreen>
    </Transition>
  </div>
</template>

<style scoped lang="scss">
.shell {
  display: flex;
  flex-direction: column;
  height: 100dvh;
  background: var(--map-ground);
}

.stage {
  position: relative;
  flex: 1;
  min-height: 0;
  // clip, not hidden: a focused field near an edge must never scroll the whole stage sideways.
  overflow: clip;
}

.scroll {
  height: 100%;
  overflow-x: clip;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.panel-reveal {
  position: absolute;
  top: var(--space-3);
  left: var(--space-3);
  z-index: 15;
  display: grid;
  place-items: center;
  width: var(--control-size);
  height: var(--control-size);
  padding: 0;
  border: 0;
  border-radius: var(--radius-control);
  background: var(--paper-raised);
  color: var(--ink);
  box-shadow:
    0 0 0 var(--rule) var(--rule-color),
    var(--shadow-raised);

  svg {
    width: 1.125rem;
    height: 1.125rem;
    stroke-width: 1.75;
  }
}

.reveal-enter-active {
  transition: opacity var(--dur-fast) var(--ease-out) 120ms;
}

.reveal-leave-active {
  transition: opacity 80ms ease;
}

.reveal-enter-from,
.reveal-leave-to {
  opacity: 0;
}

.shell {
  position: relative;
  // A screen sliding in from the side must not widen the page while it moves (WebKit counts it).
  overflow: clip;
}

// Phone: 44 px controls on the map and the plan.
.shell[data-layout='mobile'] {
  --control-size: 2.75rem;
}

.screen-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  width: 100%;
  min-height: 2.75rem;
  border: 0;
  border-radius: var(--radius-control);
  background: var(--ink);
  color: var(--paper-raised);
  font-size: var(--text-md);
  font-weight: 600;

  svg {
    width: 1.125rem;
    height: 1.125rem;
    stroke-width: 1.9;
  }
}

.screen-link {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  width: 100%;
  min-height: 3rem;
  margin-bottom: var(--space-4);
  padding: 0 var(--space-3) 0 var(--space-4);
  border: 0;
  border-radius: var(--radius-control);
  background: var(--paper-sunk);
  box-shadow: inset 0 0 0 var(--rule) var(--rule-color);
  color: var(--ink);
  font-size: var(--text-md);
  font-weight: 600;
  text-align: left;

  svg {
    flex: none;
    width: 1.125rem;
    height: 1.125rem;
    stroke-width: 1.9;
  }
}

.screen-link__chevron {
  margin-left: auto;
  color: var(--ink-3);
}

// Screens slide in from the side and leave the way they came, over a map that does not move
// (Animate: spatial consistency; drawer curve, under the sheet duration).
.screen-enter-active,
.screen-leave-active {
  transition: transform var(--dur-panel) var(--ease-drawer);
}

.screen-enter-from,
.screen-leave-to {
  transform: translateX(100%);
}

@media (prefers-reduced-motion: reduce) {
  .screen-enter-active,
  .screen-leave-active {
    transition: opacity var(--dur-fast) ease;
  }

  .screen-enter-from,
  .screen-leave-to {
    opacity: 0;
    transform: none;
  }
}

.skip-link {
  position: absolute;
  top: var(--space-2);
  left: var(--space-2);
  z-index: 100;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-control);
  background: var(--ink);
  color: var(--paper);
  font-weight: 600;
  transform: translateY(-200%);

  &:focus {
    transform: none;
  }
}
</style>
