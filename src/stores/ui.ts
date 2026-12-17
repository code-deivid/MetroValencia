import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { Dimension } from '@/map/camera'

export type ContextPanel = 'about' | 'station' | null
export type SheetSnap = 'peek' | 'half' | 'full'

/** Session UI state shared between the shell, the panels and the map. Not persisted. */
export const useUi = defineStore('ui', () => {
  const leftPanelOpen = ref(true)
  const contextPanel = ref<ContextPanel>(null)
  const sheetSnap = ref<SheetSnap>('peek')
  const dimension = ref<Dimension>('2d')

  function toggleLeftPanel(open = !leftPanelOpen.value) {
    leftPanelOpen.value = open
  }

  /** Toggles a context panel (the About button opens and closes it). */
  function toggleContext(panel: Exclude<ContextPanel, null>) {
    contextPanel.value = contextPanel.value === panel ? null : panel
  }

  /** Shows a context panel, replacing whatever was there. */
  function openContext(panel: Exclude<ContextPanel, null>) {
    contextPanel.value = panel
  }

  function closeContext() {
    contextPanel.value = null
  }

  return {
    leftPanelOpen,
    contextPanel,
    sheetSnap,
    dimension,
    toggleLeftPanel,
    toggleContext,
    openContext,
    closeContext,
  }
})
