import { Map as MapLibreMap, setWorkerUrl } from 'maplibre-gl'
// Vite bundles MapLibre's worker as its own ES module and gives us its final URL.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Locale } from '@/i18n'
import {
  MAX_BOUNDS,
  MAX_PITCH_3D,
  MAX_ZOOM,
  MIN_ZOOM,
  NO_PADDING,
  cameraDuration,
  initialPose,
  pitchFor,
  type Dimension,
  type Padding,
} from './camera'
import {
  BASEMAP_SOURCE,
  BUILDING_2D_LAYER,
  BUILDING_3D_LAYER,
  BUILDING_OPACITY,
  USER_LOCATION_SOURCE,
  buildStyle,
  type StyleOptions,
} from './style/buildStyle'
import type { ThemeName } from './style/palettes'
import { NETWORK_XRAY_LAYER } from './style/network'
import { STATION_IMAGE_RATIO, stationImageFor } from './stationImages'
import type { NetworkData } from '@/data/network'

/**
 * Owns the MapLibre instance and every listener attached to it. Vue never sees the instance:
 * components send commands and subscribe to small, typed events. `destroy()` releases all
 * listeners, timers and the WebGL context.
 */

export type MapErrorKind = 'tiles' | 'webgl-lost'

export type MapEngineEvent =
  | { type: 'ready' }
  | { type: 'error'; kind: MapErrorKind }
  | { type: 'recovered' }
  | { type: 'dimension'; dimension: Dimension }

export interface CameraState {
  bearing: number
  pitch: number
  zoom: number
}

export interface UserLocation {
  lng: number
  lat: number
  accuracy: number
}

export interface EngineInit {
  theme: ThemeName
  locale: Locale
  dimension: Dimension
  lowPower: boolean
  reducedMotion: boolean
  padding?: Padding
  /** Accessible name for the map canvas. */
  title: string
  /** Milliseconds without a successful tile before reporting the basemap as unavailable. */
  loadTimeoutMs?: number
  /** Railway network, if already loaded. */
  network?: NetworkData | null
}

const CAMERA_MOVE_MS = 750
const DIMENSION_MS = 700
/** Exponential ease-out: the camera answers at once and settles softly (motion grammar). */
const easeOutExpo = (t: number) => (t === 1 ? 1 : 1 - 2 ** (-10 * t))

type Unsubscribe = () => void

setWorkerUrl(workerUrl)

export class MapEngine {
  private readonly map: MapLibreMap
  private readonly listeners = new Set<(event: MapEngineEvent) => void>()
  private readonly cameraListeners = new Set<(camera: CameraState) => void>()
  private readonly detach: Unsubscribe[] = []
  private state: StyleOptions & { reducedMotion: boolean }
  private padding: Padding
  private frame = 0
  private loadTimer: ReturnType<typeof setTimeout> | undefined
  private dimensionTimer: ReturnType<typeof setTimeout> | undefined
  private basemapLoaded = false
  private errored = false
  private destroyed = false
  private readonly loadTimeoutMs: number
  private retrying = false

  constructor(container: HTMLElement, init: EngineInit) {
    this.state = {
      theme: init.theme,
      locale: init.locale,
      dimension: init.lowPower ? '2d' : init.dimension,
      lowPower: init.lowPower,
      reducedMotion: init.reducedMotion,
      userLocation: null,
      network: init.network ?? null,
    }
    this.padding = init.padding ?? NO_PADDING
    this.loadTimeoutMs = init.loadTimeoutMs ?? 15000
    const pose = initialPose(this.state.dimension)

    this.map = new MapLibreMap({
      container,
      style: buildStyle(this.state),
      center: pose.center,
      zoom: pose.zoom,
      pitch: pose.pitch,
      bearing: pose.bearing,
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      maxPitch: this.state.dimension === '3d' ? MAX_PITCH_3D : 0,
      maxBounds: MAX_BOUNDS,
      attributionControl: false,
      canvasContextAttributes: {
        antialias: !init.lowPower,
        powerPreference: init.lowPower ? 'low-power' : 'high-performance',
      },
      pixelRatio: init.lowPower ? Math.min(globalThis.devicePixelRatio || 1, 1.5) : undefined,
      fadeDuration: init.reducedMotion ? 0 : 250,
      dragRotate: true,
      touchPitch: true,
      cancelPendingTileRequestsWhileZooming: true,
      locale: { 'Map.Title': init.title },
    })
    this.map.setPadding(this.padding)
    // Station nodes and capsules are drawn on demand, once per shape and theme.
    this.map.setMissingStyleImageResolver((id) => {
      if (this.map.hasImage(id)) return
      const image = stationImageFor(id)
      if (image) this.map.addImage(id, image, { pixelRatio: STATION_IMAGE_RATIO })
    })
    // Development-only handle for diagnostics and performance measurement; stripped from builds.
    if (import.meta.env.DEV) (globalThis as { __mvlcMap?: MapLibreMap }).__mvlcMap = this.map
    this.bindEvents()
    this.armLoadTimeout()
  }

  // Subscriptions ---------------------------------------------------------------------------------

  on(listener: (event: MapEngineEvent) => void): Unsubscribe {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Camera updates are coalesced to one per animation frame. */
  onCamera(listener: (camera: CameraState) => void): Unsubscribe {
    this.cameraListeners.add(listener)
    listener(this.camera)
    return () => this.cameraListeners.delete(listener)
  }

  get camera(): CameraState {
    return { bearing: this.map.getBearing(), pitch: this.map.getPitch(), zoom: this.map.getZoom() }
  }

  get dimension(): Dimension {
    return this.state.dimension
  }

  // Commands --------------------------------------------------------------------------------------

  setTheme(theme: ThemeName): void {
    if (theme === this.state.theme) return
    this.state.theme = theme
    this.applyStyle()
  }

  setLocale(locale: Locale): void {
    if (locale === this.state.locale) return
    this.state.locale = locale
    this.applyStyle()
  }

  /** Draws the railway network (or removes it with null). */
  setNetwork(network: NetworkData | null): void {
    if (network === this.state.network) return
    this.state.network = network
    this.applyStyle()
  }

  setReducedMotion(reducedMotion: boolean): void {
    this.state.reducedMotion = reducedMotion
  }

  setLowPower(lowPower: boolean): void {
    if (lowPower === this.state.lowPower) return
    this.state.lowPower = lowPower
    this.map.setPixelRatio(
      lowPower ? Math.min(globalThis.devicePixelRatio || 1, 1.5) : globalThis.devicePixelRatio || 1,
    )
    if (lowPower && this.state.dimension === '3d') this.setDimension('2d')
    else this.applyStyle()
  }

  setDimension(dimension: Dimension): void {
    if (dimension === '3d' && this.state.lowPower) return
    if (dimension === this.state.dimension) return
    this.state.dimension = dimension
    clearTimeout(this.dimensionTimer)
    const duration = cameraDuration(DIMENSION_MS, this.state.reducedMotion)
    const map = this.map

    if (dimension === '3d') {
      map.setMaxPitch(MAX_PITCH_3D)
      this.setLayerVisibility(BUILDING_3D_LAYER, true)
      this.setLayerVisibility(BUILDING_2D_LAYER, false)
      this.setLayerVisibility(NETWORK_XRAY_LAYER, true)
      // Buildings stay solid: the tilt itself raises them, and when entering from far away the
      // zoom-interpolated height grows them from the ground. Rewriting the data-driven height
      // per frame would force MapLibre to re-lay out every tile, so it is deliberately avoided.
      map.setPaintProperty(BUILDING_3D_LAYER, 'fill-extrusion-opacity', BUILDING_OPACITY)
      // Below z14 there are no buildings to see: bring the city into range together with the tilt.
      const zoom = map.getZoom() < 14 ? 15 : map.getZoom()
      map.easeTo({ pitch: pitchFor('3d', map.getPitch()), zoom, duration, easing: easeOutExpo })
    } else {
      // Flattening the camera lays the buildings down; the flat layer takes over once it is overhead.
      map.easeTo({ pitch: 0, duration, easing: easeOutExpo })
      this.dimensionTimer = setTimeout(() => {
        if (this.destroyed || this.state.dimension !== '2d') return
        map.setMaxPitch(0)
        this.setLayerVisibility(BUILDING_3D_LAYER, false)
        this.setLayerVisibility(BUILDING_2D_LAYER, true)
        this.setLayerVisibility(NETWORK_XRAY_LAYER, false)
      }, duration + 50)
    }
    this.emit({ type: 'dimension', dimension })
  }

  zoomBy(delta: number): void {
    const duration = cameraDuration(220, this.state.reducedMotion)
    this.map.easeTo({ zoom: this.map.getZoom() + delta, duration })
  }

  resetNorth(): void {
    this.map.easeTo({ bearing: 0, duration: cameraDuration(450, this.state.reducedMotion) })
  }

  resetCamera(): void {
    const pose = initialPose(this.state.dimension)
    this.map.easeTo({
      ...pose,
      padding: this.padding,
      duration: cameraDuration(1000, this.state.reducedMotion),
      easing: easeOutExpo,
    })
  }

  setPadding(padding: Padding, animate = true): void {
    this.padding = padding
    this.map.easeTo({
      padding,
      duration: animate ? cameraDuration(320, this.state.reducedMotion) : 0,
    })
  }

  showUserLocation(location: UserLocation, { fly = true } = {}): void {
    this.state.userLocation = location
    const source = this.map.getSource(USER_LOCATION_SOURCE)
    if (source && 'setData' in source && typeof source.setData === 'function') {
      source.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { accuracy: location.accuracy },
            geometry: { type: 'Point', coordinates: [location.lng, location.lat] },
          },
        ],
      })
    }
    if (fly) {
      this.map.easeTo({
        center: [location.lng, location.lat],
        zoom: Math.max(this.map.getZoom(), 15),
        duration: cameraDuration(CAMERA_MOVE_MS, this.state.reducedMotion),
        easing: easeOutExpo,
      })
    }
  }

  /** Reload the style from scratch after a basemap failure. */
  retry(): void {
    this.basemapLoaded = false
    this.errored = false
    // `load` only fires once per map: after a retry, the first basemap tile signals recovery.
    this.retrying = true
    this.map.setStyle(buildStyle(this.state), { diff: false })
    this.armLoadTimeout()
  }

  setTitle(title: string): void {
    this.map.getCanvas().setAttribute('aria-label', title)
  }

  resize(): void {
    this.map.resize()
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    cancelAnimationFrame(this.frame)
    clearTimeout(this.loadTimer)
    clearTimeout(this.dimensionTimer)
    for (const off of this.detach.splice(0)) off()
    this.listeners.clear()
    this.cameraListeners.clear()
    // MapLibre's remove() also releases the WebGL context (WEBGL_lose_context).
    this.map.remove()
  }

  // Internals -------------------------------------------------------------------------------------

  private applyStyle(): void {
    // diff: true turns theme and locale changes into paint/layout updates without reloading tiles.
    this.map.setStyle(buildStyle(this.state), { diff: true })
  }

  private setLayerVisibility(id: string, visible: boolean): void {
    if (this.map.getLayer(id))
      this.map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none')
  }

  private emit(event: MapEngineEvent): void {
    for (const listener of this.listeners) listener(event)
  }

  /** Registers a MapLibre listener and remembers how to remove it in destroy(). */
  private listen<E>(type: string, handler: (event: E) => void): void {
    type Loose = (type: string, listener: (event: E) => void) => unknown
    ;(this.map.on as unknown as Loose).call(this.map, type, handler)
    this.detach.push(() => (this.map.off as unknown as Loose).call(this.map, type, handler))
  }

  private bindEvents(): void {
    // MapLibre also fires `load` when the basemap source failed (nothing left to wait for):
    // in that case the error state must stand until tiles really arrive.
    this.listen('load', () => {
      if (!this.errored) this.emit({ type: 'ready' })
    })

    this.listen('move', () => {
      if (this.frame || this.cameraListeners.size === 0) return
      this.frame = requestAnimationFrame(() => {
        this.frame = 0
        const camera = this.camera
        for (const listener of this.cameraListeners) listener(camera)
      })
    })

    this.listen('sourcedata', (event: { sourceId?: string; tile?: unknown }) => {
      if (event.sourceId === BASEMAP_SOURCE && event.tile && !this.basemapLoaded) {
        this.basemapLoaded = true
        clearTimeout(this.loadTimer)
        if (this.errored || this.retrying) {
          this.errored = false
          this.retrying = false
          this.emit({ type: 'recovered' })
        }
      }
    })

    this.listen('error', (event: { sourceId?: string; error?: { message?: string } }) => {
      // Before any basemap tile arrives, a source/TileJSON/glyph failure means no map at all.
      if (!this.basemapLoaded) this.fail('tiles')
      if (import.meta.env.DEV) console.warn('[map]', event.error?.message ?? event)
    })

    this.listen('webglcontextlost', () => this.fail('webgl-lost'))
    this.listen('webglcontextrestored', () => {
      this.errored = false
      this.emit({ type: 'recovered' })
    })
  }

  private fail(kind: MapErrorKind): void {
    if (this.errored) return
    this.errored = true
    clearTimeout(this.loadTimer)
    this.emit({ type: 'error', kind })
  }

  private armLoadTimeout(): void {
    clearTimeout(this.loadTimer)
    this.loadTimer = setTimeout(() => {
      if (!this.basemapLoaded) this.fail('tiles')
    }, this.loadTimeoutMs)
  }
}
