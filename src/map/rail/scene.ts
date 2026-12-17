import type { LineMode, NetworkData } from '@/data/network'
import { item } from '@/domain/assert'
import { DIM, NO_FOCUS, type MapFocus } from '../style/focus'
import {
  RailGeometry,
  laneOffset,
  metersPerPixel,
  type LaneScaleAt,
  type PathLod,
} from './geometry'
import {
  markShape,
  markSize,
  segmentDistance,
  stationMarks,
  type MarkShape,
  type StationMark,
} from './marks'
import { laneSizeAt, lineWidth, type LaneSize } from './scale'

/** Zoom from which symbols show: interchanges and termini first, then every station. */
export const MARK_ZOOM = { major: 9, all: 11 }
const FADE_MS = 200

/** A strength per key that moves towards its target over FADE_MS. */
class Fade {
  private readonly values = new Map<string, number>()
  get(key: string): number {
    return this.values.get(key) ?? 1
  }
  /** Moves every key; true while something is still changing. */
  advance(keys: Iterable<string>, target: (key: string) => number, amount: number): boolean {
    let moving = false
    for (const key of keys) {
      const from = this.get(key)
      const to = target(key)
      const next = Math.abs(to - from) <= amount ? to : from + Math.sign(to - from) * amount
      this.values.set(key, next)
      moving ||= next !== from
    }
    return moving
  }
}

export interface View {
  zoom: number
  size: LaneSize
  scale: LaneScaleAt
  /** World units per pixel. */
  pixel: number
  level: number
  paths: Map<string, PathLod>
}

/**
 * State shared by the two railway layers (lanes and station symbols): the network, what is in focus
 * and what is hovered or selected. Also answers which station or line is under a point.
 */
export class RailScene {
  geometry: RailGeometry | null = null
  marks: StationMark[] = []
  lines: { id: string; color: string; mode: LineMode }[] = []
  hovered: string | null = null
  selected: string | null = null
  /** Changes whenever the symbols need to be laid out again. */
  revision = 0

  private focus: MapFocus = NO_FOCUS
  private hidden = new Set<string>()
  private readonly laneFade = new Fade()
  private readonly markFade = new Fade()
  private still = false
  private lastTick = 0
  private shapeCache: { key: string; shapes: MarkShape[] } | null = null

  setNetwork(network: NetworkData | null): void {
    this.geometry = network?.lanes.features.length ? new RailGeometry(network) : null
    this.marks = network && this.geometry ? stationMarks(network) : []
    this.lines = network?.lines.map(({ id, color, mode }) => ({ id, color, mode })) ?? []
    this.revision++
  }

  setFocus(focus: MapFocus): void {
    this.focus = focus
    this.hidden = new Set(focus.hidden)
    this.revision++
  }

  /** Without motion, the dimming is immediate. */
  setStill(still: boolean): void {
    this.still = still
  }

  /** True when the hovered station changed (the map has to be repainted). */
  setHovered(station: string | null): boolean {
    if (station === this.hovered) return false
    this.hovered = station
    this.revision++
    return true
  }

  setSelected(station: string | null): void {
    this.selected = station
    this.revision++
  }

  /** Advances the dimming; true while it needs another frame. Called once per frame. */
  tick(now: number): boolean {
    const elapsed = this.lastTick ? Math.min(64, now - this.lastTick) : 16
    const amount = this.still ? 1 : elapsed / FADE_MS
    const { lines, nodes } = this.focus
    const lanesMoving = this.laneFade.advance(
      this.lines.map((l) => l.id),
      (id) => (!lines || lines.includes(id) ? 1 : DIM.lane),
      amount,
    )
    const marksMoving = this.markFade.advance(
      this.marks.map((m) => m.station),
      (id) => (!nodes || nodes.includes(id) ? 1 : DIM.node),
      amount,
    )
    const moving = lanesMoving || marksMoving
    if (marksMoving) this.revision++
    this.lastTick = moving ? now : 0
    return moving
  }

  laneStrength(line: string): number {
    return this.laneFade.get(line)
  }

  markStrength(station: string): number {
    return this.markFade.get(station)
  }

  isHidden(station: string): boolean {
    return this.hidden.has(station)
  }

  view(zoom: number): View | null {
    if (!this.geometry) return null
    const size = laneSizeAt(zoom)
    const pixel = 1 / (512 * 2 ** zoom)
    const level = RailGeometry.level(zoom)
    return {
      zoom,
      size,
      pixel,
      level,
      scale: {
        spacingWorld: size.spacing * pixel,
        spacingMeters: size.spacing * metersPerPixel(zoom),
      },
      paths: this.geometry.at(level),
    }
  }

  /** 0 to 1: symbols come in over a third of a zoom level instead of popping up. */
  appearance(mark: StationMark, zoom: number): number {
    const from = mark.rank <= 1 ? MARK_ZOOM.major : MARK_ZOOM.all
    return Math.min(1, Math.max(0, (zoom - from) / 0.33))
  }

  /** The symbols at a zoom, in the order of `marks`. */
  shapes(view: View): MarkShape[] {
    const key = `${view.zoom}|${this.revision}`
    if (this.shapeCache?.key === key) return this.shapeCache.shapes
    const shapes = this.marks.map((m) =>
      // An itinerary is drawn on the track axis: its stations are there, not on their lanes.
      markShape(m, view.paths, view.scale, this.hidden.has(m.station)),
    )
    this.shapeCache = { key, shapes }
    return shapes
  }

  /** Nearest station symbol within `tolerance` pixels of its edge (Mercator point). */
  stationAt(point: [number, number], zoom: number, tolerance: number): string | null {
    const view = this.view(zoom)
    if (!view || !this.geometry) return null
    const [ox, oy] = this.geometry.origin
    const px = point[0] - ox
    const py = point[1] - oy
    let best: string | null = null
    let bestDistance = tolerance
    this.shapes(view).forEach((shape, i) => {
      if (this.appearance(item(this.marks, i), zoom) < 0.5) return
      const { inner, stroke } = markSize(shape.kind, view.size)
      for (const [a, b] of shape.spine) {
        const d = segmentDistance(px, py, a.x, a.y, b.x, b.y) / view.pixel - inner - stroke
        if (d <= bestDistance) {
          best = shape.station
          bestDistance = d
        }
      }
    })
    return best
  }

  /** Nearest line within `tolerance` pixels of its edge (Mercator point). */
  lineAt(point: [number, number], zoom: number, tolerance: number): string | null {
    const view = this.view(zoom)
    if (!view || !this.geometry) return null
    const [ox, oy] = this.geometry.origin
    const px = point[0] - ox
    const py = point[1] - oy
    const { spacingWorld } = view.scale
    const modes = new Map(this.lines.map((l) => [l.id, l.mode]))
    let best: string | null = null
    let bestDistance = tolerance
    for (const p of view.paths.values()) {
      const half = lineWidth(view.size, modes.get(p.line) ?? 'metro') / 2
      const reach = (tolerance + half) * view.pixel + 4 * spacingWorld
      for (let i = 1; i < p.x.length; i++) {
        const x0 = item(p.x, i - 1)
        const x1 = item(p.x, i)
        const y0 = item(p.y, i - 1)
        const y1 = item(p.y, i)
        if (Math.min(x0, x1) - reach > px || Math.max(x0, x1) + reach < px) continue
        if (Math.min(y0, y1) - reach > py || Math.max(y0, y1) + reach < py) continue
        const offset = laneOffset(p, view.scale, (values) => item(values, i)) * spacingWorld
        const dx = item(p.nx, i) * offset
        const dy = item(p.ny, i) * offset
        const d = segmentDistance(px, py, x0 + dx, y0 + dy, x1 + dx, y1 + dy) / view.pixel - half
        if (d < bestDistance) {
          best = p.line
          bestDistance = d
        }
      }
    }
    return best
  }
}
