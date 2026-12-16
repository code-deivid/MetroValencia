import { getCurrentScope, onScopeDispose, ref } from 'vue'

/** Fullscreen on the whole app shell so panels and controls stay available. */
export function useFullscreen() {
  const supported = typeof document !== 'undefined' && document.fullscreenEnabled === true
  const active = ref(supported && document.fullscreenElement !== null)

  const sync = () => (active.value = document.fullscreenElement !== null)
  if (supported) {
    document.addEventListener('fullscreenchange', sync)
    if (getCurrentScope())
      onScopeDispose(() => document.removeEventListener('fullscreenchange', sync))
  }

  async function toggle() {
    if (!supported) return
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    } catch {
      /* rejected by the browser (e.g. not triggered by a user gesture) */
    }
  }

  return { supported, active, toggle }
}
