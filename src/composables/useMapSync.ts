import { computed, watch, type ShallowRef } from 'vue'
import type { MapEngine, MapPick } from '@/map/MapEngine'
import type { NetworkData } from '@/data/network'
import { routeDrawing } from '@/map/route'
import { NO_FOCUS, type MapFocus } from '@/map/style/focus'
import { useExplore } from '@/stores/explore'
import { useNetwork } from '@/stores/network'
import { useUi } from '@/stores/ui'
import { usePreferences } from '@/stores/preferences'
import { usePick } from './usePick'
import { usePreviewCaption } from './usePreviewCaption'
import { alongFraction } from '@/domain/routeGeometry'
import { item } from '@/domain/assert'
import { PALETTE } from '@/map/style/palettes'

type Coord = [number, number]

const pointCache = new WeakMap<NetworkData, Map<string, Coord>>()

/** Where a station sits on the map: the point its name is anchored to. */
export function stationPoints(network: NetworkData): Map<string, Coord> {
  const cached = pointCache.get(network)
  if (cached) return cached
  const points = new Map<string, Coord>()
  for (const f of network.stationGeometry.features) {
    points.set(f.properties.station, f.geometry.coordinates as Coord)
  }
  for (const s of network.stations.values()) if (!points.has(s.id)) points.set(s.id, s.position)
  pointCache.set(network, points)
  return points
}

/**
 * Stations of a line's regular services (variants over another line's track excluded), and its
 * stations with a special service only (Fira València on L4), which belong to the line's world.
 */
export function lineStations(network: NetworkData, lineId: string): string[] {
  const set = new Set<string>()
  for (const v of network.variants)
    if (v.line === lineId && v.role !== 'cross-track') for (const s of v.stops) set.add(s)
  for (const s of network.stations.values())
    if (s.special && s.lines.includes(lineId)) set.add(s.id)
  return [...set]
}

/**
 * Keeps the map in step with what the user selected: focus (dimming), itinerary drawing,
 * selected station marker and camera moves. Map clicks come back as selections.
 */
export function useMapSync(engine: ShallowRef<MapEngine | null>) {
  const explore = useExplore()
  const network = useNetwork()
  const ui = useUi()
  const prefs = usePreferences()
  const pick = usePick()

  const drawing = computed(() => {
    const data = network.data
    const journey = explore.journey
    if (!explore.plannerOpen || !data || !journey || !explore.track) return null
    return routeDrawing(journey, explore.track, data)
  })

  const focus = computed<MapFocus>(() => {
    const data = network.data
    if (!data) return NO_FOCUS
    if (drawing.value) {
      // The itinerary draws its own lines and stations; the network steps back entirely.
      const passed = drawing.value.features.features
        .filter((f) => f.properties.kind === 'stop')
        .map((f) => (f.properties as { station: string }).station)
      return { lines: [], nodes: [], labels: passed, walks: [], hidden: drawing.value.stations }
    }
    if (explore.lineId) {
      const stations = lineStations(data, explore.lineId)
      // The line's walking connections, with the station at their other end.
      const walks = data.transfers.filter((w) => stations.some((s) => s === w.from || s === w.to))
      const labels = [...new Set([...stations, ...walks.flatMap((w) => [w.from, w.to])])]
      return {
        lines: [explore.lineId],
        nodes: labels,
        labels,
        walks: walks.map((w) => w.id),
        hidden: [],
      }
    }
    return NO_FOCUS
  })

  const selected = computed(() => (ui.contextPanel === 'station' ? explore.stationId : null))

  watch([engine, focus], ([e, f]) => e?.setFocus(f), { immediate: true })
  watch(
    [engine, drawing],
    ([e, d]) => {
      e?.setRoute(d?.features ?? null)
      e?.setArrows(d?.legs ?? null)
    },
    { immediate: true },
  )
  watch([engine, selected], ([e, id]) => e?.setSelected(id), { immediate: true })

  // Route preview: the marker runs along the drawn legs; the other legs step back.
  const caption = usePreviewCaption()
  const previewMarker = computed(() => {
    const p = explore.preview
    const c = caption.value
    const d = drawing.value
    if (!p || !c || !d) return null
    const leg = d.legs[c.leg]
    if (!leg) return null
    const at =
      p.phase === 'done'
        ? item(leg.coordinates, -1)
        : alongFraction(leg.coordinates, p.phase === 'hold' ? 0 : p.progress)
    // On the map the accent is a real colour: the stations' ink for walks and the ends.
    const accent = c.accent.startsWith('var(') ? PALETTE.stationStroke : c.accent
    return { at, leg: c.leg, label: c.label, tone: c.tone, accent }
  })
  watch([engine, previewMarker], ([e, m]) => e?.setPreview(m), { immediate: true })

  // Camera --------------------------------------------------------------------------------------

  let pendingJourney = false

  function frameJourney() {
    const d = drawing.value
    if (!d) {
      pendingJourney = true
      return
    }
    pendingJourney = false
    engine.value?.fitTo(d.extent, 15.5)
  }

  // A request made while the plan is the active view waits until the map is shown again.
  let waiting: typeof explore.camera = null

  watch(
    () => explore.camera,
    (request) => {
      if (prefs.view !== 'map') waiting = request
      else apply(request)
    },
  )

  watch(
    () => prefs.view,
    (view) => {
      if (view !== 'map' || !waiting) return
      const request = waiting
      waiting = null
      // After the stage is visible again, so MapLibre measures the right size.
      requestAnimationFrame(() => apply(request))
    },
  )

  function apply(request: typeof explore.camera) {
    const e = engine.value
    const data = network.data
    if (!request || !e || !data) return
    const target = request.target
    if (target.kind === 'station') {
      const point = stationPoints(data).get(target.id)
      if (point) e.focusPoint(point, 14.5)
    } else if (target.kind === 'line') {
      const coords = data.lanes.features
        .filter((f) => f.properties.line === target.id)
        .flatMap((f) => f.geometry.coordinates as Coord[])
      e.fitTo(coords, 14)
    } else if (target.kind === 'stage') {
      const leg = drawing.value?.legs[target.leg]
      if (leg) e.fitTo(leg.coordinates, 15)
    } else {
      frameJourney()
    }
  }

  watch(drawing, (d) => {
    if (d && pendingJourney) frameJourney()
  })

  return { onPick: (target: MapPick) => pick(target), drawing }
}
