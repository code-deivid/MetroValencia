import {
  IMAGE_SPACING,
  NODE_RADIUS,
  NODE_STROKE,
  parseStationImageName,
  type StationImageSpec,
} from './style/network'
import { PALETTES } from './style/palettes'

/** Station images are rasterised at twice the base size: icon-size only scales them down. */
export const STATION_IMAGE_RATIO = 2

export interface StationImage {
  width: number
  height: number
  data: Uint8ClampedArray
}

/**
 * Draws a station node: a circle for one lane, a capsule across the lanes it serves for several.
 * The image is centred on the track axis; the capsule sits `center` lanes to the right of it.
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
  const canvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(width, height)
      : Object.assign(document.createElement('canvas'), { width, height })
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | null
  if (!ctx) return null
  ctx.scale(k, k)
  ctx.translate(width / k / 2 + spec.center * s, height / k / 2)
  ctx.beginPath()
  ctx.roundRect(-half - r, -r, 2 * (half + r), 2 * r, r)
  ctx.fillStyle = palette.stationFill
  ctx.fill()
  ctx.lineWidth = stroke
  ctx.strokeStyle = palette.stationStroke
  ctx.stroke()
  return { width, height, data: ctx.getImageData(0, 0, width, height).data }
}

export function stationImageFor(name: string): StationImage | null {
  const spec = parseStationImageName(name)
  return spec ? drawStationImage(spec) : null
}
