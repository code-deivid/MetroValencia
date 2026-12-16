import { getCurrentScope, onScopeDispose, ref, type Ref } from 'vue'

/** Reactive matchMedia. The listener is removed when the calling scope is disposed. */
export function useMediaQuery(query: string): Ref<boolean> {
  const media = typeof matchMedia === 'function' ? matchMedia(query) : null
  const matches = ref(media?.matches ?? false)
  if (media) {
    const update = (event: MediaQueryListEvent) => (matches.value = event.matches)
    media.addEventListener('change', update)
    if (getCurrentScope()) onScopeDispose(() => media.removeEventListener('change', update))
  }
  return matches
}
