import { describe, expect, it } from 'vitest'
import {
  MAX_BOUNDS,
  NETWORK_BOUNDS,
  POSE_CITY_2D,
  POSE_CITY_3D,
  cameraDuration,
  defaultDimension,
  DEFAULT_3D_ON_DESKTOP,
  initialPose,
  isInside,
  normalizeBearing,
  pitchFor,
} from '@/map/camera'

describe('camera presets', () => {
  it('opens in 2D everywhere while 3D is off by default (kept, one switch away)', () => {
    expect(DEFAULT_3D_ON_DESKTOP).toBe(false)
    for (const width of [1920, 1440, 1024, 390]) expect(defaultDimension(width, false)).toBe('2d')
  })

  it('never opens in 3D on low-power devices', () => {
    expect(defaultDimension(1920, true)).toBe('2d')
  })

  it('returns copies so callers cannot mutate the presets', () => {
    const pose = initialPose('3d')
    pose.center[0] = 0
    expect(POSE_CITY_3D.center[0]).not.toBe(0)
    expect(initialPose('2d')).toEqual(POSE_CITY_2D)
  })

  it('keeps both opening views and the whole network inside the pan limits', () => {
    expect(isInside(POSE_CITY_3D.center, MAX_BOUNDS)).toBe(true)
    expect(isInside(POSE_CITY_2D.center, MAX_BOUNDS)).toBe(true)
    expect(isInside(NETWORK_BOUNDS[0], MAX_BOUNDS)).toBe(true)
    expect(isInside(NETWORK_BOUNDS[1], MAX_BOUNDS)).toBe(true)
  })

  it('uses a natural tilt for 3D and none for 2D', () => {
    expect(POSE_CITY_3D.pitch).toBeGreaterThanOrEqual(45)
    expect(POSE_CITY_3D.pitch).toBeLessThanOrEqual(60)
    expect(pitchFor('2d', 50)).toBe(0)
    expect(pitchFor('3d', 0)).toBe(POSE_CITY_3D.pitch)
    expect(pitchFor('3d', 35)).toBe(35)
  })

  it('normalises bearings to (-180, 180]', () => {
    expect(normalizeBearing(190)).toBe(-170)
    expect(normalizeBearing(-190)).toBe(170)
    expect(normalizeBearing(360)).toBe(0)
  })

  it('removes camera animation under reduced motion', () => {
    expect(cameraDuration(700, true)).toBe(0)
    expect(cameraDuration(700, false)).toBe(700)
  })
})
