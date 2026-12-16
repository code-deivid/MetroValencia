// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateRawSync } from 'node:zlib'
import { afterAll, describe, expect, it } from 'vitest'
import { loadGtfs, parseCsv, seconds } from '../../../scripts/lib/gtfs.ts'
import { readZip } from '../../../scripts/lib/zip.ts'

/** ZIP mínimo (deflate) para las pruebas. */
function makeZip(files: Record<string, string>): Buffer {
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  let offset = 0
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(Buffer.from(text))
    const nameBuf = Buffer.from(name)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(8, 8)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(Buffer.byteLength(text), 22)
    local.writeUInt16LE(nameBuf.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(8, 10)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(Buffer.byteLength(text), 24)
    central.writeUInt16LE(nameBuf.length, 28)
    central.writeUInt32LE(offset, 42)
    locals.push(local, nameBuf, data)
    centrals.push(central, nameBuf)
    offset += 30 + nameBuf.length + data.length
  }
  const cd = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(files).length, 8)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(cd.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, cd, end])
}

const feed = {
  'agency.txt':
    'agency_id,agency_name,agency_url,agency_timezone\n1,FGV,https://www.fgv.es,Europe/Madrid\n',
  'stops.txt':
    'stop_id,stop_name,stop_lat,stop_lon,zone_id\n1,Alfa,39.4,-0.40,A\n2,Beta,39.41,-0.39,A\n3,Gamma,39.42,-0.38,B\n',
  'routes.txt':
    'route_id,agency_id,route_short_name,route_long_name,route_type,route_color,route_text_color\nV1-1-3,1,1,1 - Alfa - Gamma,1,DD052C,FFFFFF\nV1-3-1,1,1,1 - Gamma - Alfa,1,FEC601,FFFFFF\n',
  'trips.txt':
    'route_id,service_id,trip_id,trip_headsign\nV1-1-3,S1,a,Gamma\nV1-3-1,S1,b,Alfa\nV1-1-3,S1,c,Gamma\n',
  'stop_times.txt':
    'trip_id,arrival_time,departure_time,stop_id,stop_sequence\n' +
    'a,06:00:00,06:00:00,1,1\na,06:03:00,06:03:00,2,2\na,06:06:00,06:06:00,3,3\n' +
    'b,25:10:00,25:10:00,3,1\nb,25:13:00,25:13:00,2,2\nb,25:16:00,25:16:00,1,3\n' +
    // stop_sequence desordenado a propósito
    'c,07:06:00,07:06:00,3,3\nc,07:00:00,07:00:00,1,1\nc,07:03:00,07:03:00,2,2\n',
  'calendar_dates.txt':
    'service_id,date,exception_type\nS1,20261214,1\nS1,20261215,1\nS1,20261216,2\n',
}

const dir = mkdtempSync(join(tmpdir(), 'gtfs-test-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('importación del GTFS', () => {
  it('lee un ZIP con entradas comprimidas', () => {
    const files = readZip(makeZip({ 'a.txt': 'hola', 'b.txt': 'adiós' }))
    expect(files.get('a.txt')!.toString()).toBe('hola')
    expect(files.get('b.txt')!.toString()).toBe('adiós')
  })

  it('agrupa viajes en patrones por secuencia de paradas, no por route_id', () => {
    const path = join(dir, 'feed.zip')
    writeFileSync(path, makeZip(feed))
    const g = loadGtfs(path)
    expect(g.stops.size).toBe(3)
    expect(g.trips).toHaveLength(3)
    expect(g.patterns).toHaveLength(2)
    const forward = g.patterns.find((p) => p.stops[0] === '1')!
    expect(forward.tripIds).toEqual(['a', 'c'])
    expect(g.trips.find((t) => t.id === 'c')!.stops).toEqual(['1', '2', '3'])
    // horas posteriores a las 24:00 del mismo día de servicio
    expect(g.trips.find((t) => t.id === 'b')!.departures[0]).toBe(25 * 3600 + 600)
    // solo exception_type = 1 activa un servicio
    expect([...g.servicesByDate.keys()]).toEqual(['20261214', '20261215'])
    expect(g.validFrom).toBe('20261214')
    expect(g.validTo).toBe('20261215')
  })

  it('rechaza un feed incompleto o mal formado en lugar de leerlo mal', () => {
    const missing = join(dir, 'missing.zip')
    const { 'calendar_dates.txt': _omit, ...rest } = feed
    void _omit
    writeFileSync(missing, makeZip(rest))
    expect(() => loadGtfs(missing)).toThrow(/calendar_dates/)
    expect(() => parseCsv('x.txt', 'a,b\n"1,2",3\n')).toThrow(/comillas/)
    expect(() => parseCsv('x.txt', 'a,b\n1,2,3\n')).toThrow(/columnas/)
    const broken = join(dir, 'broken.zip')
    writeFileSync(
      broken,
      makeZip({
        ...feed,
        'stop_times.txt':
          'trip_id,arrival_time,departure_time,stop_id,stop_sequence\na,06:00:00,06:00:00,99,1\na,06:01:00,06:01:00,1,2\n',
      }),
    )
    expect(() => loadGtfs(broken)).toThrow(/Parada desconocida|menos de dos/)
  })

  it('convierte horas GTFS a segundos', () => {
    expect(seconds('04:40:00')).toBe(16800)
    expect(seconds('27:31:00')).toBe(99060)
  })
})
