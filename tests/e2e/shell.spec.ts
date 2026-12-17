import { expect, test } from '@playwright/test'
import { trackErrors, waitForMap } from './helpers'

test.describe('desktop shell', () => {
  test('loads the map in 2D with the network panel open', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/')
    await expect(page).toHaveTitle('Mapa · MetroVLC Explorer')
    await waitForMap(page)
    await expect(
      page.getByRole('region', { name: 'Mapa de Valencia y su área metropolitana' }),
    ).toBeVisible()
    // 3D stays available but is off by default: the 2D map is the working view.
    await expect(page.getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true')
    await expect(
      page.getByRole('heading', { name: 'Red de Metrovalencia', exact: true }),
    ).toBeVisible()
    // The ten real lines, metro and tram apart; the mode is said once per group.
    const lines = page.getByRole('group', { name: 'Líneas de Metrovalencia' })
    const refs = (mode: string) =>
      lines.getByRole('list', { name: mode }).getByRole('button').locator('.plate').allInnerTexts()
    await expect(lines.getByRole('listitem')).toHaveCount(10)
    expect(await refs('Metro')).toEqual(['1', '2', '3', '5', '7', '9'])
    expect(await refs('Tranvía')).toEqual(['4', '6', '8', '10'])
    await expect(lines.getByText('Metro', { exact: true })).toHaveCount(1)
    await expect(lines.getByText('Bétera')).toBeVisible()
    await expect(page.getByRole('link', { name: 'OpenStreetMap' })).toBeVisible()
    expect(errors).toEqual([])
  })

  test('switches between 3D and 2D', async ({ page }) => {
    await page.goto('/')
    await waitForMap(page)
    const threeD = page.getByRole('radio', { name: '3D' })
    await threeD.click()
    await expect(threeD).toHaveAttribute('aria-checked', 'true')
    await page.getByRole('radio', { name: '2D' }).click()
    await expect(page.getByRole('radio', { name: '2D' })).toHaveAttribute('aria-checked', 'true')
  })

  test('collapses and restores the network panel', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Ocultar panel' }).click()
    const reveal = page.getByRole('button', { name: 'Mostrar panel de red' })
    await expect(reveal).toBeVisible()
    await reveal.click()
    await expect(page.getByRole('button', { name: 'Ocultar panel' })).toBeVisible()
  })

  test('looks the same whatever the system theme: there is no dark mode', async ({ page }) => {
    const look = () =>
      page.evaluate(() => {
        const of = (el: Element | null) => (el ? getComputedStyle(el) : null)
        return {
          scheme: of(document.documentElement)?.colorScheme,
          body: of(document.body)?.backgroundColor,
          ink: of(document.body)?.color,
          header: of(document.querySelector('header'))?.backgroundColor,
        }
      })
    // A choice saved by an earlier version must not bring it back.
    await page.addInitScript(() => localStorage.setItem('mvlc.theme', 'dark'))
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto('/')
    await waitForMap(page)
    const light = await look()
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.reload()
    await waitForMap(page)
    expect(await look()).toEqual(light)
    expect(light.scheme).toContain('light')
    await expect(page.getByRole('button', { name: 'Tema' })).toHaveCount(0)
  })

  test('switches language to Valencian', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Idioma' }).click()
    await page.getByRole('menuitemradio', { name: /Valencià/ }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'ca-ES-valencia')
    await expect(page.getByRole('link', { name: 'València del futur', exact: true })).toBeVisible()
  })

  test('navigates between sections without fake content', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('link', { name: 'Planificador', exact: true }).click()
    await expect(page).toHaveURL(/\/planificar$/)
    await expect(page.getByRole('heading', { name: 'Planificar trayecto' })).toBeVisible()
    await page.getByRole('link', { name: 'Valencia del futuro', exact: true }).click()
    await expect(page.getByText('Proyectos en preparación')).toBeVisible()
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
