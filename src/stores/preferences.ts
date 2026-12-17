import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { useMediaQuery } from '@/composables/useMediaQuery'

export type LiteModePreference = 'auto' | 'on' | 'off'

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
  const liteMode = ref<LiteModePreference>(read(LITE_KEY, ['auto', 'on', 'off'], 'auto'))
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  watch(liteMode, (value) => write(LITE_KEY, value))
  return { liteMode, reducedMotion }
})
