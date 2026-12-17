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

  test('the overflow menu opens the about sheet', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Más opciones' }).tap()
    await expect(page.getByText('Proyecto no oficial')).toBeVisible()
  })
})
