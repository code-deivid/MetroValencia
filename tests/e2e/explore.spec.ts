import { expect, test, type Page } from '@playwright/test'
import { trackErrors, waitForMap } from './helpers'

/** Chooses a station in a combobox by typing part of its name and pressing Enter. */
async function choose(page: Page, label: string, text: string) {
  const box = page.getByRole('combobox', { name: label, exact: true })
  await box.click()
  await box.fill(text)
  await expect(page.getByRole('option').first()).toBeVisible()
  await box.press('Enter')
}

async function plan(page: Page, from: string, to: string) {
  await page.goto('/planificar')
  await waitForMap(page)
  await choose(page, 'Origen', from)
  await choose(page, 'Destino', to)
}

const diagram = (page: Page) => page.getByRole('list', { name: 'Diagrama del itinerario' })

test.describe('search and selection', () => {
  test('finds a station without accents and opens its card', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/')
    await waitForMap(page)
    await page.keyboard.press('/')
    const search = page.getByRole('combobox', { name: 'Buscar estación o línea' })
    await expect(search).toBeFocused()
    await page.keyboard.type('xativa')
    await expect(page.getByRole('option', { name: /Xàtiva/ })).toBeVisible()
    await page.keyboard.press('Enter')
    const card = page.getByRole('complementary', { name: 'Ficha de estación' })
    await expect(card.getByRole('heading', { name: 'Xàtiva' })).toBeVisible()
    await expect(card.getByRole('button', { name: 'Salir desde aquí' })).toBeVisible()
    // Timetables and photos are announced as pending, never invented.
    await expect(card.getByText('Horarios y próximas salidas')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(card).toBeHidden()
    expect(errors).toEqual([])
  })

  test('says so when nothing matches', async ({ page }) => {
    await page.goto('/')
    const search = page.getByRole('combobox', { name: 'Buscar estación o línea' })
    await search.fill('zzzz')
    await expect(page.getByText(/Ninguna estación/)).toBeVisible()
  })

  test('selects a line from the list and goes back to the whole network', async ({ page }) => {
    await page.goto('/')
    await waitForMap(page)
    await page.getByRole('button', { name: /^Línea 5/ }).click()
    await expect(page.getByRole('heading', { name: /5$/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /Aeroport/ }).first()).toBeVisible()
    await page.getByRole('button', { name: 'Toda la red' }).click()
    await expect(page.getByRole('list', { name: 'Líneas de Metrovalencia' })).toBeVisible()
  })
})

test.describe('planner', () => {
  test('Colón → Benimaclet is a direct ride, and reverses when swapped', async ({ page }) => {
    const errors = trackErrors(page)
    await plan(page, 'colon', 'benimaclet')
    await expect(page.getByText('Itinerario teórico.')).toBeVisible()
    await expect(page.getByText('Directo').first()).toBeVisible()
    await expect(diagram(page).getByRole('button').first()).toHaveText('Colón')
    await page.getByRole('button', { name: 'Intercambiar origen y destino' }).click()
    await expect(diagram(page).getByRole('button').first()).toHaveText('Benimaclet')
    expect(errors).toEqual([])
  })

  test('Paterna → Aeroport explains the transfer', async ({ page }) => {
    await plan(page, 'paterna', 'aeroport')
    await expect(page.getByText('1 transbordo').first()).toBeVisible()
    await expect(diagram(page).getByText('Transbordo · bájate aquí')).toBeVisible()
    await expect(diagram(page).getByRole('button', { name: 'Àngel Guimerà' })).toBeVisible()
    await expect(diagram(page).getByText('Cambia a la línea 3')).toBeVisible()
  })

  test('Bétera → Alacant is honestly unavailable', async ({ page }) => {
    await plan(page, 'betera', 'alacant')
    await expect(page.getByText('Sin itinerario en la red')).toBeVisible()
  })

  test('same origin and destination, and clearing', async ({ page }) => {
    await plan(page, 'colon', 'colon')
    await expect(page.getByText('El origen y el destino son la misma estación.')).toBeVisible()
    await page.getByRole('button', { name: 'Limpiar trayecto' }).click()
    await expect(page.getByRole('combobox', { name: 'Origen', exact: true })).toHaveValue('')
  })

  test('the itinerary survives a theme change', async ({ page }) => {
    const errors = trackErrors(page)
    await plan(page, 'torrent av', 'maritim')
    await expect(diagram(page)).toBeVisible()
    await page.getByRole('button', { name: 'Tema' }).click()
    await page.getByRole('menuitemradio', { name: /Oscuro/ }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(diagram(page)).toBeVisible()
    expect(errors).toEqual([])
  })
})
