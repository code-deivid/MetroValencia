import { describe, expect, it } from 'vitest'
import { assessCapabilities } from '@/map/capabilities'

const capable = {
  webgl: 'webgl2',
  deviceMemory: 8,
  hardwareConcurrency: 8,
  reducedMotion: false,
} as const

describe('assessCapabilities', () => {
  it('treats a WebGL2 device with resources as full quality', () => {
    expect(assessCapabilities(capable)).toEqual({
      supported: true,
      lowPower: false,
      reasons: [],
      reducedMotion: false,
    })
  })

  it('reports unsupported without WebGL', () => {
    expect(assessCapabilities({ ...capable, webgl: 'none' }).supported).toBe(false)
  })

  it.each([
    [{ deviceMemory: 2 }, 'memory'],
    [{ hardwareConcurrency: 2 }, 'cpu'],
    [{ saveData: true }, 'save-data'],
    [{ webgl: 'webgl' as const }, 'webgl1'],
    [{ maxTextureSize: 2048 }, 'small-textures'],
  ])('switches to low power for %o', (signal, reason) => {
    const result = assessCapabilities({ ...capable, ...signal })
    expect(result.lowPower).toBe(true)
    expect(result.reasons).toContain(reason)
  })

  it('does not penalise browsers that hide memory and CPU hints', () => {
    expect(assessCapabilities({ webgl: 'webgl2', reducedMotion: true }).lowPower).toBe(false)
  })
})
