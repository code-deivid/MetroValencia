import type { Padding } from '@/map/camera'

/**
 * Camera of the schematic plan: pure helpers, no DOM. A view maps plan units to screen pixels as
 * `screen = plan × k + (x, y)`, applied as one transform on the drawing, never by rebuilding it.
 */

export interface View {
  k: number
  x: number
  y: number
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** The plan's frame on screen: its size and the panels laid over it. */
export interface Frame {
  width: number
  height: number
  padding: Padding
}

/** Safety margin around a framed box, inside the visible area (px). */
export const FIT_MARGIN = 24
/** Closest zoom: plan units are font-size units, so names reach about 50 px. */
export const MAX_SCALE = 3
/** How far out the user can zoom, relative to the whole network fitting the screen. */
const MIN_SCALE_OF_FIT = 0.6
/** Part of the drawing that always stays on screen (px). */
const KEEP_VISIBLE = 96

/** The part of the frame not covered by panels. */
export function visibleArea({ width, height, padding }: Frame): Box {
  return {
    x: padding.left,
    y: padding.top,
    width: Math.max(1, width - padding.left - padding.right),
    height: Math.max(1, height - padding.top - padding.bottom),
  }
}

/** Grows a box by `by` plan units on every side. */
export function inflate(box: Box, by: number): Box {
  return { x: box.x - by, y: box.y - by, width: box.width + by * 2, height: box.height + by * 2 }
}

export function union(boxes: Box[]): Box | null {
  if (!boxes.length) return null
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const b of boxes) {
    left = Math.min(left, b.x)
    top = Math.min(top, b.y)
    right = Math.max(right, b.x + b.width)
    bottom = Math.max(bottom, b.y + b.height)
  }
  return { x: left, y: top, width: right - left, height: bottom - top }
}

/** The view that shows `box` whole and centred in the visible area, at most at `maxScale`. */
export function fitView(box: Box, frame: Frame, maxScale = MAX_SCALE): View {
  const area = visibleArea(frame)
  const margin = Math.min(FIT_MARGIN, area.width / 8, area.height / 8)
  const k = Math.min(
    maxScale,
    (area.width - margin * 2) / Math.max(1, box.width),
    (area.height - margin * 2) / Math.max(1, box.height),
  )
  return centreOn([box.x + box.width / 2, box.y + box.height / 2], k, frame)
}

/** The view at scale `k` with a plan point in the middle of the visible area. */
export function centreOn([px, py]: [number, number], k: number, frame: Frame): View {
  const area = visibleArea(frame)
  return { k, x: area.x + area.width / 2 - px * k, y: area.y + area.height / 2 - py * k }
}

/** The plan point in the middle of the visible area. */
export function centreOf(view: View, frame: Frame): [number, number] {
  const area = visibleArea(frame)
  return [(area.x + area.width / 2 - view.x) / view.k, (area.y + area.height / 2 - view.y) / view.k]
}

export interface Limits {
  min: number
  max: number
}

/** Zoom limits for a drawing: from a little smaller than the whole network to street detail. */
export function scaleLimits(content: Box, frame: Frame): Limits {
  const whole = fitView(content, frame, Infinity).k
  return { min: Math.min(whole * MIN_SCALE_OF_FIT, MAX_SCALE), max: Math.max(MAX_SCALE, whole) }
}

/** Zooms by `factor` keeping the plan point under `at` (screen px) where it is. */
export function zoomAt(
  view: View,
  factor: number,
  [sx, sy]: [number, number],
  limits: Limits,
): View {
  const k = Math.min(limits.max, Math.max(limits.min, view.k * factor))
  const ratio = k / view.k
  return { k, x: sx - (sx - view.x) * ratio, y: sy - (sy - view.y) * ratio }
}

/**
 * Keeps part of the drawing on screen: whatever the drag, at least `KEEP_VISIBLE` px of it (or all
 * of it, when smaller) stays inside the visible area, so the plan can never be lost.
 */
export function clampView(view: View, content: Box, frame: Frame, limits?: Limits): View {
  const k = limits ? Math.min(limits.max, Math.max(limits.min, view.k)) : view.k
  const area = visibleArea(frame)
  const axis = (
    offset: number,
    start: number,
    size: number,
    areaStart: number,
    areaSize: number,
  ) => {
    const keep = Math.min(KEEP_VISIBLE, size * k, areaSize)
    const lowest = areaStart + keep - (start + size) * k
    const highest = areaStart + areaSize - keep - start * k
    return Math.min(highest, Math.max(lowest, offset))
  }
  return {
    k,
    x: axis(view.x, content.x, content.width, area.x, area.width),
    y: axis(view.y, content.y, content.height, area.y, area.height),
  }
}

/** Exponential ease-out, as the map camera: answers at once and settles softly. */
export const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t))

/**
 * In-between view of a camera move: the centre travels in plan units and the scale in log space,
 * so zooming out and in again reads as one continuous move.
 */
export function between(from: View, to: View, t: number, frame: Frame): View {
  const [a, b] = [centreOf(from, frame), centreOf(to, frame)]
  const k = Math.exp(Math.log(from.k) + (Math.log(to.k) - Math.log(from.k)) * t)
  return centreOn([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], k, frame)
}
