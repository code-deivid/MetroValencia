import { Map as MapLibreMap, Marker, setWorkerUrl, type CustomLayerInterface } from 'maplibre-gl'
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
import { LABEL_PLATE_IMAGE, PLATE_RATIO, drawLabelPlate } from './labelPlate'
import { PLANE_IMAGE, PLANE_RATIO, drawPlane } from './landmarkImage'
import { toMercator } from './mercator'
import { WALK_PLATE_IMAGE, drawWalkPlate } from './walkPlate'
import { LanesLayer } from './rail/LanesLayer'
import { MarksLayer } from './rail/MarksLayer'
import { RailScene } from './rail/scene'
import { SPACER_IMAGE, SPACER_PX, SPECIAL_STOP_LAYER, STATION_LABEL_LAYER } from './style/network'
import type { NetworkData } from '@/data/network'
import { ChevronLayer, type ChevronLeg } from './chevrons'
import {
  PREVIEW_LEG,
  EMPTY_ROUTE,
  NO_FOCUS,
  ROUTE_SOURCE,
  focusState,
  type MapFocus,
  type RouteFeatures,
} from './style/focus'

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
  /** The user clicked (or tapped) a station, a line or empty map. */
  | { type: 'pick'; target: MapPick }

export type MapPick =
  { kind: 'station'; id: string } | { kind: 'line'; id: string } | { kind: 'none' }

/** Stations of the itinerary, and every station name: both answer like the station symbol. */
const ROUTE_STOP_LAYERS = ['route-key-stop', 'route-stop']
const LABEL_LAYERS = ['route-label', STATION_LABEL_LAYER]
/**
 * Fingers and mice miss small targets: a pick also answers this close to the edge of what is drawn.
 * `touching` is being on the symbol itself, which wins over a name that happens to cover it.
 */
const PICK_PX = { touching: 2, station: 11, line: 8 }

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

/** What the route preview shows on the map at one moment. */
export interface PreviewMarker {
  at: [number, number]
  /** Journey leg in focus. */
  leg: number
  label: string
  /** `ride`, `walk`, `transfer` (holding at a change of train), `end` (origin or destination). */
  tone: 'ride' | 'walk' | 'transfer' | 'end'
  /** Colour of the current line, for the marker's ring. */
  accent: string
}

export class MapEngine {
  private readonly map: MapLibreMap
  private readonly listeners = new Set<(event: MapEngineEvent) => void>()
  private readonly cameraListeners = new Set<(camera: CameraState) => void>()
  private readonly detach: Unsubscribe[] = []
  private state: StyleOptions & {
    reducedMotion: boolean
    focus: MapFocus
    route: RouteFeatures
  }
  private padding: Padding
  private frame = 0
  private loadTimer: ReturnType<typeof setTimeout> | undefined
  private dimensionTimer: ReturnType<typeof setTimeout> | undefined
  private basemapLoaded = false
  private errored = false
  private destroyed = false
  private readonly loadTimeoutMs: number
  /** Direction marks over the itinerary (a custom WebGL layer, outside the style document). */
  private readonly chevrons = new ChevronLayer()
  /** The railway: what it shows, and the two layers that draw it. */
  private readonly scene = new RailScene()
  private readonly lanes = new LanesLayer(this.scene)
  private readonly marks = new MarksLayer(this.scene)
  private lastMove: (() => void) | null = null
  private retrying = false
  /** Route preview: a DOM marker (moved per frame without touching the style) and its label. */
  private previewMarker: Marker | null = null
  private previewLabel: HTMLElement | null = null
  private previewLeg = -1

  constructor(container: HTMLElement, init: EngineInit) {
    this.state = {
      locale: init.locale,
      dimension: init.lowPower ? '2d' : init.dimension,
      lowPower: init.lowPower,
      reducedMotion: init.reducedMotion,
      userLocation: null,
      network: init.network ?? null,
      focus: NO_FOCUS,
      route: EMPTY_ROUTE,
    }
    this.chevrons.setStill(init.reducedMotion)
    this.scene.setStill(init.reducedMotion)
    this.scene.setNetwork(this.state.network ?? null)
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
    // Our own images (the plates behind names and walking times, the spacer) are made the first time they are needed.
    this.map.setMissingStyleImageResolver((id) => {
      if (this.map.hasImage(id)) return
      if (id === SPACER_IMAGE)
        this.map.addImage(id, {
          width: SPACER_PX,
          height: SPACER_PX,
          data: new Uint8Array(SPACER_PX * SPACER_PX * 4),
        })
      if (id === PLANE_IMAGE) {
        const plane = drawPlane()
        if (plane) this.map.addImage(id, plane, { pixelRatio: PLANE_RATIO })
        return
      }
      const image =
        id === LABEL_PLATE_IMAGE
          ? drawLabelPlate()
          : id === WALK_PLATE_IMAGE
            ? drawWalkPlate()
            : null
      if (!image) return
      const { stretchX, stretchY, content, ...pixels } = image
      this.map.addImage(id, pixels, { pixelRatio: PLATE_RATIO, stretchX, stretchY, content })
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

  setLocale(locale: Locale): void {
    if (locale === this.state.locale) return
    this.state.locale = locale
    this.applyStyle()
  }

  /** Draws the railway network (or removes it with null). */
  setNetwork(network: NetworkData | null): void {
    if (network === this.state.network) return
    this.state.network = network
    this.scene.setNetwork(network)
    this.applyStyle()
  }

  /** Lines, stations and names kept at full strength; the rest of the network is dimmed. */
  setFocus(focus: MapFocus): void {
    this.state.focus = focus
    this.scene.setFocus(focus)
    this.map.triggerRepaint()
    this.whenStyleReady(() => {
      // The latest focus, should another one have arrived while waiting.
      for (const [key, value] of Object.entries(focusState(this.state.focus)))
        this.map.setGlobalStateProperty(key, value)
    })
  }

  /** Draws an itinerary (or clears it with null). */
  setRoute(route: RouteFeatures | null): void {
    this.state.route = route ?? EMPTY_ROUTE
    this.setSourceData(ROUTE_SOURCE, this.state.route)
  }

  /** Direction chevrons along the itinerary's rides, in travel order (or none with null). */
  setArrows(legs: ChevronLeg[] | null): void {
    this.chevrons.setLegs(legs)
    this.whenStyleReady(() => this.ensureLayers())
  }

  /**
   * The route preview's marker and the leg it is on (the other legs step back), or none with
   * null. Called every frame while the preview plays: only the marker's position moves.
   */
  setPreview(preview: PreviewMarker | null): void {
    const leg = preview?.leg ?? -1
    if (leg !== this.previewLeg) {
      this.previewLeg = leg
      this.whenStyleReady(() => this.map.setGlobalStateProperty(PREVIEW_LEG, this.previewLeg))
    }
    if (!preview) {
      this.previewMarker?.remove()
      this.previewMarker = null
      this.previewLabel = null
      return
    }
    if (!this.previewMarker) {
      const element = document.createElement('div')
      element.className = 'preview-marker'
      element.setAttribute('data-testid', 'map-preview')
      const ring = document.createElement('span')
      ring.className = 'preview-marker__ring'
      const label = document.createElement('span')
      label.className = 'preview-marker__label'
      element.append(ring, label)
      this.previewLabel = label
      this.previewMarker = new Marker({ element, anchor: 'center' })
        .setLngLat(preview.at)
        .addTo(this.map)
    }
    this.previewMarker.setLngLat(preview.at)
    const element = this.previewMarker.getElement()
    element.dataset.tone = preview.tone
    element.style.setProperty('--preview-accent', preview.accent)
    if (this.previewLabel && this.previewLabel.textContent !== preview.label)
      this.previewLabel.textContent = preview.label
  }

  /** Marks the selected station on the map (or clears it with null). */
  setSelected(station: string | null): void {
    this.scene.setSelected(station)
    this.map.triggerRepaint()
  }

  /** Brings a point into view, zooming in to at least `minZoom`. */
  focusPoint(center: [number, number], minZoom = 14.5): void {
    const zoom = Math.max(this.map.getZoom(), minZoom)
    this.move(() =>
      this.map.easeTo({
        center,
        zoom,
        padding: this.padding,
        duration: cameraDuration(CAMERA_MOVE_MS, this.state.reducedMotion),
        easing: easeOutExpo,
      }),
    )
  }

  /** Frames a set of coordinates inside the visible area (panels excluded). */
  fitTo(coordinates: [number, number][], maxZoom = 15.5): void {
    if (!coordinates.length) return
    let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity]
    for (const [x, y] of coordinates) {
      w = Math.min(w, x)
      e = Math.max(e, x)
      s = Math.min(s, y)
      n = Math.max(n, y)
    }
    // Room for the station names at the ends, and for the map controls on the right.
    const margin = { top: 56, bottom: 56, left: 64, right: 96 }
    this.move(() =>
      this.map.fitBounds(
        [
          [w, s],
          [e, n],
        ],
        {
          // Added to the map padding (the panels), which MapLibre already applies.
          padding: margin,
          maxZoom,
          bearing: this.map.getBearing(),
          pitch: this.map.getPitch(),
          duration: cameraDuration(900, this.state.reducedMotion),
          easing: easeOutExpo,
        },
      ),
    )
  }

  /**
   * Starts a programmed camera move and remembers it: if a panel opens meanwhile (the mobile
   * sheet does, right after a selection), the move is restarted with the new padding instead of
   * being cancelled by it.
   */
  private move(run: () => void): void {
    this.lastMove = run
    run()
  }

  setReducedMotion(reducedMotion: boolean): void {
    this.state.reducedMotion = reducedMotion
    this.applyStill()
  }

  /**
   * Whether the map is the view on screen. While the plan is shown the map stays alive (no reload,
   * same camera) but hidden, and its animation loops stop.
   */
  setActive(active: boolean): void {
    if (active === this.active) return
    this.active = active
    this.applyStill()
    if (active) {
      this.map.resize()
      this.map.triggerRepaint()
    }
  }

  private active = true

  private applyStill(): void {
    const still = this.state.reducedMotion || !this.active
    this.chevrons.setStill(still)
    this.scene.setStill(still)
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
      // Buildings stay solid: the tilt itself raises them, and when entering from far away the
      // zoom-interpolated height grows them from the ground. Rewriting the data-driven height
      // per frame would force MapLibre to re-lay out every tile, so it is deliberately avoided.
      map.setPaintProperty(BUILDING_3D_LAYER, 'fill-extrusion-opacity', BUILDING_OPACITY)
      // Below z14 there are no buildings to see: bring the city into range together with the tilt.
      const zoom = map.getZoom() < 14.2 ? 14.6 : map.getZoom()
      map.easeTo({ pitch: pitchFor('3d', map.getPitch()), zoom, duration, easing: easeOutExpo })
    } else {
      // Flattening the camera lays the buildings down; the flat layer takes over once it is overhead.
      map.easeTo({ pitch: 0, duration, easing: easeOutExpo })
      this.dimensionTimer = setTimeout(() => {
        if (this.destroyed || this.state.dimension !== '2d') return
        map.setMaxPitch(0)
        this.setLayerVisibility(BUILDING_3D_LAYER, false)
        this.setLayerVisibility(BUILDING_2D_LAYER, true)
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
    if (this.lastMove && this.map.isMoving()) {
      this.map.setPadding(padding)
      this.lastMove()
      return
    }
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
    this.previewMarker?.remove()
    // MapLibre's remove() also releases the WebGL context (WEBGL_lose_context).
    this.map.remove()
  }

  // Internals -------------------------------------------------------------------------------------

  private applyStyle(): void {
    // diff: true turns changes into paint/layout updates without reloading tiles.
    this.map.setStyle(buildStyle(this.state), { diff: true })
    this.ensureLayers()
  }

  /**
   * Custom layers are not part of the style document: a full style load drops them, so they are
   * (re)added after every load. Lines go under the itinerary, its chevrons right over it, and the
   * station symbols over the city's names but under the station names.
   */
  private ensureLayers(): void {
    // The itinerary layers exist as soon as the style has loaded with a network in it.
    if (this.destroyed || !this.map.getLayer('route-line')) return
    const add = (layer: CustomLayerInterface, before: string | undefined) => {
      if (!this.map.getLayer(layer.id)) this.map.addLayer(layer, before)
    }
    const ids = this.map.getLayersOrder()
    add(this.lanes, 'route-walk-casing')
    add(this.chevrons, ids[ids.indexOf('route-line') + 1])
    add(this.marks, STATION_LABEL_LAYER)
  }

  private setSourceData(id: string, data: GeoJSON.GeoJSON): void {
    const source = this.map.getSource(id)
    if (source && 'setData' in source && typeof source.setData === 'function') source.setData(data)
  }

  /**
   * Runs `fn` now if the network's layers exist, or once the map has loaded. `isStyleLoaded` alone
   * is also false while tiles load: after a camera flight, names out of focus would linger.
   */
  private whenStyleReady(fn: () => void): void {
    if (this.map.getLayer(STATION_LABEL_LAYER) || this.map.isStyleLoaded()) fn()
    else this.map.once('idle', () => !this.destroyed && fn())
  }

  /**
   * The station or line under a point of the canvas. A station always wins over the line beneath,
   * whether the pointer is on its symbol, on its name or just next to it.
   */
  pickAt(point: { x: number; y: number }): MapPick {
    const station = this.stationAt(point)
    if (station) return { kind: 'station', id: station }
    // During an itinerary (no line in focus) the network lanes do not answer; with a line
    // selected, any lane does, so another line can be chosen straight from the map.
    if (this.state.focus.lines?.length !== 0) {
      const id = this.scene.lineAt(this.worldPoint(point), this.map.getZoom(), PICK_PX.line)
      if (id) return { kind: 'line', id }
    }
    return { kind: 'none' }
  }

  private stationAt(point: { x: number; y: number }): string | null {
    const world = this.worldPoint(point)
    const zoom = this.map.getZoom()
    return (
      this.stationFeatureAt(point, ROUTE_STOP_LAYERS, 6) ??
      this.scene.stationAt(world, zoom, PICK_PX.touching) ??
      this.stationFeatureAt(point, LABEL_LAYERS, 2) ??
      this.scene.stationAt(world, zoom, PICK_PX.station) ??
      // A stop with a special service only is not in the WebGL scene: its own layer answers.
      this.stationFeatureAt(point, [SPECIAL_STOP_LAYER], PICK_PX.station)
    )
  }

  private stationFeatureAt(
    { x, y }: { x: number; y: number },
    ids: string[],
    margin: number,
  ): string | null {
    const layers = ids.filter((id) => this.map.getLayer(id))
    if (!layers.length) return null
    const [hit] = this.map.queryRenderedFeatures(
      [
        [x - margin, y - margin],
        [x + margin, y + margin],
      ],
      { layers },
    )
    return (hit?.properties?.station as string | undefined) ?? null
  }

  private worldPoint({ x, y }: { x: number; y: number }): [number, number] {
    const { lng, lat } = this.map.unproject([x, y])
    return toMercator([lng, lat])
  }

  private hover(station: string | null): void {
    if (this.scene.setHovered(station)) this.map.triggerRepaint()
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
    // A full style load (first load, retry) drops custom layers: put them back.
    this.listen('style.load', () => this.ensureLayers())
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

    this.listen('click', (event: { point: { x: number; y: number } }) => {
      this.emit({ type: 'pick', target: this.pickAt(event.point) })
    })

    // Pointer cursor over anything clickable, checked at most once per frame.
    let hoverFrame = 0
    let hoverPoint: { x: number; y: number } | null = null
    this.listen('mousemove', (event: { point: { x: number; y: number } }) => {
      hoverPoint = event.point
      if (hoverFrame) return
      hoverFrame = requestAnimationFrame(() => {
        hoverFrame = 0
        // Not while the camera moves: a drag would query the map on every frame for nothing.
        if (!hoverPoint || this.destroyed || this.map.isMoving()) return
        const pick = this.pickAt(hoverPoint)
        this.map.getCanvas().style.cursor = pick.kind === 'none' ? '' : 'pointer'
        this.hover(pick.kind === 'station' ? pick.id : null)
      })
    })
    this.listen('mouseout', () => {
      hoverPoint = null
      this.hover(null)
    })
    this.detach.push(() => cancelAnimationFrame(hoverFrame))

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
