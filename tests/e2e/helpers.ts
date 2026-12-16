import { expect, type Page } from '@playwright/test'

/** Waits until the map engine reports the basemap as ready. */
export async function waitForMap(page: Page) {
  await expect(page.locator('.stage-map')).toHaveAttribute('data-status', 'ready')
}

/** Collects console errors and uncaught exceptions for the whole test. */
export function trackErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  return errors
}
