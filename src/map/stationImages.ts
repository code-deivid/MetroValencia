import {
  IMAGE_SPACING,
  LABEL_PLATE_PREFIX,
  NODE_RADIUS,
  NODE_STROKE,
  parseStationImageName,
  type StationImageSpec,
} from './style/network'
import { PALETTES, type ThemeName } from './style/palettes'

/** Station images are rasterised at twice the base size: icon-size only scales them down. */
export const STATION_IMAGE_RATIO = 2

export interface StationImage {
  width: number
  height: number
  data: Uint8ClampedArray
  /** Stretch zones and content box (in image pixels) for images MapLibre fits to text. */
  stretchX?: [number, number][]
  stretchY?: [number, number][]
  content?: [number, number, number, number]
}

function canvas2d(width: number, height: number): CanvasRenderingContext2D | null {
  const canvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(width, height)
      : Object.assign(document.createElement('canvas'), { width, height })
  return canvas.getContext('2d') as CanvasRenderingContext2D | null
}

/**
 * Draws a station node: a circle for one lane, a capsule across the lanes it serves for several.
 * The image is centred on the track axis; the capsule sits `center` lanes to the right of it.
 * One-line stations are ringed in their line's colour; capsules (several lines) in ink.
 */
export function drawStationImage(spec: StationImageSpec): StationImage | null {
  const palette = PALETTES[spec.theme]
  const k = STATION_IMAGE_RATIO
  const s = IMAGE_SPACING
  const r = s * NODE_RADIUS
  const stroke = s * (spec.strong ? NODE_STROKE.interchange : NODE_STROKE.regular)
  const half = (spec.span * s) / 2
  const reach = Math.abs(spec.center) * s + half + r + stroke
  const width = Math.ceil(2 * (reach + 1) * k)
  const height = Math.ceil(2 * (r + stroke + 1) * k)
  const ctx = canvas2d(width, height)
  if (!ctx) return null
  ctx.scale(k, k)
  ctx.translate(width / k / 2 + spec.center * s, height / k / 2)
  ctx.beginPath()
  ctx.roundRect(-half - r, -r, 2 * (half + r), 2 * r, r)
  ctx.fillStyle = palette.stationFill
  ctx.fill()
  ctx.lineWidth = stroke
  ctx.strokeStyle = spec.ring ? `#${spec.ring}` : palette.stationStroke
  ctx.stroke()
  return { width, height, data: ctx.getImageData(0, 0, width, height).data }
}

/** Plate geometry in CSS pixels: shadow room, corner radius, stretchable middle. */
const PLATE = { pad: 6, radius: 9, stretch: 4 }

/**
 * Station name plate: a pill with a soft shadow, drawn once per theme and stretched by MapLibre
 * (`icon-text-fit`) to each name. Only the straight middle stretches, so corners stay round.
 */
export function drawLabelPlate(theme: ThemeName): StationImage | null {
  const palette = PALETTES[theme]
  const k = STATION_IMAGE_RATIO
  const { pad, radius, stretch } = PLATE
  const w = 2 * pad + 2 * radius + stretch
  const h = 2 * pad + 2 * radius + stretch
  const width = w * k
  const height = h * k
  const ctx = canvas2d(width, height)
  if (!ctx) return null
  ctx.scale(k, k)
  ctx.beginPath()
  ctx.roundRect(pad, pad, w - 2 * pad, h - 2 * pad, radius)
  ctx.shadowColor = palette.stationPlateShadow
  ctx.shadowBlur = 5 * k
  ctx.shadowOffsetY = 1.5 * k
  ctx.fillStyle = palette.stationPlate
  ctx.fill()
  ctx.shadowColor = 'transparent'
  // Hairline edge: keeps the plate crisp on white roofs and on the sea.
  ctx.lineWidth = 0.75
  ctx.strokeStyle = theme === 'light' ? 'rgba(26, 28, 31, 0.10)' : 'rgba(237, 234, 227, 0.14)'
  ctx.stroke()
  const mid = (pad + radius) * k
  return {
    width,
    height,
    data: ctx.getImageData(0, 0, width, height).data,
    stretchX: [[mid, mid + stretch * k]],
    stretchY: [[mid, mid + stretch * k]],
    content: [pad * k, pad * k, width - pad * k, height - pad * k],
  }
}

export function stationImageFor(name: string): StationImage | null {
  if (name.startsWith(`${LABEL_PLATE_PREFIX}-`)) {
    const theme = name.slice(LABEL_PLATE_PREFIX.length + 1)
    return theme === 'light' || theme === 'dark' ? drawLabelPlate(theme) : null
  }
  const spec = parseStationImageName(name)
  return spec ? drawStationImage(spec) : null
}
