import type { Locale } from '@/i18n'
import type { StationProfile } from './stationProfile'

/**
 * Two or three sentences about a station, written by us from the facts in its profile and nothing
 * else: where it is and what kind of station it is (and the airport, by station id), which lines
 * stop and whether it is an interchange or a terminus (or served only during some events), and its
 * fare zone. A fact without a source
 * is not said, so a station with less data gets a shorter text, never a filler.
 */
export interface DescribeContext {
  /** Public line number, e.g. «3» for L3. */
  lineRef: (id: string) => string
}

interface Facts {
  p: StationProfile
  refs: string[]
  ends: string[]
  /** Every line stopping here ends here (Aeroport, Castelló). */
  allEnd: boolean
}

const list = (items: string[], and: string) =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} ${and} ${items.at(-1)}`

const separate = (district: string | null, neighbourhood: string) =>
  district && district !== neighbourhood ? district : null

/** Spanish «de» before a place name: «del Grau», «de la Roqueta», «de Benimaclet». */
const deEs = (name: string) => (/^el /i.test(name) ? `del ${name.slice(3)}` : `de ${name}`)

/** Valencian «de»: «del Grau», «dels Orriols», «de la Roqueta», «de l'Eixample», «d'Algirós». */
function deCa(name: string) {
  if (/^el /i.test(name)) return `del ${name.slice(3)}`
  if (/^els /i.test(name)) return `dels ${name.slice(4)}`
  if (/^(la |les |l')/i.test(name)) return `de ${name}`
  return /^[aeiouàèéíïòóúü]/i.test(name) && !/^(hu|hi)[aeiou]/i.test(name)
    ? `d'${name}`
    : `de ${name}`
}

/** «a el Grau» → «al Grau» */
const aCa = (name: string) =>
  /^el /i.test(name)
    ? `al ${name.slice(3)}`
    : /^els /i.test(name)
      ? `als ${name.slice(4)}`
      : `a ${name}`

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const WRITERS: Record<Locale, (f: Facts) => string[]> = {
  es: ({ p, refs, ends, allEnd }) => {
    const tram = p.modes.length === 1 && p.modes[0] === 'tram'
    const kind = tram
      ? 'Parada de tranvía'
      : p.modes.length > 1
        ? 'Estación de metro y tranvía'
        : 'Estación de metro'
    const setting =
      p.setting === 'underground' ? ' subterránea' : p.setting === 'surface' ? ' en superficie' : ''
    let place = ''
    if (p.place?.kind === 'neighbourhood') {
      const district = separate(p.place.district, p.place.neighbourhood)
      place = ` en el barrio ${deEs(p.place.neighbourhood)}${district ? ` (distrito ${deEs(district)})` : ''}, en ${p.place.town}`
    } else if (p.place) place = ` en ${p.place.town}`
    const airport = p.landmark === 'airport' ? ', junto al aeropuerto de Valencia' : ''
    const out = [`${kind}${setting}${place}${airport}.`]
    const transfer = refs.length > 1 ? ', con transbordo entre ellas en la misma estación' : ''
    const lines = refs.length > 1 ? `las líneas ${list(refs, 'y')}` : `la línea ${refs[0]}`
    if (p.special) out.push(`Solo tiene servicio de ${lines} con motivo de determinados eventos.`)
    else if (allEnd) out.push(`Es final de ${lines}${transfer}.`)
    else if (refs.length) {
      const end = ends.length
        ? `; es final de ${ends.length > 1 ? `las líneas ${list(ends, 'y')}` : `la línea ${ends[0]}`}`
        : ''
      out.push(`${refs.length > 1 ? 'Paran' : 'Para'} ${lines}${transfer}${end}.`)
    }
    if (p.zone === 'A' || p.zone === 'B') out.push(`Está en la zona tarifaria ${p.zone}.`)
    if (p.zone === 'AB') out.push('Está a la vez en las zonas tarifarias A y B.')
    if (p.zone === 'plus') out.push('Está en la zona tarifaria +, propia de esta estación.')
    return out
  },

  'ca-ES-valencia': ({ p, refs, ends, allEnd }) => {
    const tram = p.modes.length === 1 && p.modes[0] === 'tram'
    const kind = tram
      ? 'Parada de tramvia'
      : p.modes.length > 1
        ? 'Estació de metro i tramvia'
        : 'Estació de metro'
    const setting =
      p.setting === 'underground' ? ' soterrada' : p.setting === 'surface' ? ' en superfície' : ''
    let place = ''
    if (p.place?.kind === 'neighbourhood') {
      const district = separate(p.place.district, p.place.neighbourhood)
      place = ` al barri ${deCa(p.place.neighbourhood)}${district ? ` (districte ${deCa(district)})` : ''}, ${aCa(p.place.town)}`
    } else if (p.place) place = ` ${aCa(p.place.town)}`
    const airport = p.landmark === 'airport' ? ", al costat de l'aeroport de València" : ''
    const out = [`${kind}${setting}${place}${airport}.`]
    const transfer = refs.length > 1 ? ', amb transbord entre elles a la mateixa estació' : ''
    const lines = refs.length > 1 ? `les línies ${list(refs, 'i')}` : `la línia ${refs[0]}`
    if (p.special) out.push(`Només té servei de ${lines} amb motiu de determinats esdeveniments.`)
    else if (allEnd) out.push(`És final de ${lines}${transfer}.`)
    else if (refs.length) {
      const end = ends.length
        ? `; és final ${ends.length > 1 ? `de les línies ${list(ends, 'i')}` : `de la línia ${ends[0]}`}`
        : ''
      out.push(`Hi ${refs.length > 1 ? 'paren' : 'para'} ${lines}${transfer}${end}.`)
    }
    if (p.zone === 'A' || p.zone === 'B') out.push(`És a la zona tarifària ${p.zone}.`)
    if (p.zone === 'AB') out.push('És alhora a les zones tarifàries A i B.')
    if (p.zone === 'plus') out.push("És a la zona tarifària +, pròpia d'aquesta estació.")
    return out
  },

  en: ({ p, refs, ends, allEnd }) => {
    const tram = p.modes.length === 1 && p.modes[0] === 'tram'
    const setting =
      p.setting === 'underground' ? 'underground ' : p.setting === 'surface' ? 'surface ' : ''
    const kind = tram
      ? 'tram stop'
      : p.modes.length > 1
        ? 'metro and tram station'
        : 'metro station'
    let place = ''
    if (p.place?.kind === 'neighbourhood') {
      const district = separate(p.place.district, p.place.neighbourhood)
      place = ` in ${capital(p.place.neighbourhood)}${district ? ` (${capital(district)} district)` : ''}, ${p.place.town}`
    } else if (p.place) place = ` in ${p.place.town}`
    const airport = p.landmark === 'airport' ? ', next to Valencia Airport' : ''
    const out = [capital(`${setting}${kind}${place}${airport}.`)]
    const transfer = refs.length > 1 ? ', with interchange between them within the station' : ''
    const lines = refs.length > 1 ? `lines ${list(refs, 'and')}` : `line ${refs[0]}`
    if (p.special) out.push(`Served by ${lines} only during certain events.`)
    else if (allEnd) out.push(`Terminus of ${lines}${transfer}.`)
    else if (refs.length) {
      const end = ends.length
        ? `; terminus of ${ends.length > 1 ? `lines ${list(ends, 'and')}` : `line ${ends[0]}`}`
        : ''
      out.push(`Served by ${lines}${transfer}${end}.`)
    }
    if (p.zone === 'A' || p.zone === 'B') out.push(`In fare zone ${p.zone}.`)
    if (p.zone === 'AB') out.push('In both fare zones, A and B.')
    if (p.zone === 'plus') out.push('In fare zone +, which covers this station only.')
    return out
  },
}

export function describeStation(
  profile: StationProfile,
  locale: Locale,
  { lineRef }: DescribeContext,
): string {
  const refs = profile.lines.map(lineRef)
  const ends = profile.termini.map(lineRef)
  const allEnd = refs.length > 0 && ends.length === refs.length
  return WRITERS[locale]({ p: profile, refs, ends, allEnd }).join(' ')
}
