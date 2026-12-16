import { expect, test } from '@playwright/test'
import { trackErrors, waitForMap } from './helpers'

test.describe('desktop shell', () => {
  test('loads the map in 3D with the network panel open', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/')
    await expect(page).toHaveTitle('Mapa · MetroVLC Explorer')
    await waitForMap(page)
    await expect(
      page.getByRole('region', { name: 'Mapa de Valencia y su área metropolitana' }),
    ).toBeVisible()
    await expect(page.getByRole('radio', { name: '3D' })).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByRole('heading', { name: 'Red', exact: true })).toBeVisible()
    // The ten real lines replace the pending state, with their main destinations.
    const lines = page.getByRole('list', { name: 'Líneas de Metrovalencia' })
    await expect(lines.getByRole('listitem')).toHaveCount(10)
    await expect(lines.getByText('Bétera')).toBeVisible()
    await expect(page.getByRole('link', { name: 'OpenStreetMap' })).toBeVisible()
    expect(errors).toEqual([])
  })

  test('switches between 3D and 2D', async ({ page }) => {
    await page.goto('/')
    await waitForMap(page)
    const twoD = page.getByRole('radio', { name: '2D' })
    await twoD.click()
    await expect(twoD).toHaveAttribute('aria-checked', 'true')
    await page.getByRole('radio', { name: '3D' }).click()
    await expect(page.getByRole('radio', { name: '3D' })).toHaveAttribute('aria-checked', 'true')
  })

  test('collapses and restores the network panel', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Ocultar panel' }).click()
    const reveal = page.getByRole('button', { name: 'Mostrar panel de red' })
    await expect(reveal).toBeVisible()
    await reveal.click()
    await expect(page.getByRole('button', { name: 'Ocultar panel' })).toBeVisible()
  })

  test('switches to the dark theme and remembers it', async ({ page }) => {
    await page.goto('/')
    await waitForMap(page)
    await page.getByRole('button', { name: 'Tema' }).click()
    await page.getByRole('menuitemradio', { name: /Oscuro/ }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await waitForMap(page)
  })

  test('switches language to Valencian', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Idioma' }).click()
    await page.getByRole('menuitemradio', { name: /Valencià/ }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'ca-ES-valencia')
    await expect(page.getByRole('link', { name: 'Futur', exact: true })).toBeVisible()
  })

  test('navigates between sections without fake content', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('link', { name: 'Planificar', exact: true }).click()
    await expect(page).toHaveURL(/\/planificar$/)
    await expect(page.getByText('Disponible con los horarios oficiales')).toBeVisible()
    await page.getByRole('link', { name: 'Futuro', exact: true }).click()
    await expect(page.getByText('Proyectos en preparación')).toBeVisible()
  })

  test('search says honestly that it is not available yet', async ({ page }) => {
    await page.goto('/')
    const search = page.getByRole('combobox', { name: 'Buscar estación' })
    await expect(search).toBeVisible()
    await page.keyboard.press('/')
    await expect(search).toBeFocused()
    await page.keyboard.type('Xàtiva')
    await expect(page.getByText('Búsqueda en preparación')).toBeVisible()
  })

  test('identifies the project as unofficial', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Acerca del proyecto' }).click()
    await expect(page.getByText('Proyecto no oficial')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByText('Proyecto no oficial')).toBeHidden()
  })
})

test('shows a recoverable error when the basemap is unreachable', async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/**', (route) => route.abort())
  await page.goto('/')
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('Cartografía no disponible', { timeout: 25_000 })
  await page.unroute('https://tiles.openfreemap.org/**')
  await alert.getByRole('button', { name: 'Reintentar' }).click()
  await waitForMap(page)
})
