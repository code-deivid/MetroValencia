import { inject, readonly, ref, type App, type InjectionKey, type Ref } from 'vue'
import es, { type Messages } from './messages/es'

/**
 * Minimal typed i18n. Chosen over vue-i18n after comparison (docs/decisions/0002-i18n.md):
 * three locales, flat interpolation, no ICU plurals needed yet, and compile-time checking
 * that every locale defines every key.
 */

export const LOCALES = ['es', 'ca-ES-valencia', 'en'] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'es'
const STORAGE_KEY = 'mvlc.locale'

type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>
}[keyof T & string]

export type MessageKey = Leaves<Messages>
export type TranslateParams = Record<string, string | number>

const loaders: Record<Locale, () => Promise<Messages>> = {
  es: () => Promise.resolve(es),
  'ca-ES-valencia': () => import('./messages/ca-ES-valencia').then((m) => m.default),
  en: () => import('./messages/en').then((m) => m.default),
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value)
}

export function lookup(messages: Messages, key: string): string | undefined {
  let node: unknown = messages
  for (const part of key.split('.')) {
    if (node === null || typeof node !== 'object') return undefined
    node = (node as Record<string, unknown>)[part]
  }
  return typeof node === 'string' ? node : undefined
}

export function interpolate(template: string, params?: TranslateParams): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  )
}

export interface I18n {
  locale: Readonly<Ref<Locale>>
  t: (key: MessageKey, params?: TranslateParams) => string
  setLocale: (locale: Locale) => Promise<void>
}

const I18N_KEY: InjectionKey<I18n> = Symbol('i18n')

function readStoredLocale(): Locale {
  try {
    const stored = globalThis.localStorage?.getItem(STORAGE_KEY)
    return isLocale(stored) ? stored : DEFAULT_LOCALE
  } catch {
    return DEFAULT_LOCALE
  }
}

export async function createI18n(
  initial: Locale = readStoredLocale(),
): Promise<I18n & { install(app: App): void }> {
  const locale = ref<Locale>(initial)
  const messages = ref<Messages>(await loaders[initial]())

  const t = (key: MessageKey, params?: TranslateParams): string => {
    const value = lookup(messages.value, key) ?? lookup(es, key) ?? key
    return interpolate(value, params)
  }

  const setLocale = async (next: Locale) => {
    if (next === locale.value) return
    messages.value = await loaders[next]()
    locale.value = next
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, next)
    } catch {
      /* storage unavailable: keep the in-memory choice */
    }
    if (typeof document !== 'undefined') document.documentElement.lang = next
  }

  if (typeof document !== 'undefined') document.documentElement.lang = initial

  const i18n: I18n = { locale: readonly(locale), t, setLocale }
  return {
    ...i18n,
    install(app: App) {
      app.provide(I18N_KEY, i18n)
    },
  }
}

export function useI18n(): I18n {
  const i18n = inject(I18N_KEY)
  if (!i18n) throw new Error('useI18n() called without the i18n plugin installed')
  return i18n
}

export const LOCALE_LABELS: Record<Locale, { short: string; native: string }> = {
  es: { short: 'ES', native: 'Castellano' },
  'ca-ES-valencia': { short: 'VA', native: 'Valencià' },
  en: { short: 'EN', native: 'English' },
}
