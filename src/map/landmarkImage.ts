import type { ExpressionSpecification } from 'maplibre-gl'
import { AIRPORT_STATION_ID } from '@/domain/landmarks'
import { PALETTE } from './style/palettes'
import { PLANE_PATH } from '@/components/ui/landmarkIcon'

/** The plane after «Aeroport» in the map's station names: Lucide's `plane`, drawn in the text colour. */
export const PLANE_IMAGE = 'mvlc-plane'

/** Rasterised at 3× so it stays crisp on phones; shown about as tall as the capitals. */
export const PLANE_RATIO = 3
const SIZE_CSS = 13

export function drawPlane(): { width: number; height: number; data: Uint8ClampedArray } | null {
  const px = SIZE_CSS * PLANE_RATIO
  const canvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(px, px)
      : Object.assign(document.createElement('canvas'), { width: px, height: px })
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | null
  if (!ctx || typeof Path2D === 'undefined') return null
  ctx.scale(px / 24, px / 24)
  ctx.strokeStyle = PALETTE.stationLabel
  ctx.lineWidth = 2.1
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke(new Path2D(PLANE_PATH))
  return { width: px, height: px, data: ctx.getImageData(0, 0, px, px).data }
}

/**
 * A station's name as a label: the official name, followed by the plane at Aeroport (by id). The
 * other stations keep the plain name, so nothing else in the labels changes.
 */
export function stationNameText(
  name: ExpressionSpecification = ['get', 'name'],
): ExpressionSpecification {
  return [
    'case',
    ['==', ['get', 'station'], AIRPORT_STATION_ID],
    ['format', name, {}, '\u2009\u2009', {}, ['image', PLANE_IMAGE], {}],
    name,
  ]
}
