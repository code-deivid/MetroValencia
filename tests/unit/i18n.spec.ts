import { describe, expect, it } from 'vitest'
import { createI18n, interpolate, lookup } from '@/i18n'
import es from '@/i18n/messages/es'
import en from '@/i18n/messages/en'
import caValencia from '@/i18n/messages/ca-ES-valencia'

function keys(node: unknown, prefix = ''): string[] {
  return Object.entries(node as Record<string, unknown>).flatMap(([k, v]) =>
    typeof v === 'string' ? [`${prefix}${k}`] : keys(v, `${prefix}${k}.`),
  )
}

describe('i18n', () => {
  it('defines every key in every locale, with no empty strings', () => {
    const reference = keys(es).sort()
    for (const messages of [en, caValencia]) {
      expect(keys(messages).sort()).toEqual(reference)
      for (const key of reference) expect(lookup(messages, key)?.trim()).toBeTruthy()
    }
  })

  it('keeps the same placeholders across locales', () => {
    const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join()
    for (const key of keys(es)) {
      const source = placeholders(lookup(es, key) ?? '')
      expect({ key, en: placeholders(lookup(en, key) ?? '') }).toEqual({ key, en: source })
      expect({ key, va: placeholders(lookup(caValencia, key) ?? '') }).toEqual({ key, va: source })
    }
  })

  it('interpolates named parameters and leaves unknown ones visible', () => {
    expect(interpolate('Rumbo {deg}°', { deg: 90 })).toBe('Rumbo 90°')
    expect(interpolate('{a} {b}', { a: 1 })).toBe('1 {b}')
  })

  it('defaults to Castilian, switches locale and persists the choice', async () => {
    localStorage.clear()
    const i18n = await createI18n()
    expect(i18n.locale.value).toBe('es')
    expect(i18n.t('nav.map')).toBe('Mapa')
    await i18n.setLocale('ca-ES-valencia')
    expect(i18n.t('nav.future')).toBe('València del futur')
    expect(document.documentElement.lang).toBe('ca-ES-valencia')
    expect(localStorage.getItem('mvlc.locale')).toBe('ca-ES-valencia')
    const restored = await createI18n()
    expect(restored.locale.value).toBe('ca-ES-valencia')
  })
})
