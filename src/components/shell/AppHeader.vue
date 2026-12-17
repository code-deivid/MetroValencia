<script setup lang="ts">
import { computed } from 'vue'
import { Info, Monitor, Moon, Sun, MoreHorizontal } from 'lucide-vue-next'
import { LOCALES, LOCALE_LABELS, useI18n, type Locale } from '@/i18n'
import { usePreferences, type ThemePreference } from '@/stores/preferences'
import { useUi } from '@/stores/ui'
import BrandMark from './BrandMark.vue'
import SearchBox from './SearchBox.vue'
import NavTabs from './NavTabs.vue'
import MenuButton from '@/components/ui/MenuButton.vue'
import IconButton from '@/components/ui/IconButton.vue'

defineProps<{ mobile: boolean }>()
const { t, locale, setLocale } = useI18n()
const prefs = usePreferences()
const ui = useUi()

const localeModel = computed<Locale>({
  get: () => locale.value,
  set: (value) => void setLocale(value),
})
const localeOptions = computed(() =>
  LOCALES.map((value) => ({
    value,
    label: LOCALE_LABELS[value].native,
    hint: LOCALE_LABELS[value].short,
  })),
)
const themeOptions = computed(() => [
  { value: 'light' as const, label: t('prefs.themeLight') },
  { value: 'dark' as const, label: t('prefs.themeDark') },
  { value: 'system' as const, label: t('prefs.themeSystem') },
])
const themeModel = computed<ThemePreference>({
  get: () => prefs.theme,
  set: (value) => (prefs.theme = value),
})
const ThemeIcon = computed(() =>
  prefs.theme === 'system' ? Monitor : prefs.resolvedTheme === 'dark' ? Moon : Sun,
)
</script>

<template>
  <header class="header" :class="{ 'header--mobile': mobile }">
    <RouterLink :to="{ name: 'map' }" class="header__brand" :aria-label="t('app.name')">
      <BrandMark :with-wordmark="!mobile" />
    </RouterLink>

    <NavTabs v-if="!mobile" class="header__nav" />

    <div class="header__search">
      <SearchBox />
    </div>

    <div class="header__tools">
      <template v-if="!mobile">
        <MenuButton v-model="localeModel" :label="t('prefs.language')" :options="localeOptions">
          <template #trigger>{{ LOCALE_LABELS[locale].short }}</template>
        </MenuButton>
        <MenuButton v-model="themeModel" :label="t('prefs.theme')" :options="themeOptions">
          <template #trigger><component :is="ThemeIcon" aria-hidden="true" /></template>
        </MenuButton>
        <IconButton
          :label="t('prefs.info')"
          :pressed="ui.contextPanel === 'about'"
          @click="ui.toggleContext('about')"
        >
          <Info aria-hidden="true" />
        </IconButton>
      </template>
      <IconButton
        v-else
        :label="t('prefs.menu')"
        :pressed="ui.contextPanel === 'about'"
        @click="ui.toggleContext('about')"
      >
        <MoreHorizontal aria-hidden="true" />
      </IconButton>
    </div>
  </header>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.header {
  position: relative;
  z-index: 40;
  display: grid;
  // Brand | sections | (air) search | tools: the reference's reading order, search on the right.
  grid-template-columns: auto auto minmax(14rem, 26rem) auto;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-4);
  height: var(--header-h);
  padding: 0 var(--space-3) 0 var(--space-4);
  padding-top: env(safe-area-inset-top);
  box-sizing: content-box;
  background: var(--paper);
  border-bottom: var(--rule) solid var(--rule-color);
}

.header__brand {
  position: relative;
  display: inline-flex;
  align-items: center;
  height: 100%;
  padding-right: var(--space-5);
  text-decoration: none;
  border-radius: var(--radius-control);
}

// A hairline between the identity and the sections, as in the reference.
.header__brand::after {
  content: '';
  position: absolute;
  right: 0;
  top: 50%;
  height: 1.5rem;
  border-right: var(--rule) solid var(--rule-color);
  transform: translateY(-50%);
}

.header__nav {
  justify-self: start;
  margin-right: auto;
}

.header__search {
  justify-self: end;
  width: 100%;
}

.header__tools {
  display: flex;
  align-items: center;
  gap: 2px;
}

@include below(desktop) {
  .header {
    grid-template-columns: auto auto minmax(10rem, 1fr) auto;
    gap: var(--space-3);
  }
}

.header--mobile {
  grid-template-columns: auto 1fr auto;
  justify-content: stretch;
  gap: var(--space-2);
  padding: 0 var(--space-2) 0 var(--space-3);
  padding-top: env(safe-area-inset-top);

  .header__brand {
    padding-right: var(--space-2);

    &::after {
      display: none;
    }
  }
}
</style>
