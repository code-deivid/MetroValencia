import { describe, expect, it } from 'vitest'
import { PLATE_CONTRAST, PLATE_TEXT, plateFill } from '@/domain/plate'
import { contrast } from '@/map/style/color'

// Official colours of the ten lines (GTFS route_color), as on the tracks.
const OFFICIAL: Record<string, string> = {
  L1: '#FEC601',
  L2: '#E60096',
  L3: '#DD052C',
  L4: '#014A99',
  L5: '#008F71',
  L6: '#8884BF',
  L7: '#F28D01',
  L8: '#82CEE6',
  L9: '#B8804F',
  L10: '#B7DD79',
}

/** Hue in degrees of an sRGB colour (HSL), enough to see that a shade keeps its colour. */
function hue(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [
    number,
    number,
    number,
  ]
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  if (!d) return 0
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return (h * 60 + 360) % 360
}

describe('line plates', () => {
  it('white numbers reach WCAG AA on every plate', () => {
    for (const color of Object.values(OFFICIAL)) {
      expect(contrast(plateFill(color), PLATE_TEXT)).toBeGreaterThanOrEqual(PLATE_CONTRAST)
    }
  })

  it('keeps the official colour when white already reads on it', () => {
    expect(plateFill(OFFICIAL.L3 ?? '')).toBe('#DD052C')
    expect(plateFill(OFFICIAL.L4 ?? '')).toBe('#014A99')
  })

  it('darkens the others only as far as needed, keeping their hue', () => {
    const darkened = Object.values(OFFICIAL).filter((color) => plateFill(color) !== color)
    expect(darkened).toHaveLength(8)
    // Just past the threshold: no darker than it has to be.
    const contrasts = darkened.map((color) => contrast(plateFill(color), PLATE_TEXT))
    expect(Math.max(...contrasts)).toBeLessThan(PLATE_CONTRAST + 0.2)
    const shifts = darkened.map((color) => {
      const shift = Math.abs(hue(plateFill(color)) - hue(color))
      return Math.min(shift, 360 - shift)
    })
    expect(Math.max(...shifts)).toBeLessThan(12)
  })
})
