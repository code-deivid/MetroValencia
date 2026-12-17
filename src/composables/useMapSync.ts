import { computed, watch, type ShallowRef } from 'vue'
import { useRouter } from 'vue-router'
import type { MapEngine, MapPick } from '@/map/MapEngine'
import type { NetworkData } from '@/data/network'
import { routeDrawing } from '@/map/route'
import { NO_FOCUS, type MapFocus } from '@/map/style/focus'
import { useExplore } from '@/stores/explore'
import { useNetwork } from '@/stores/network'
import { usePreferences } from '@/stores/preferences'
import { useUi } from '@/stores/ui'

type Coord = [number, number]

const pointCache = new WeakMap<NetworkData, Map<string, Coord>>()

/** Where a station sits on the map: its main track node (one capsule for near platforms). */
export function stationPoints(network: NetworkData): Map<string, Coord> {
  const cached = pointCache.get(network)
  if (cached) return cached
  const points = new Map<string, Coord>()
  for (const f of network.stationGeometry.features) {
    const p = f.properties
    if (p.kind !== 'node' || p.scale === 'detail' || f.geometry.type !== 'Point') continue
    if (p.primary || !points.has(p.station)) points.set(p.station, f.geometry.coordinates as Coord)
  }
  for (const s of network.stations.values()) if (!points.has(s.id)) points.set(s.id, s.position)
  pointCache.set(network, points)
  return points
}

/** Stations of a line's regular services (variants over another line's track excluded). */
export function lineStations(network: NetworkData, lineId: string): string[] {
  const set = new Set<string>()
  for (const v of network.variants)
    if (v.line === lineId && v.role !== 'cross-track') for (const s of v.stops) set.add(s)
  return [...set]
}

/**
 * Keeps the map in step with what the user selected: focus (dimming), itinerary drawing,
 * selected station marker and camera moves. Map clicks come back as selections.
 */
export function useMapSync(engine: ShallowRef<MapEngine | null>) {
  const explore = useExplore()
  const network = useNetwork()
  const prefs = usePreferences()
  const ui = useUi()
  const router = useRouter()

  const drawing = computed(() => {
    const data = network.data
    const journey = explore.journey
    if (!explore.plannerOpen || !data || !journey || !explore.track) return null
    return routeDrawing(journey, explore.track, data, prefs.resolvedTheme)
  })

  const focus = computed<MapFocus>(() => {
    const data = network.data
    if (!data) return NO_FOCUS
    if (drawing.value) {
      // The itinerary draws its own lines and stations; the network steps back entirely.
      const passed = drawing.value.features.features
        .filter((f) => f.properties.kind === 'stop')
        .map((f) => (f.properties as { station: string }).station)
      return { lines: [], nodes: [], labels: passed }
    }
    if (explore.lineId) {
      const stations = lineStations(data, explore.lineId)
      return { lines: [explore.lineId], nodes: stations, labels: stations }
    }
    return NO_FOCUS
  })

  const selectedPoint = computed<Coord | null>(() => {
    const data = network.data
    const id = explore.stationId
    return data && id && ui.contextPanel === 'station'
      ? (stationPoints(data).get(id) ?? null)
      : null
  })

  watch([engine, focus], ([e, f]) => e?.setFocus(f), { immediate: true })
  watch(
    [engine, drawing],
    ([e, d]) => {
      e?.setRoute(d?.features ?? null)
      e?.setArrows(d?.legs ?? null)
    },
    { immediate: true },
  )
  watch([engine, selectedPoint], ([e, p]) => e?.setSelected(p), { immediate: true })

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

  watch(
    () => explore.camera,
    (request) => {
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
      } else {
        frameJourney()
      }
    },
  )

  watch(drawing, (d) => {
    if (d && pendingJourney) frameJourney()
  })

  // Map clicks ----------------------------------------------------------------------------------

  function onPick(target: MapPick) {
    if (target.kind === 'station') {
      explore.selectStation(target.id, { moveCamera: false })
    } else if (target.kind === 'line') {
      if (router.currentRoute.value.name !== 'map') void router.push({ name: 'map' })
      ui.toggleLeftPanel(true)
      explore.selectLine(target.id, { moveCamera: false })
    } else if (ui.contextPanel === 'station') {
      explore.closeStation()
    } else if (explore.lineId && !explore.plannerOpen) {
      explore.selectLine(null)
    }
  }

  return { onPick, drawing }
}
