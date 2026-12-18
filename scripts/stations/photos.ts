/**
 * Convierte las fotografías aprobadas (data/manual/station-photos.json, status «ok») a WebP en dos
 * anchos, 400 y 800 px, para public/stations/photos/<file>-<ancho>.webp, y anota en el registro el
 * tamaño publicado.
 *
 * Uso: node scripts/stations/photos.ts
 *   lee las descargas de Commons en data/raw/photos/<estación>.img (fuera de git)
 *
 * Sin dependencias nuevas: el codificador WebP es el de Chromium, que ya instala Playwright para
 * las pruebas. La imagen se escala en un lienzo (con suavizado de alta calidad) y se codifica con
 * calidad 0,7: unas decenas de KB por foto.
 */
import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const MANIFEST = 'data/manual/station-photos.json'
const OUT = 'public/stations/photos'
const WIDTHS = [400, 800] as const

interface Entry {
  station: string
  status: string
  file?: string
  width?: number
  height?: number
}
const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8')) as { photos: Entry[] }
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch()
const page = await browser.newPage()
let bytes = 0
for (const entry of manifest.photos) {
  if (entry.status !== 'ok' || !entry.file) continue
  const input = readFileSync(`data/raw/photos/${entry.station}.img`).toString('base64')
  const results = await page.evaluate(
    async ({ input, widths }) => {
      const image = new Image()
      image.src = `data:image/*;base64,${input}`
      await image.decode()
      return widths.map((target) => {
        const width = Math.min(target, image.naturalWidth)
        const height = Math.round((image.naturalHeight * width) / image.naturalWidth)
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')!
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(image, 0, 0, width, height)
        return { width, height, data: canvas.toDataURL('image/webp', 0.7) }
      })
    },
    { input, widths: [...WIDTHS] },
  )
  results.forEach(({ data }, i) => {
    const buffer = Buffer.from(data.split(',')[1]!, 'base64')
    bytes += buffer.length
    writeFileSync(`${OUT}/${entry.file}-${WIDTHS[i]}.webp`, buffer)
  })
  const large = results.at(-1)!
  entry.width = large.width
  entry.height = large.height
}
await browser.close()
writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1) + '\n')
const count = manifest.photos.filter((p) => p.status === 'ok').length
console.log(`${count} fotos · ${(bytes / 1024 / 1024).toFixed(1)} MiB en WebP`)
