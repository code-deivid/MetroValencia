import { PALETTE } from './style/palettes'

/** Name of the stretchable image behind every station name. */
export const LABEL_PLATE_IMAGE = 'mvlc-plate'

/** The plate is rasterised at twice its size. */
export const PLATE_RATIO = 2

export interface PlateImage {
  width: number
  height: number
  data: Uint8ClampedArray
  /** Stretch zones and content box (in image pixels): MapLibre fits the plate to the text. */
  stretchX: [number, number][]
  stretchY: [number, number][]
  content: [number, number, number, number]
}

/** Plate geometry in CSS pixels: shadow room, corner radius, stretchable middle. */
const PLATE = { pad: 6, radius: 9, stretch: 4 }

/**
 * Station name plate: a white pill with a soft shadow, drawn once and stretched by MapLibre
 * (`icon-text-fit`) to each name. Only the straight middle stretches, so corners stay round.
 */
export function drawLabelPlate(): PlateImage | null {
  const k = PLATE_RATIO
  const { pad, radius, stretch } = PLATE
  const side = 2 * pad + 2 * radius + stretch
  const size = side * k
  const canvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(size, size)
      : Object.assign(document.createElement('canvas'), { width: size, height: size })
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | null
  if (!ctx) return null
  ctx.scale(k, k)
  ctx.beginPath()
  ctx.roundRect(pad, pad, side - 2 * pad, side - 2 * pad, radius)
  ctx.shadowColor = PALETTE.stationPlateShadow
  ctx.shadowBlur = 5 * k
  ctx.shadowOffsetY = 1.5 * k
  ctx.fillStyle = PALETTE.stationPlate
  ctx.fill()
  ctx.shadowColor = 'transparent'
  // Hairline edge: keeps the plate crisp on white roofs and on the sea.
  ctx.lineWidth = 0.75
  ctx.strokeStyle = 'rgba(26, 28, 31, 0.10)'
  ctx.stroke()
  const mid = (pad + radius) * k
  return {
    width: size,
    height: size,
    data: ctx.getImageData(0, 0, size, size).data,
    stretchX: [[mid, mid + stretch * k]],
    stretchY: [[mid, mid + stretch * k]],
    content: [pad * k, pad * k, size - pad * k, size - pad * k],
  }
}
