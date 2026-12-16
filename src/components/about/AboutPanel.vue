<script setup lang="ts">
import { computed } from 'vue'
import { X, ArrowUpRight } from 'lucide-vue-next'
import { LOCALES, LOCALE_LABELS, useI18n, type Locale } from '@/i18n'
import { usePreferences, type LiteModePreference, type ThemePreference } from '@/stores/preferences'
import { useUi } from '@/stores/ui'
import { useNetwork } from '@/stores/network'
import { useNetworkStatus } from '@/composables/useNetworkStatus'
import PanelHeader from '@/components/ui/PanelHeader.vue'
import IconButton from '@/components/ui/IconButton.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import BrandMark from '@/components/shell/BrandMark.vue'

const props = defineProps<{ showPreferences: boolean }>()
const { t, locale, setLocale } = useI18n()
const prefs = usePreferences()
const ui = useUi()
const network = useNetwork()
const dataStatus = useNetworkStatus()

const networkValue = computed(() =>
  network.status === 'ready'
    ? t('about.dataNetworkValue', { date: dataStatus.gtfsDate.value })
    : network.status === 'error'
      ? t('about.dataNetworkError')
      : t('about.dataNetworkLoading'),
)
// Every ODbL file of the loaded version, as the licence requires access to the derived database.
const geometryFiles = computed(() =>
  Object.keys(network.data?.manifest.files ?? {}).filter((f) => f.startsWith('geometry/')),
)

const localeModel = computed<Locale>({ get: () => locale.value, set: (v) => void setLocale(v) })
const themeModel = computed<ThemePreference>({
  get: () => prefs.theme,
  set: (v) => (prefs.theme = v),
})
const liteModel = computed<LiteModePreference>({
  get: () => prefs.liteMode,
  set: (v) => (prefs.liteMode = v),
})
void props
</script>

<template>
  <div class="about">
    <PanelHeader :title="t('about.title')">
      <IconButton :label="t('panel.close')" @click="ui.closeContext()">
        <X aria-hidden="true" />
      </IconButton>
    </PanelHeader>

    <div class="about__body">
      <BrandMark class="about__mark" />
      <p class="about__intro">{{ t('about.intro') }}</p>

      <section class="about__notice">
        <h3>{{ t('about.unofficialTitle') }}</h3>
        <p>{{ t('about.unofficialBody') }}</p>
        <a href="https://www.metrovalencia.es/" target="_blank" rel="noopener" class="about__link">
          {{ t('about.officialLink') }}<ArrowUpRight aria-hidden="true" />
        </a>
      </section>

      <section class="about__section">
        <h3>{{ t('about.dataTitle') }}</h3>
        <dl class="about__facts">
          <div>
            <dt>{{ t('about.dataNetwork') }}</dt>
            <dd>
              <span
                class="dot"
                :class="network.status === 'ready' ? 'dot--ok' : 'dot--warn'"
                aria-hidden="true"
              />{{ networkValue }}
            </dd>
          </div>
          <div v-if="network.status === 'ready'">
            <dt>{{ t('about.dataTracks') }}</dt>
            <dd>
              <span class="dot dot--ok" aria-hidden="true" />{{
                t('about.dataTracksValue', { date: dataStatus.osmDate.value })
              }}
            </dd>
          </div>
          <div>
            <dt>{{ t('about.dataBasemap') }}</dt>
            <dd>
              <span class="dot dot--ok" aria-hidden="true" />{{ t('about.dataBasemapValue') }}
            </dd>
          </div>
          <div>
            <dt>{{ t('about.dataRealtime') }}</dt>
            <dd><span class="dot" aria-hidden="true" />{{ t('about.dataRealtimeValue') }}</dd>
          </div>
        </dl>
        <p class="about__small">{{ t('about.sourcesBody') }}</p>
      </section>

      <section v-if="network.data" class="about__section">
        <h3>{{ t('about.odblTitle') }}</h3>
        <p class="about__text">{{ t('about.odblBody') }}</p>
        <ul class="about__files">
          <li v-for="file in geometryFiles" :key="file">
            <a :href="network.data.baseUrl + file" target="_blank" rel="noopener" class="tabular">{{
              file.replace('geometry/', '')
            }}</a>
          </li>
        </ul>
        <a
          :href="network.data.baseUrl + 'manifest.json'"
          target="_blank"
          rel="noopener"
          class="about__link"
        >
          {{ t('about.odblManifest', { version: network.data.version })
          }}<ArrowUpRight aria-hidden="true" />
        </a>
      </section>

      <section class="about__section">
        <h3>{{ t('about.preferencesTitle') }}</h3>
        <div class="about__prefs">
          <template v-if="showPreferences">
            <span class="about__pref-label">{{ t('prefs.language') }}</span>
            <SegmentedControl
              v-model="localeModel"
              :label="t('prefs.language')"
              :options="LOCALES.map((value) => ({ value, label: LOCALE_LABELS[value].short }))"
              size="sm"
            />
            <span class="about__pref-label">{{ t('prefs.theme') }}</span>
            <SegmentedControl
              v-model="themeModel"
              :label="t('prefs.theme')"
              :options="[
                { value: 'light', label: t('prefs.themeLight') },
                { value: 'dark', label: t('prefs.themeDark') },
                { value: 'system', label: t('prefs.themeSystem') },
              ]"
              size="sm"
            />
          </template>
          <span class="about__pref-label">{{ t('map.lowPowerToggle') }}</span>
          <SegmentedControl
            v-model="liteModel"
            :label="t('map.lowPowerToggle')"
            :options="[
              { value: 'auto', label: t('prefs.themeSystem') },
              { value: 'on', label: t('prefs.on') },
              { value: 'off', label: t('prefs.off') },
            ]"
            size="sm"
          />
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped lang="scss">
.about {
  display: flex;
  flex-direction: column;
  min-height: 100%;
}

.about__body {
  padding: var(--space-2) var(--space-5) var(--space-8);
  overflow-y: auto;
}

.about__mark {
  :deep(svg) {
    width: 2.25rem;
    height: 2.25rem;
  }
}

.about__intro {
  margin-top: var(--space-3);
  font-size: var(--text-md);
  text-wrap: pretty;
}

.about__notice {
  margin-top: var(--space-5);
  padding: var(--space-4);
  border-radius: var(--radius-control);
  background: var(--paper-sunk);
  box-shadow: inset 0 0 0 var(--rule) var(--rule-color);

  h3 {
    font-size: var(--text-sm);
    font-weight: 600;
  }

  p {
    margin-top: var(--space-2);
    color: var(--ink-2);
    font-size: var(--text-sm);
    text-wrap: pretty;
  }
}

.about__link {
  display: inline-flex;
  align-items: center;
  gap: 0.2em;
  margin-top: var(--space-3);
  font-size: var(--text-sm);
  font-weight: 600;

  svg {
    width: 0.9rem;
    height: 0.9rem;
  }
}

.about__section {
  margin-top: var(--space-6);

  h3 {
    font-size: var(--text-sm);
    font-weight: 600;
  }
}

.about__facts {
  margin: var(--space-3) 0 0;
  border-top: var(--rule) solid var(--rule-color);

  div {
    padding: var(--space-2) 0;
    border-bottom: var(--rule) solid var(--rule-color);
  }

  dt {
    color: var(--ink-2);
    font-size: var(--text-xs);
  }

  dd {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
    margin: 2px 0 0;
    font-size: var(--text-sm);
  }
}

.dot {
  flex: none;
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background: var(--ink-3);
  transform: translateY(-1px);

  &--warn {
    background: transparent;
    box-shadow: inset 0 0 0 1.5px var(--ink-2);
  }

  &--ok {
    background: var(--ink);
  }
}

.about__text {
  margin-top: var(--space-2);
  color: var(--ink-2);
  font-size: var(--text-sm);
  text-wrap: pretty;
}

.about__files {
  display: grid;
  gap: var(--space-1);
  margin: var(--space-2) 0 0;
  padding: 0;
  list-style: none;
  font-size: var(--text-sm);

  a {
    color: var(--ink);
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 0.2em;
  }
}

.about__small {
  margin-top: var(--space-3);
  color: var(--ink-2);
  font-size: var(--text-xs);
}

.about__prefs {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: var(--space-3) var(--space-4);
  margin-top: var(--space-3);

  :deep(.segmented) {
    justify-self: start;
  }
}

.about__pref-label {
  color: var(--ink-2);
  font-size: var(--text-sm);
}
</style>
