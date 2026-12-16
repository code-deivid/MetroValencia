import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useMediaQuery } from '@/composables/useMediaQuery'
import type { ThemeName } from '@/map/style/palettes'

export type ThemePreference = 'system' | 'light' | 'dark'
export type LiteModePreference = 'auto' | 'on' | 'off'

const THEME_KEY = 'mvlc.theme'
const LITE_KEY = 'mvlc.lite'

function read<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const value = localStorage.getItem(key)
    return allowed.includes(value as T) ? (value as T) : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* storage unavailable */
  }
}

/** Durable user preferences. Locale lives in the i18n module, which owns its own persistence. */
export const usePreferences = defineStore('preferences', () => {
  const theme = ref<ThemePreference>(read(THEME_KEY, ['system', 'light', 'dark'], 'system'))
  const liteMode = ref<LiteModePreference>(read(LITE_KEY, ['auto', 'on', 'off'], 'auto'))
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)')
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  const resolvedTheme = computed<ThemeName>(() =>
    theme.value === 'system' ? (systemDark.value ? 'dark' : 'light') : theme.value,
  )

  watch(theme, (value) => write(THEME_KEY, value))
  watch(liteMode, (value) => write(LITE_KEY, value))
  watch(
    resolvedTheme,
    (value) => {
      document.documentElement.dataset.theme = value
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', value === 'dark' ? '#1b1e22' : '#fbfaf7')
    },
    { immediate: true },
  )

  return { theme, liteMode, resolvedTheme, reducedMotion }
})
