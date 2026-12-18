import { computed } from 'vue'
import { useMediaQuery } from './useMediaQuery'

export type LayoutMode = 'mobile' | 'tablet' | 'desktop'

/**
 * Layout tiers match the breakpoints in styles/_tokens.scss. A phone on its side (wide but short)
 * keeps the phone layout: side panels would leave no map at 390 px of height.
 */
export function useLayout() {
  const tablet = useMediaQuery('(min-width: 768px)')
  const desktop = useMediaQuery('(min-width: 1024px)')
  const short = useMediaQuery('(max-height: 520px) and (max-width: 1023.98px)')
  const mode = computed<LayoutMode>(() =>
    short.value ? 'mobile' : desktop.value ? 'desktop' : tablet.value ? 'tablet' : 'mobile',
  )
  return { mode, isMobile: computed(() => mode.value === 'mobile') }
}
