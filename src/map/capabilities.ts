/**
 * Device capability assessment. Pure function over gathered signals so the heuristic is testable;
 * `readDeviceSignals` is the only part that touches browser APIs.
 */

export interface DeviceSignals {
  webgl: 'webgl2' | 'webgl' | 'none'
  deviceMemory?: number
  hardwareConcurrency?: number
  saveData?: boolean
  reducedMotion: boolean
  maxTextureSize?: number
}

export type LowPowerReason = 'memory' | 'cpu' | 'save-data' | 'webgl1' | 'small-textures'

export interface CapabilityAssessment {
  supported: boolean
  lowPower: boolean
  reasons: LowPowerReason[]
  reducedMotion: boolean
}

export function assessCapabilities(s: DeviceSignals): CapabilityAssessment {
  const reasons: LowPowerReason[] = []
  if (s.deviceMemory !== undefined && s.deviceMemory <= 2) reasons.push('memory')
  if (s.hardwareConcurrency !== undefined && s.hardwareConcurrency <= 2) reasons.push('cpu')
  if (s.saveData) reasons.push('save-data')
  if (s.webgl === 'webgl') reasons.push('webgl1')
  if (s.maxTextureSize !== undefined && s.maxTextureSize < 4096) reasons.push('small-textures')
  return {
    supported: s.webgl !== 'none',
    lowPower: reasons.length > 0,
    reasons,
    reducedMotion: s.reducedMotion,
  }
}

interface NavigatorHints {
  deviceMemory?: number
  connection?: { saveData?: boolean }
}

export function readDeviceSignals(): DeviceSignals {
  const nav = navigator as Navigator & NavigatorHints
  let webgl: DeviceSignals['webgl'] = 'none'
  let maxTextureSize: number | undefined
  try {
    const canvas = document.createElement('canvas')
    const gl2 = canvas.getContext('webgl2')
    const gl = gl2 ?? canvas.getContext('webgl')
    if (gl) {
      webgl = gl2 ? 'webgl2' : 'webgl'
      maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  } catch {
    webgl = 'none'
  }
  return {
    webgl,
    deviceMemory: nav.deviceMemory,
    hardwareConcurrency: nav.hardwareConcurrency,
    saveData: nav.connection?.saveData,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    maxTextureSize,
  }
}
