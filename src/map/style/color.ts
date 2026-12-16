/** Small sRGB helpers for deriving cartographic variants of the approved line colours. */

export type Rgb = [number, number, number]

export function parseHex(hex: string): Rgb {
  const n = parseInt(hex.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b]
    .map((c) =>
      Math.round(Math.min(255, Math.max(0, c)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}

/** WCAG relative luminance. */
export function luminance(hex: string): number {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  const [r, g, b] = parseHex(hex)
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** WCAG contrast ratio between two colours. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

/** Linear mix in sRGB: t = 0 gives `a`, t = 1 gives `b`. */
export function mix(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parseHex(a)
  const [br, bg, bb] = parseHex(b)
  return toHex([ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t])
}

/**
 * The colour itself when it already reaches `target` contrast against `ground`; otherwise the
 * smallest step towards `toward` (dark ink on light ground, white on dark ground) that does. The
 * hue is kept, so a contour reads as the same line, not as a different colour.
 */
export function contrastingShade(color: string, ground: string, target: number): string {
  if (contrast(color, ground) >= target) return color
  const toward = luminance(ground) > 0.4 ? '#000000' : '#ffffff'
  for (let t = 0.05; t <= 1; t += 0.05) {
    const shade = mix(color, toward, t)
    if (contrast(shade, ground) >= target) return shade
  }
  return toward
}
