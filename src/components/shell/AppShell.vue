<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import { PanelLeftOpen } from 'lucide-vue-next'
import { useI18n, type MessageKey } from '@/i18n'
import { useLayout } from '@/composables/useLayout'
import { provideMapHandle } from '@/composables/useMapEngine'
import { useUi } from '@/stores/ui'
import { usePreferences } from '@/stores/preferences'
import { useNetwork } from '@/stores/network'
import { useNetworkStatus } from '@/composables/useNetworkStatus'
import { defaultDimension, type Padding } from '@/map/camera'
import AppHeader from './AppHeader.vue'
import NavTabs from './NavTabs.vue'
import MapStage from '@/components/map/MapStage.vue'
import SidePanel from '@/components/ui/SidePanel.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import AboutPanel from '@/components/about/AboutPanel.vue'
import StationCard from '@/components/station/StationCard.vue'
import { useExplore } from '@/stores/explore'

const PANEL_LEFT_PX = 320
const PANEL_RIGHT_PX = 380

const { t } = useI18n()
const ui = useUi()
usePreferences()
const route = useRoute()
const explore = useExplore()
const contextLabel = computed(() =>
  ui.contextPanel === 'station' ? t('station.label') : t('about.title'),
)
const { mode, isMobile } = useLayout()
provideMapHandle()

// Opening state depends on the device: 3D and an open network panel on desktop only.
ui.dimension = defaultDimension(window.innerWidth, false)
ui.leftPanelOpen = mode.value === 'desktop'

const sheetHeight = ref(0)

const insets = computed(() => {
  if (isMobile.value) return { left: 0, right: 0, bottom: sheetHeight.value }
  return {
    left: ui.leftPanelOpen ? PANEL_LEFT_PX : 0,
    right: ui.contextPanel ? PANEL_RIGHT_PX : 0,
    bottom: 0,
  }
})

const padding = computed<Padding>(() => ({ top: 0, ...insets.value }))

const stageVars = computed(() => ({
  '--inset-left': `${insets.value.left}px`,
  '--inset-right': `${insets.value.right}px`,
  '--inset-bottom': `${insets.value.bottom}px`,
}))

watch(
  () => ui.contextPanel,
  (panel) => {
    if (panel && isMobile.value && ui.sheetSnap === 'peek') ui.sheetSnap = 'half'
  },
)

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
  if (event.key === '[' && !isMobile.value) ui.toggleLeftPanel()
  if (event.key === 'Escape' && ui.contextPanel) ui.closeContext()
}
const network = useNetwork()
const dataStatus = useNetworkStatus()
onMounted(() => {
  document.addEventListener('keydown', onKey)
  void network.load()
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="shell" :data-layout="mode">
    <a class="skip-link" href="#map">{{ t('app.skipToMap') }}</a>
    <AppHeader :mobile="isMobile" />

    <main class="stage" :style="stageVars">
      <MapStage :padding="padding" :compact="isMobile" />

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

      <BottomSheet
        v-else
        v-model:snap="ui.sheetSnap"
        :label="ui.contextPanel ? contextLabel : t('network.title')"
        :handle-label="t('sheet.handle')"
        :expand-label="t('sheet.expand')"
        :collapse-label="t('sheet.collapse')"
        @visible-height="sheetHeight = $event"
      >
        <template v-if="!ui.contextPanel" #header>
          <div class="sheet-tabs" data-sheet-no-drag>
            <NavTabs compact />
          </div>
          <p class="sheet-status">
            <span
              class="sheet-status__dot"
              :class="{ 'sheet-status__dot--ready': network.status === 'ready' }"
              aria-hidden="true"
            /><span class="tabular">{{ dataStatus.label.value }}</span>
          </p>
        </template>
        <StationCard
          v-if="ui.contextPanel === 'station' && explore.stationId"
          :key="explore.stationId"
          :station-id="explore.stationId"
          variant="sheet"
        />
        <AboutPanel v-else-if="ui.contextPanel === 'about'" :show-preferences="true" />
        <RouterView v-else v-slot="{ Component }">
          <component :is="Component" variant="sheet" />
        </RouterView>
      </BottomSheet>
    </main>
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

.sheet-tabs {
  padding: 0 var(--space-4) var(--space-2);
}

.sheet-status {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: 0 var(--space-4) var(--space-3);
  color: var(--ink-2);
  font-size: var(--text-xs);
}

.sheet-status__dot {
  flex: none;
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1.5px var(--ink-2);

  &--ready {
    background: var(--ink-2);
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
