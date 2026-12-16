import type { WayInput } from '../../../scripts/network/graph.ts'
import type { LonLat } from '../../../scripts/lib/geo.ts'

/** Coordenada a `x`, `y` metros al este y al norte de un origen en Valencia. */
export function at(x: number, y: number): LonLat {
  const lat0 = 39.47
  return [-0.37 + x / (111320 * Math.cos((lat0 * Math.PI) / 180)), lat0 + y / 111320]
}

let nextNode = 1
/** Vía sintética a partir de puntos en metros; los nodos con id fijo permiten conectar vías. */
export function way(
  id: number,
  points: [number, number, number?][],
  tags: Record<string, string> = { railway: 'subway', gauge: '1000' },
): WayInput {
  return {
    id,
    tags,
    nodes: points.map((p) => p[2] ?? 100000 + nextNode++),
    coords: points.map((p) => at(p[0], p[1])),
  }
}

/**
 * Red en «Y» con doble vía en el tronco:
 *
 *   A(1) ──── J(2) ──── B(3)        rama norte (vía 10 + 11)
 *               \
 *                └──── C(4)         rama sur (vía 12), desvío suave en J
 *
 * y una vía paralela al tronco A–J a 4 m (vía 13, nodos 5–6) que se une en J por una aguja (vía 14).
 */
export function yNetwork(): WayInput[] {
  return [
    way(10, [
      [0, 0, 1],
      [500, 0],
      [1000, 0, 2],
    ]),
    way(11, [
      [1000, 0, 2],
      [1500, 0],
      [2000, 0, 3],
    ]),
    way(12, [
      [1000, 0, 2],
      [1400, -40],
      [1800, -200, 4],
    ]),
    way(13, [
      [0, 4, 5],
      [900, 4, 6],
    ]),
    way(
      14,
      [
        [900, 4, 6],
        [1000, 0, 2],
      ],
      { railway: 'subway', gauge: '1000', service: 'crossover' },
    ),
  ]
}
