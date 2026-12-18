import { describe, expect, it } from 'vitest'
import {
  between,
  centreOf,
  clampView,
  fitView,
  scaleLimits,
  zoomAt,
  type Frame,
} from '@/components/schematic/viewport'

const frame: Frame = {
  width: 1000,
  height: 600,
  padding: { top: 50, right: 100, bottom: 0, left: 300 },
}
const box = { x: 0, y: 0, width: 2000, height: 1800 }

describe('plan camera', () => {
  it('fits a box whole, centred in the area the panels leave', () => {
    const view = fitView(box, frame)
    // Visible area: 600 × 550, less the margins; the height decides.
    expect(view.k).toBeCloseTo((550 - 48) / 1800)
    const [cx, cy] = centreOf(view, frame)
    expect(cx).toBeCloseTo(1000)
    expect(cy).toBeCloseTo(900)
    const right = box.width * view.k + view.x
    expect(view.x).toBeGreaterThanOrEqual(300)
    expect(right).toBeLessThanOrEqual(900)
  })

  it('zooms around the cursor', () => {
    const view = { k: 1, x: 0, y: 0 }
    const zoomed = zoomAt(view, 2, [200, 100], { min: 0.1, max: 3 })
    // The plan point under the cursor stays under it.
    expect((200 - zoomed.x) / zoomed.k).toBeCloseTo(200)
    expect((100 - zoomed.y) / zoomed.k).toBeCloseTo(100)
  })

  it('respects the zoom limits', () => {
    const limits = scaleLimits(box, frame)
    expect(zoomAt({ k: 1, x: 0, y: 0 }, 100, [0, 0], limits).k).toBe(limits.max)
    expect(zoomAt({ k: 1, x: 0, y: 0 }, 0.0001, [0, 0], limits).k).toBe(limits.min)
    expect(limits.min).toBeLessThan(fitView(box, frame).k)
  })

  it('never lets the plan leave the screen', () => {
    const lost = clampView({ k: 1, x: -50000, y: 40000 }, box, frame)
    expect(box.width * lost.k + lost.x).toBeGreaterThanOrEqual(300 + 96 - 0.01)
    expect(lost.y).toBeLessThanOrEqual(600 - 96 + 0.01)
  })

  it('moves in one continuous path between two views', () => {
    const a = { k: 0.5, x: 0, y: 0 }
    const b = { k: 2, x: -800, y: -300 }
    expect(between(a, b, 0, frame)).toMatchObject({ k: 0.5 })
    expect(between(a, b, 1, frame).k).toBeCloseTo(2)
    expect(between(a, b, 0.5, frame).k).toBeCloseTo(1)
  })
})
