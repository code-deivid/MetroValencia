import { onMounted, onUnmounted, readonly, ref, type Ref } from 'vue'

/**
 * The current time, updated as each minute begins while the component is on screen. It stops with
 * the component and while the tab is hidden, and catches up as soon as the tab is back.
 */
export function useNow(): Readonly<Ref<number>> {
  const now = ref(Date.now())
  let timer: ReturnType<typeof setTimeout> | undefined

  function tick() {
    clearTimeout(timer)
    if (document.hidden) return
    now.value = Date.now()
    timer = setTimeout(tick, 60_000 - (now.value % 60_000) + 20)
  }

  onMounted(() => {
    tick()
    document.addEventListener('visibilitychange', tick)
  })
  onUnmounted(() => {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', tick)
  })
  return readonly(now)
}
