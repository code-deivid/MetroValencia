import { contrast, parseHex, toHex } from '@/map/style/color'

/**
 * Line plates carry the number in white, always (author's decision, 18/12/2026). The official colour
 * stays on the tracks; on a plate, a colour too light for white text is darkened in OKLCH, keeping
 * its hue, just until white reaches WCAG AA for text (4.5:1). Table: DESIGN.md, «Placas de línea».
 */

export const PLATE_TEXT = '#FFFFFF'
export const PLATE_CONTRAST = 4.5

type Lab = [number, number, number]

const toLinear = (c: number) => {
  const s = c / 255
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}
const fromLinear = (c: number) =>
  255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(0, c) ** (1 / 2.4) - 0.055)

function toOklab(hex: string): Lab {
  const [r, g, b] = parseHex(hex).map(toLinear) as [number, number, number]
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

/** sRGB channels (0–255, possibly out of range) of an OKLab colour. */
function fromOklab([L, a, b]: Lab): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ]
}

const inGamut = (rgb: number[]) => rgb.every((c) => c >= -0.5 && c <= 255.5)

/** Same hue, lightness L; chroma reduced only as far as the sRGB gamut needs. */
function atLightness([, a, b]: Lab, L: number): string {
  for (let k = 1; k > 0; k -= 0.02) {
    const rgb = fromOklab([L, a * k, b * k])
    if (inGamut(rgb)) return toHex(rgb)
  }
  return toHex(fromOklab([L, 0, 0]))
}

const cache = new Map<string, string>()

/**
 * Plates kept on a chosen colour although white does not reach 4.5:1 on it: an aesthetic decision
 * of the author (18/12/2026), documented in DESIGN.md («Placas de línea»). Line 1 only.
 */
export const PLATE_EXCEPTIONS: Readonly<Record<string, string>> = { '#FEC601': '#eab801' }

/** Background of a line plate: the official colour, or its nearest darker shade that holds white. */
export function plateFill(official: string): string {
  const key = official.toUpperCase()
  const chosen = PLATE_EXCEPTIONS[key]
  if (chosen) return chosen
  const cached = cache.get(key)
  if (cached) return cached
  let fill = key
  if (contrast(key, PLATE_TEXT) < PLATE_CONTRAST) {
    const lab = toOklab(key)
    for (let L = lab[0]; L > 0; L -= 0.005) {
      fill = atLightness(lab, L).toUpperCase()
      if (contrast(fill, PLATE_TEXT) >= PLATE_CONTRAST) break
    }
  }
  cache.set(key, fill)
  return fill
}
