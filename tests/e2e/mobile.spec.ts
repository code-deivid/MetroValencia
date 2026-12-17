import { expect, test } from '@playwright/test'
import { trackErrors, waitForMap } from './helpers'

test.describe('mobile', () => {
  test('opens in 2D with a bottom sheet and no horizontal overflow', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/')
    await waitForMap(page)
    await expect(page.getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByRole('link', { name: 'Planificador', exact: true })).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
    expect(errors).toEqual([])
  })

  test('3D can be switched on', async ({ page }) => {
    await page.goto('/')
    await waitForMap(page)
    await page.getByRole('radio', { name: '3D' }).tap()
    await expect(page.getByRole('radio', { name: '3D' })).toHaveAttribute('aria-checked', 'true')
  })

  test('lines and stations are comfortable to tap', async ({ page }) => {
    await page.goto('/')
    await waitForMap(page)
    const line = page.getByRole('button', { name: /^Línea 6/ })
    expect((await line.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  })

  test('the planner can be used from the sheet, opened by tapping its handle', async ({ page }) => {
    await page.goto('/planificar')
    await waitForMap(page)
    const sheet = page.locator('.sheet')
    const handle = page.getByRole('button', { name: /Mover panel/ })
    await handle.tap()
    await expect(sheet).toHaveAttribute('data-snap', 'half')
    await handle.tap()
    await expect(sheet).toHaveAttribute('data-snap', 'full')
    await handle.press('Enter')
    await expect(sheet).toHaveAttribute('data-snap', 'peek')
    await handle.tap()
    await handle.tap()
    await expect(sheet).toHaveAttribute('data-snap', 'full')
    for (const [label, text] of [
      ['Origen', 'estadi ciutat'],
      ['Destino', 'benimaclet'],
    ] as const) {
      const box = page.getByRole('combobox', { name: label, exact: true })
      await box.tap()
      await box.fill(text)
      await expect(page.getByRole('option').first()).toBeVisible()
      await box.press('Enter')
    }
    await expect(page.locator('.sign__name')).toHaveText('Marítim')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('the overflow menu opens the about sheet', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Más opciones' }).tap()
    await expect(page.getByText('Proyecto no oficial')).toBeVisible()
  })
})
