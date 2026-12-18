import type { Journey } from './planner'

/**
 * Voluntary preview of an itinerary: a marker that runs through its stages one after another, on
 * the map and on the plan alike. It is an explanation of the route, not a train: its pace has
 * nothing to do with the timetable, and nothing here says where any train is.
 *
 * Each stage (a ride or a walk) first holds still at its start (the camera frames it, the
 * transfer is pointed out), then travels its whole length with an ease-in-out. Rides take a
 * little longer when they are long, within bounds, so a short hop is still readable.
 */

/** Seconds. Holds give the camera its move (900 ms on the map) and the reader time to look. */
export const PREVIEW_TIMING = {
  firstHold: 1,
  hold: 1.4,
  /** A ride: base plus a second per this many scheduled minutes, at most `rideMax`. */
  rideBase: 2.6,
  ridePerMinutes: 12,
  rideMax: 5.2,
  walk: 2.2,
} as const

export interface PreviewStage {
  /** Index of the journey leg. */
  leg: number
  kind: 'ride' | 'walk'
  /** Seconds from the start of the preview. */
  start: number
  hold: number
  travel: number
}

export interface PreviewTimeline {
  stages: PreviewStage[]
  total: number
}

export function previewTimeline(journey: Journey): PreviewTimeline {
  const t = PREVIEW_TIMING
  const stages: PreviewStage[] = []
  let clock = 0
  journey.legs.forEach((leg, i) => {
    const hold = i === 0 ? t.firstHold : t.hold
    let travel: number = t.walk
    if (leg.kind === 'ride') {
      const times = journey.schedule?.legs[i]
      const minutes = times
        ? (times.arrive - times.depart) / 60_000
        : (leg.options[0]?.seconds ?? 0) / 60
      travel = Math.min(t.rideMax, t.rideBase + minutes / t.ridePerMinutes)
    }
    stages.push({ leg: i, kind: leg.kind, start: clock, hold, travel })
    clock += hold + travel
  })
  return { stages, total: clock }
}

export interface PreviewFrame {
  /** Index into `stages` (the last one when done). */
  stage: number
  phase: 'hold' | 'travel' | 'done'
  /** How far along the stage's path, eased, 0–1. */
  progress: number
}

/** Ease-in-out for movement on screen: starts and ends gently, like the camera. */
export const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)

export function previewFrame(timeline: PreviewTimeline, seconds: number): PreviewFrame {
  const { stages } = timeline
  if (!stages.length || seconds >= timeline.total)
    return { stage: Math.max(0, stages.length - 1), phase: 'done', progress: 1 }
  let index = stages.findIndex((s) => seconds < s.start + s.hold + s.travel)
  if (index < 0) index = stages.length - 1
  const stage = stages[index]
  if (!stage) return { stage: 0, phase: 'done', progress: 1 }
  const into = Math.max(0, seconds - stage.start)
  if (into < stage.hold) return { stage: index, phase: 'hold', progress: 0 }
  return {
    stage: index,
    phase: 'travel',
    progress: easeInOut(Math.min(1, (into - stage.hold) / stage.travel)),
  }
}

/** The clock at the start of a stage's travel: where step-by-step preview (reduced motion) rests. */
export const stageClock = (timeline: PreviewTimeline, index: number) => {
  const s = timeline.stages[index]
  return s ? s.start : 0
}
