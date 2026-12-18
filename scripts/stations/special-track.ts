/**
 * Vía del ramal de cada estación especial (data/manual/special-stations.json), a partir de las vías
 * de OSM que cita en `track.osmWays`: las encadena en orden, comprueba que se tocan y que el final
 * cae en la parada, y escribe las coordenadas en `track.coordinates`.
 *
 * Uso: node scripts/stations/special-track.ts
 *   lee data/interim/osm-rail.json (scripts/osm/extract.py). Datos © colaboradores de OSM, ODbL 1.0.
 */
import { readFileSync, writeFileSync } from 'node:fs'

type Coord = [number, number]
const FILE = 'data/manual/special-stations.json'
const file = JSON.parse(readFileSync(FILE, 'utf8')) as {
  stations: { id: string; position: Coord; track: { osmWays: number[]; coordinates: Coord[] } }[]
}
const osm = JSON.parse(readFileSync('data/interim/osm-rail.json', 'utf8')) as {
  ways: { id: number; coords: Coord[] }[]
}
const ways = new Map(osm.ways.map((w) => [w.id, w.coords]))
const same = (a: Coord, b: Coord) => Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7
const metres = (a: Coord, b: Coord) =>
  Math.hypot((a[0] - b[0]) * 111320 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 110540)

for (const station of file.stations) {
  const track: Coord[] = []
  for (const id of station.track.osmWays) {
    const coords = ways.get(id)
    if (!coords) throw new Error(`${station.id}: la vía ${id} no está en el extracto de OSM`)
    const last = track.at(-1)
    const run = !last || same(last, coords[0]!) ? coords : [...coords].reverse()
    if (last && !same(last, run[0]!)) throw new Error(`${station.id}: la vía ${id} no continúa`)
    track.push(...(last ? run.slice(1) : run))
  }
  const gap = metres(track.at(-1)!, station.position)
  if (gap > 30) throw new Error(`${station.id}: la vía acaba a ${Math.round(gap)} m de la parada`)
  station.track.coordinates = track
  console.log(`${station.id}: ${track.length} puntos, final a ${Math.round(gap)} m de la parada`)
}
writeFileSync(FILE, JSON.stringify(file, null, 2) + '\n')
