/**
 * Camera presets and pure helpers. No MapLibre import here so it stays unit-testable.
 * Coordinates are [longitude, latitude] (WGS84).
 */

export type LngLat = [number, number]
export type Bounds = [LngLat, LngLat]
export type Dimension = '2d' | '3d'

export interface CameraPose {
  center: LngLat
  zoom: number
  pitch: number
  bearing: number
}

/** Extent of the Metrovalencia network (official station layer, 2026-12-16) with a margin. */
export const NETWORK_BOUNDS: Bounds = [
  [-0.625, 39.06],
  [-0.3, 39.645],
]

/** Hard pan limit: the metropolitan area plus enough room to frame it on wide screens. */
export const MAX_BOUNDS: Bounds = [
  [-1.15, 38.8],
  [0.15, 39.95],
]

export const MIN_ZOOM = 8.5
export const MAX_ZOOM = 19
export const MAX_PITCH_3D = 70
export const PITCH_3D = 58

/**
 * Desktop opening shot (revision 2.2-R, after the reference render): north-north-east over
 * Ciutat Vella, with the Turia gardens crossing the frame and the shared trunk Xàtiva – Colón –
 * Alameda in the middle. z14.6 because OpenFreeMap only carries buildings from z14.
 */
export const POSE_CITY_3D: CameraPose = {
  center: [-0.369, 39.4692],
  zoom: 14.6,
  pitch: PITCH_3D,
  bearing: 16,
}

/** Mobile opening shot: flat, north-up, whole city with the inner metropolitan ring. */
export const POSE_CITY_2D: CameraPose = {
  center: [-0.3763, 39.4699],
  zoom: 12.4,
  pitch: 0,
  bearing: 0,
}

export function initialPose(dimension: Dimension): CameraPose {
  const pose = dimension === '3d' ? POSE_CITY_3D : POSE_CITY_2D
  return { ...pose, center: [pose.center[0], pose.center[1]] }
}

/**
 * Default view dimension, before any user choice. Since 17/12/2026 the author prioritises the 2D
 * geographic map everywhere; the 3D view stays one tap away (2D/3D switch) and fully working.
 * To restore 3D on desktop: `viewportWidth >= 1024 && !lowPower ? '3d' : '2d'`.
 */
export const DEFAULT_3D_ON_DESKTOP = false

/**
 * The 2D/3D switch is out of the interface since 18/12/2026: its place went to the map/plan switch.
 * The 3D view still works (engine, store, tests); set to true to bring the switch back.
 */
export const SHOW_DIMENSION_SWITCH = false

export function defaultDimension(viewportWidth: number, lowPower: boolean): Dimension {
  if (lowPower || !DEFAULT_3D_ON_DESKTOP) return '2d'
  return viewportWidth >= 1024 ? '3d' : '2d'
}

/** Pitch to use when entering a dimension, keeping the current pitch if it is already 3D-like. */
export function pitchFor(dimension: Dimension, currentPitch: number): number {
  if (dimension === '2d') return 0
  return currentPitch >= 20 ? currentPitch : PITCH_3D
}

export function normalizeBearing(bearing: number): number {
  const b = ((bearing % 360) + 360) % 360
  return b > 180 ? b - 360 : b
}

export function isInside([lng, lat]: LngLat, [[w, s], [e, n]]: Bounds): boolean {
  return lng >= w && lng <= e && lat >= s && lat <= n
}

/** Duration helper: every programmatic camera move collapses to an instant jump under reduced motion. */
export function cameraDuration(base: number, reducedMotion: boolean): number {
  return reducedMotion ? 0 : base
}

export interface Padding {
  top: number
  right: number
  bottom: number
  left: number
}

export const NO_PADDING: Padding = { top: 0, right: 0, bottom: 0, left: 0 }
