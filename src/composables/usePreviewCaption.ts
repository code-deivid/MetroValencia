import { computed } from 'vue'
import { useI18n } from '@/i18n'
import { useNetwork } from '@/stores/network'
import { useExplore } from '@/stores/explore'
import { mainRide } from '@/domain/planner'
import { rideDirection } from '@/domain/signage'
import { lineColours } from '@/map/style/network'

/**
 * Words for the route preview at its current moment, shared by the map's marker, the plan's
 * marker and the panel: which stage, which train and towards where, where to change. Never a
 * train's position: the panel says so next to the controls.
 */
export interface PreviewCaption {
  /** Journey leg in focus. */
  leg: number
  /** «Etapa 2 de 3» (or the arrival). */
  step: string
  /** What happens in this stage, in a sentence. */
  text: string
  /** Short label next to the marker. */
  label: string
  tone: 'ride' | 'walk' | 'transfer' | 'end'
  /** Line colour (fill) of the current ride; ink for walks and the ends. */
  accent: string
  /** Station the marker is at while holding, for the plan and the map to point it out. */
  station: string | null
}

export function usePreviewCaption() {
  const { t } = useI18n()
  const network = useNetwork()
  const explore = useExplore()

  return computed<PreviewCaption | null>(() => {
    const p = explore.preview
    const journey = explore.journey
    const data = network.data
    if (!p || !journey || !data) return null
    const name = (id: string) => network.stationName(id)
    const index = Math.min(p.stage, journey.legs.length - 1)
    const leg = journey.legs[index]
    if (!leg) return null
    const ink = 'var(--ink)'
    if (p.phase === 'done') {
      const end = leg.to
      return {
        leg: index,
        step: t('preview.arrival'),
        text: t('preview.arrive', { name: name(end) }),
        label: t('preview.labelArrive', { name: name(end) }),
        tone: 'end',
        accent: ink,
        station: end,
      }
    }
    const step = t('preview.step', { n: index + 1, total: p.stages })
    const holding = p.phase === 'hold'
    const changing = index > 0
    if (leg.kind === 'walk') {
      return {
        leg: index,
        step,
        text: t('preview.walk', { from: name(leg.from), to: name(leg.to) }),
        label: holding
          ? t(changing ? 'preview.labelChange' : 'preview.labelStart', { name: name(leg.from) })
          : t('preview.labelWalk', { name: name(leg.to) }),
        tone: holding ? (changing ? 'transfer' : 'end') : 'walk',
        accent: ink,
        station: holding ? leg.from : null,
      }
    }
    const ride = mainRide(leg)
    const line = data.lines.find((l) => l.id === ride.line)
    const direction = rideDirection(ride, data).destination.name
    const ref = line?.ref ?? ride.line
    return {
      leg: index,
      step,
      text: t(line?.mode === 'tram' ? 'preview.tram' : 'preview.metro', {
        ref,
        direction,
        from: name(leg.from),
        to: name(leg.to),
      }),
      label: holding
        ? t(changing ? 'preview.labelChange' : 'preview.labelStart', { name: name(leg.from) })
        : t('preview.labelRide', { ref, direction }),
      tone: holding ? (changing ? 'transfer' : 'end') : 'ride',
      accent: line ? lineColours(line).fill : ink,
      station: holding ? leg.from : null,
    }
  })
}
