/** Web Mercator in [0, 1] world units (as MapLibre's main matrix expects). */
export function toMercator([lon, lat]: [number, number]): [number, number] {
  const x = (lon + 180) / 360
  const s = Math.sin((lat * Math.PI) / 180)
  const y = 0.5 - (0.25 * Math.log((1 + s) / (1 - s))) / Math.PI
  return [x, y]
}
