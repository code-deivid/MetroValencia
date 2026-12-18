import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { useMediaQuery } from '@/composables/useMediaQuery'

export type LiteModePreference = 'auto' | 'on' | 'off'
/** The two views of the same network: the geographic map and the schematic plan. */
export type NetworkView = 'map' | 'plan'

const LITE_KEY = 'mvlc.lite'
const VIEW_KEY = 'mvlc.view'
const ZONES_KEY = 'mvlc.zones'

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

  /** Active view. Switching it never touches the selection or the itinerary (stores/explore). */
  const view = ref<NetworkView>(read(VIEW_KEY, ['map', 'plan'], 'map'))

  /** Fare zones on the plan: on until the user turns them off. */
  const fareZones = ref(read(ZONES_KEY, ['on', 'off'], 'on') === 'on')

  watch(liteMode, (value) => write(LITE_KEY, value))
  watch(view, (value) => write(VIEW_KEY, value))
  watch(fareZones, (value) => write(ZONES_KEY, value ? 'on' : 'off'))
  return { liteMode, reducedMotion, view, fareZones }
})
