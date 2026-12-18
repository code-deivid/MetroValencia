import { useRouter } from 'vue-router'
import { useExplore } from '@/stores/explore'
import { useUi } from '@/stores/ui'

/** What a click or tap landed on, in either view. */
export type Pick = { kind: 'station'; id: string } | { kind: 'line'; id: string } | { kind: 'none' }

/**
 * One meaning for a click on the network, whether on the geographic map or on the plan: a station
 * opens its card, a line opens its diagram, empty space puts the current selection away. The view
 * that was clicked keeps its camera (moveCamera: false).
 */
export function usePick() {
  const explore = useExplore()
  const ui = useUi()
  const router = useRouter()

  return function pick(target: Pick) {
    if (target.kind === 'station') {
      explore.selectStation(target.id, { moveCamera: false })
    } else if (target.kind === 'line') {
      if (router.currentRoute.value.name !== 'map') void router.push({ name: 'map' })
      ui.toggleLeftPanel(true)
      explore.selectLine(target.id, { moveCamera: false })
    } else if (ui.contextPanel === 'station') {
      explore.closeStation()
    } else if (explore.lineId && !explore.plannerOpen) {
      explore.selectLine(null)
    }
  }
}
