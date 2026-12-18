import { expect, type Page } from '@playwright/test'

/** Waits until the map engine reports the basemap as ready. */
export async function waitForMap(page: Page) {
  await expect(page.locator('.stage-map')).toHaveAttribute('data-status', 'ready')
}

/**
 * WebKit logs viewport keys it does not know as errors. `interactive-widget` is there on purpose
 * (Chrome for Android resizes the page for the keyboard) and Safari ignores it harmlessly.
 */
const KNOWN = [/Viewport argument key "interactive-widget" not recognized/]

/** Collects console errors and uncaught exceptions for the whole test. */
export function trackErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !KNOWN.some((k) => k.test(msg.text()))) errors.push(msg.text())
  })
  return errors
}
