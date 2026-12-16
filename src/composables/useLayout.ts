import { computed } from 'vue'
import { useMediaQuery } from './useMediaQuery'

export type LayoutMode = 'mobile' | 'tablet' | 'desktop'

/** Layout tiers match the breakpoints in styles/_tokens.scss. */
export function useLayout() {
  const tablet = useMediaQuery('(min-width: 768px)')
  const desktop = useMediaQuery('(min-width: 1024px)')
  const mode = computed<LayoutMode>(() =>
    desktop.value ? 'desktop' : tablet.value ? 'tablet' : 'mobile',
  )
  return { mode, isMobile: computed(() => mode.value === 'mobile') }
}
