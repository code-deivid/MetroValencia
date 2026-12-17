import { beforeEach, describe, expect, it, vi } from 'vitest'

// A minimal stand-in for MapLibre's Map: records listeners so we can check they are all removed.
const instances: FakeMap[] = []

class FakeMap {
  listeners = new Map<string, Set<(e: unknown) => void>>()
  options: Record<string, unknown>
  removed = false
  pitch = 0
  zoom = 12
  bearing = 0
  maxPitch = 0
  layout: Record<string, string> = {}
  paint: Record<string, unknown> = {}
  easeCalls: Record<string, unknown>[] = []
  styles: unknown[] = []
  canvas = document.createElement('canvas')
  constructor(options: Record<string, unknown>) {
    this.options = options
    this.pitch = (options.pitch as number) ?? 0
    this.zoom = (options.zoom as number) ?? 0
    this.maxPitch = (options.maxPitch as number) ?? 60
    instances.push(this)
  }
  on(type: string, fn: (e: unknown) => void) {
    const set = this.listeners.get(type) ?? new Set()
    set.add(fn)
    this.listeners.set(type, set)
    return this
  }
  off(type: string, fn: (e: unknown) => void) {
    this.listeners.get(type)?.delete(fn)
    return this
  }
  fire(type: string, event: unknown = {}) {
    for (const fn of this.listeners.get(type) ?? []) fn(event)
  }
  listenerCount() {
    return [...this.listeners.values()].reduce((n, set) => n + set.size, 0)
  }
  remove() {
    this.removed = true
  }
  setPadding() {}
  resolver: ((id: string) => void) | null = null
  images = new Map<string, unknown>()
  setMissingStyleImageResolver(fn: (id: string) => void) {
    this.resolver = fn
  }
  hasImage(id: string) {
    return this.images.has(id)
  }
  addImage(id: string, image: unknown) {
    this.images.set(id, image)
  }
  getBearing() {
    return this.bearing
  }
  getPitch() {
    return this.pitch
  }
  getZoom() {
    return this.zoom
  }
  setMaxPitch(v: number) {
    this.maxPitch = v
  }
  custom = new Map<string, unknown>()
  styleLoaded = true
  getLayer(id: string) {
    return id === 'route-chevrons' ? this.custom.get(id) : {}
  }
  addLayer(layer: { id: string }, before?: string) {
    this.custom.set(layer.id, { layer, before })
  }
  getLayersOrder() {
    return ['route-casing', 'route-contour', 'route-line', 'label-landmark', 'route-stop']
  }
  isStyleLoaded() {
    return this.styleLoaded
  }
  once(type: string, fn: (e: unknown) => void) {
    const wrapped = (e: unknown) => {
      this.off(type, wrapped)
      fn(e)
    }
    return this.on(type, wrapped)
  }
  triggerRepaint() {}
  isMoving() {
    return false
  }
  setLayoutProperty(id: string, _p: string, v: string) {
    this.layout[id] = v
  }
  setPaintProperty(id: string, p: string, v: unknown) {
    this.paint[`${id}.${p}`] = v
  }
  easeTo(opts: Record<string, unknown>) {
    this.easeCalls.push(opts)
    if (typeof opts.pitch === 'number') this.pitch = opts.pitch
    if (typeof opts.zoom === 'number') this.zoom = opts.zoom
  }
  setStyle(style: unknown) {
    this.styles.push(style)
  }
  getSource() {
    return undefined
  }
  setPixelRatio() {}
  getCanvas() {
    return this.canvas
  }
  resize() {}
}

vi.mock('maplibre-gl', () => ({ Map: FakeMap, setWorkerUrl: vi.fn() }))
vi.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}))
vi.mock('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url', () => ({ default: '/worker.js' }))

const { MapEngine } = await import('@/map/MapEngine')

function latestMap(): FakeMap {
  const map = instances.at(-1)
  if (!map) throw new Error('No map was created')
  return map
}

const init = {
  theme: 'light' as const,
  locale: 'es' as const,
  dimension: '3d' as const,
  lowPower: false,
  reducedMotion: false,
  title: 'Mapa',
  loadTimeoutMs: 50,
}

describe('MapEngine', () => {
  beforeEach(() => {
    instances.length = 0
    vi.useRealTimers()
  })

  it('removes every MapLibre listener and the map itself on destroy', () => {
    const engine = new MapEngine(document.createElement('div'), init)
    const map = latestMap()
    expect(map.listenerCount()).toBeGreaterThan(0)
    engine.destroy()
    expect(map.listenerCount()).toBe(0)
    expect(map.removed).toBe(true)
    engine.destroy() // idempotent
  })

  it('stops notifying subscribers after destroy', () => {
    const engine = new MapEngine(document.createElement('div'), init)
    const seen: string[] = []
    engine.on((e) => seen.push(e.type))
    latestMap().fire('load')
    engine.destroy()
    latestMap().fire('load')
    expect(seen).toEqual(['ready'])
  })

  it('reports the basemap as unavailable when no tile arrives in time', async () => {
    vi.useFakeTimers()
    const engine = new MapEngine(document.createElement('div'), init)
    const seen: unknown[] = []
    engine.on((e) => seen.push(e))
    await vi.advanceTimersByTimeAsync(60)
    expect(seen).toContainEqual({ type: 'error', kind: 'tiles' })
    engine.destroy()
  })

  it('recovers when tiles arrive after a failure', () => {
    const engine = new MapEngine(document.createElement('div'), init)
    const seen: string[] = []
    engine.on((e) => seen.push(e.type))
    latestMap().fire('error', { error: { message: 'offline' } })
    latestMap().fire('sourcedata', { sourceId: 'openmaptiles', tile: {} })
    expect(seen).toEqual(['error', 'recovered'])
    engine.destroy()
  })

  it('keeps the error state when MapLibre fires load after the basemap failed', () => {
    const engine = new MapEngine(document.createElement('div'), init)
    const seen: string[] = []
    engine.on((e) => seen.push(e.type))
    latestMap().fire('error', { error: { message: 'tilejson failed' } })
    latestMap().fire('load')
    expect(seen).toEqual(['error'])
    engine.destroy()
  })

  it('reports recovery after a successful retry', () => {
    const engine = new MapEngine(document.createElement('div'), init)
    const map = latestMap()
    const seen: string[] = []
    engine.on((e) => seen.push(e.type))
    map.fire('error', { error: { message: 'offline' } })
    engine.retry()
    map.fire('sourcedata', { sourceId: 'openmaptiles', tile: {} })
    expect(seen).toEqual(['error', 'recovered'])
    engine.destroy()
  })

  it('animates into 2D and locks the pitch once the move ends', async () => {
    vi.useFakeTimers()
    const engine = new MapEngine(document.createElement('div'), init)
    const map = latestMap()
    engine.setDimension('2d')
    expect(map.easeCalls.at(-1)).toMatchObject({ pitch: 0, duration: 700 })
    await vi.advanceTimersByTimeAsync(800)
    expect(map.maxPitch).toBe(0)
    expect(map.layout['building-3d']).toBe('none')
    expect(map.layout['building-2d']).toBe('visible')
    engine.destroy()
  })

  it('brings the camera into building range when entering 3D from far away', () => {
    const engine = new MapEngine(document.createElement('div'), { ...init, dimension: '2d' })
    const map = latestMap()
    map.zoom = 12
    engine.setDimension('3d')
    expect(map.easeCalls.at(-1)).toMatchObject({ zoom: 14.6 })
    expect(map.layout['building-3d']).toBe('visible')
    engine.destroy()
  })

  it('jumps instead of animating under reduced motion', () => {
    const engine = new MapEngine(document.createElement('div'), { ...init, reducedMotion: true })
    engine.resetCamera()
    expect(latestMap().easeCalls.at(-1)).toMatchObject({ duration: 0 })
    engine.destroy()
  })

  it('refuses 3D in low-power mode', () => {
    const engine = new MapEngine(document.createElement('div'), { ...init, lowPower: true })
    expect(engine.dimension).toBe('2d')
    engine.setDimension('3d')
    expect(engine.dimension).toBe('2d')
    engine.destroy()
  })

  it('changes theme through a style diff, not a reload', () => {
    const engine = new MapEngine(document.createElement('div'), init)
    const map = latestMap()
    const setStyle = vi.spyOn(map, 'setStyle')
    engine.setTheme('dark')
    expect(setStyle).toHaveBeenCalledWith(expect.anything(), { diff: true })
    engine.setTheme('dark')
    expect(setStyle).toHaveBeenCalledTimes(1)
    engine.destroy()
  })

  it('adds the railway network through a style diff', async () => {
    const { sampleNetwork } = await import('./fixtures/network')
    const engine = new MapEngine(document.createElement('div'), init)
    const map = latestMap()
    engine.setNetwork(sampleNetwork())
    const style = map.styles.at(-1) as { layers: { id: string }[] }
    expect(style.layers.some((l) => l.id === 'network-lane')).toBe(true)
    engine.destroy()
  })

  it('puts the direction chevrons back after a full style load, over the route line', () => {
    new MapEngine(document.createElement('div'), init)
    const map = latestMap()
    map.fire('style.load')
    expect(map.custom.get('route-chevrons')).toMatchObject({ before: 'label-landmark' })
    map.custom.clear() // a full reload (retry) drops custom layers
    map.fire('style.load')
    expect(map.custom.has('route-chevrons')).toBe(true)
  })

  it('resolves station images on demand and ignores unknown ones', () => {
    const engine = new MapEngine(document.createElement('div'), init)
    const map = latestMap()
    expect(map.resolver).toBeTypeOf('function')
    map.resolver!('not-ours')
    expect(map.images.size).toBe(0)
    engine.destroy()
  })
})
