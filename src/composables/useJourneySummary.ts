import { useI18n } from '@/i18n'
import { useNetwork } from '@/stores/network'
import { mainRide, rideLegs, type Journey } from '@/domain/planner'

/** The words and plates that sum up an itinerary: shared by the planner and the phone's map bar. */
export function useJourneySummary() {
  const { t } = useI18n()
  const network = useNetwork()

  const lineById = (id: string) => network.data?.lines.find((l) => l.id === id)
  const minutes = (j: Journey) => Math.max(1, Math.round(j.seconds / 60))
  const walkingMinutes = (j: Journey) => Math.max(1, Math.round(j.walkSeconds / 60))
  /** Scheduled door-to-door minutes: first departure to arrival, waits and transfers included. */
  const duration = (j: Journey) =>
    j.schedule
      ? Math.max(1, Math.round((j.schedule.arrive - j.schedule.depart) / 60_000))
      : minutes(j)

  /** How many trains, in words. Walking to the first train is not a transfer, nor a direct ride. */
  function transfers(j: Journey): string {
    const trains = rideLegs(j).length
    if (!trains) return t('planner.onlyWalk')
    if (trains > 2) return t('planner.transfersMany', { n: j.transfers })
    if (trains === 2) return t('planner.transfersOne')
    return j.walkSeconds ? t('planner.oneTrain') : t('planner.direct')
  }

  /** The lines of each option, in order; null stands for a walk. */
  const legLines = (j: Journey) =>
    j.legs.map((leg) => (leg.kind === 'ride' ? (lineById(mainRide(leg).line) ?? null) : null))

  return { lineById, minutes, walkingMinutes, transfers, legLines, duration }
}
