/** Licencia de cada archivo publicado, según de dónde sale su contenido. */
export function licenseOf(name: string): string {
  if (name.startsWith('geometry/')) return 'ODbL-1.0'
  if (name === 'service/transfers.json') return 'registro-propio'
  return 'MITRAMS-NAP'
}
