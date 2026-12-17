import { WALK_ICON } from '@/components/ui/walkIcon'
import { PLATE_RATIO, plateCanvas, type PlateImage } from './labelPlate'
import { PALETTE } from './style/palettes'

/** Name of the stretchable plate with a pedestrian: the sign of a walking connection. */
export const WALK_PLATE_IMAGE = 'mvlc-walk-plate'

/** Room for the pedestrian to the left of the text (CSS px). */
const ICON = { size: 14, gap: 3 }

export function drawWalkPlate(): PlateImage | null {
  const k = PLATE_RATIO
  const room = ICON.size + ICON.gap
  const plate = plateCanvas(room)
  if (!plate) return null
  const { ctx, width, height, pad, radius, stretch } = plate
  ctx.save()
  ctx.translate(pad + radius - 3, height / 2 - ICON.size / 2)
  ctx.scale(ICON.size / 24, ICON.size / 24)
  ctx.strokeStyle = PALETTE.stationLabel
  ctx.lineWidth = 2.4
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke(new Path2D(WALK_ICON))
  ctx.restore()
  const x = (pad + radius + room) * k
  const y = (pad + radius) * k
  return {
    width: width * k,
    height: height * k,
    data: ctx.getImageData(0, 0, width * k, height * k).data,
    // Only the part after the pedestrian stretches, so the figure keeps its shape.
    stretchX: [[x, x + stretch * k]],
    stretchY: [[y, y + stretch * k]],
    content: [(pad + room) * k, pad * k, (width - pad) * k, (height - pad) * k],
  }
}
