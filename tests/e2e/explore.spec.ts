import { expect, test, type Page } from '@playwright/test'
import { fixClock, trackErrors, waitForMap } from './helpers'

/** Chooses a station in a combobox by typing part of its name and pressing Enter. */
async function choose(page: Page, label: string, text: string) {
  const box = page.getByRole('combobox', { name: label, exact: true })
  await box.click()
  await box.fill(text)
  await expect(page.getByRole('option').first()).toBeVisible()
  await box.press('Enter')
}

async function plan(page: Page, from: string, to: string) {
  await fixClock(page)
  await page.goto('/planificar')
  await waitForMap(page)
  await choose(page, 'Origen', from)
  await choose(page, 'Destino', to)
  if (from !== to) await page.getByRole('button', { name: 'Buscar trayecto' }).click()
}

/**
 * Where the map answers around a point, along a horizontal line: the stretch in which the cursor is
 * a hand. Real mouse moves, so it checks hovering as well.
 */
async function handStretch(page: Page, centre: { x: number; y: number }) {
  const canvas = page.locator('.stage-map canvas').first()
  let from: number | null = null
  let to: number | null = null
  for (let x = centre.x - 40; x <= centre.x + 160; x += 8) {
    await page.mouse.move(x, centre.y)
    const cursor = await canvas.evaluate(
      (c) =>
        new Promise<string>((done) =>
          requestAnimationFrame(() => setTimeout(() => done((c as HTMLElement).style.cursor))),
        ),
    )
    if (cursor === 'pointer') {
      from ??= x
      to = x
    } else if (from !== null) break
  }
  return { from: from ?? 0, to: to ?? 0 }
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
    // One action only: «Ir hasta aquí»; the origin is chosen in the planner.
    await expect(card.getByRole('button', { name: 'Ir hasta aquí' })).toBeVisible()
    await expect(card.getByRole('button', { name: 'Salir desde aquí' })).toHaveCount(0)
    await expect(card.getByRole('region', { name: 'Salidas' })).toBeVisible()
    // Card hierarchy: photo with credit and licence, then the place, the zone and a description.
    const photo = card.getByRole('img', { name: 'Acceso a la estación de Xàtiva' })
    await expect(photo).toBeVisible()
    await expect(photo).toHaveAttribute('src', /stations\/photos\/s71-400\.webp$/)
    await expect(card.getByRole('link', { name: /^CC BY/ })).toHaveAttribute(
      'href',
      /creativecommons/,
    )
    await expect(card.getByText('València · Metro', { exact: true })).toBeVisible()
    await expect(card.getByText('Zona A', { exact: true })).toBeVisible()
    await expect(card.getByTestId('station-about')).toContainText('Paran las líneas 3, 5 y 9')
    await page.keyboard.press('Escape')
    await expect(card).toBeHidden()
    expect(errors).toEqual([])
  })

  test('a station card lists its walking connections, with their source', async ({ page }) => {
    await page.goto('/')
    await waitForMap(page)
    await page.keyboard.press('/')
    await page.keyboard.type('alacant')
    await expect(page.getByRole('option', { name: /Alacant/ })).toBeVisible()
    await page.keyboard.press('Enter')
    const card = page.getByRole('complementary', { name: 'Ficha de estación' })
    const walks = card.getByRole('list', { name: 'Conexiones a pie' })
    await expect(walks.getByRole('listitem')).toHaveCount(3)
    await expect(walks.getByRole('link').first()).toHaveAttribute('href', /^https:/)
    await walks.getByRole('button', { name: /Xàtiva/ }).click()
    await expect(card.getByRole('heading', { name: 'Xàtiva' })).toBeVisible()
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
    await expect(page.getByRole('group', { name: 'Líneas de Metrovalencia' })).toBeVisible()
  })

  test('line view: terminals and stations, without a list of destinations', async ({ page }) => {
    await page.goto('/')
    await waitForMap(page)
    await page.getByRole('button', { name: /^Línea 3/ }).click()
    const panel = page.locator('.detail')
    await expect(panel.getByText('Metro · 27 estaciones')).toBeVisible()
    await expect(panel.getByText('Rafelbunyol – Aeroport')).toBeVisible()
    await expect(panel.getByText('Destinos')).toHaveCount(0)
    // The whole row answers, not only the name: click on its right half.
    const row = panel.getByRole('button', { name: 'Ver Alameda en el mapa' })
    const box = await row.boundingBox()
    await row.click({ position: { x: (box?.width ?? 0) * 0.6, y: (box?.height ?? 0) / 2 } })
    const card = page.getByRole('complementary', { name: 'Ficha de estación' })
    await expect(card.getByRole('heading', { name: 'Alameda' })).toBeVisible()
    await expect(row).toHaveAttribute('aria-current', 'true')
  })

  test('on the map, the symbol and the name of a station open the same card', async ({ page }) => {
    await page.goto('/')
    await waitForMap(page)
    const card = page.getByRole('complementary', { name: 'Ficha de estación' })
    // Selecting a station centres it: from there its symbol and its name are at known places.
    await page.keyboard.press('/')
    await page.keyboard.type('empalme')
    await expect(page.getByRole('option', { name: /Empalme/ })).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(card.getByRole('heading', { name: 'Empalme' })).toBeVisible()
    for (const part of ['symbol', 'name'] as const) {
      await page.keyboard.press('Escape')
      await expect(card).toBeHidden()
      // Without the card, the station is in the middle of what the left panel leaves free.
      const { width, height, left } = await page.evaluate(() => ({
        width: innerWidth,
        height: innerHeight,
        left: document.querySelector('.side-panel')?.getBoundingClientRect().right ?? 0,
      }))
      const header = await page.evaluate(
        () => document.querySelector('main')?.getBoundingClientRect().top ?? 0,
      )
      const centre = { x: (left + width) / 2, y: (header + height) / 2 }
      // Symbol and name form one area that answers: much wider than the symbol alone.
      let stretch = { from: 0, to: 0 }
      await expect(async () => {
        stretch = await handStretch(page, centre)
        expect(stretch.to - stretch.from).toBeGreaterThan(70)
      }).toPass()
      await page.mouse.click(part === 'symbol' ? centre.x : stretch.to - 8, centre.y)
      await expect(card.getByRole('heading', { name: 'Empalme' })).toBeVisible()
    }
  })
})

test.describe('planner', () => {
  test('Colón → Benimaclet is a direct ride, and reverses when swapped', async ({ page }) => {
    const errors = trackErrors(page)
    await plan(page, 'colon', 'benimaclet')
    await expect(page.getByText('Horario programado.')).toBeVisible()
    await expect(page.getByText('Directo').first()).toBeVisible()
    await expect(diagram(page).getByRole('button').first()).toHaveText('Colón')
    await page.getByRole('button', { name: 'Intercambiar origen y destino' }).click()
    await expect(diagram(page).getByRole('button').first()).toHaveText('Benimaclet')
    expect(errors).toEqual([])
  })

  test('Paterna → Aeroport explains the transfer', async ({ page }) => {
    await plan(page, 'paterna', 'aeroport')
    await expect(page.getByText('1 transbordo').first()).toBeVisible()
    await expect(diagram(page).getByText('Baja y haz transbordo en')).toBeVisible()
    await expect(diagram(page).getByRole('button', { name: 'Àngel Guimerà' })).toBeVisible()
    await expect(diagram(page).getByText('Sube al metro de la Línea 2')).toBeVisible()
    await expect(diagram(page).getByText('Sube al metro de la Línea 3')).toBeVisible()
    await expect(diagram(page).locator('.sign__name').last()).toHaveText('Aeroport')
  })

  test('Colón → Natzaret walks to the tram, and back when swapped', async ({ page }) => {
    const errors = trackErrors(page)
    await plan(page, 'colon', 'natzaret')
    const d = diagram(page)
    const walk = d.locator('.walk')
    await expect(d.getByText('Sube al metro de la Línea 3')).toBeVisible()
    await expect(walk).toContainText('Camina por el pasillo subterráneo hasta Alacant')
    await expect(walk).toContainText('≈ 3 min a pie · unos 260 m')
    // Official time and no need to validate again: only the minutes counted before the tram.
    await expect(walk).not.toContainText('Tiempo estimado')
    await expect(walk).not.toContainText('valida de nuevo')
    await expect(walk).toContainText('se cuentan 5 min hasta el siguiente tren')
    await expect(walk).toContainText(/De \d\d:\d\d a \d\d:\d\d/)
    await expect(d.getByText('Llegas a pie a')).toBeVisible()
    await expect(d.getByText('Sube al tranvía de la Línea 10')).toBeVisible()
    await expect(d.locator('.sign__name').last()).toHaveText('Natzaret')

    // The map draws the same walk and hides the connections that are not part of the journey.
    const drawn = () =>
      page.evaluate(() => {
        const map = (
          globalThis as unknown as {
            __mvlcMap?: { getGlobalState(): Record<string, string> }
          }
        ).__mvlcMap
        return map?.getGlobalState().mvlcWalks
      })
    await expect.poll(async () => [undefined, ',,'].includes(await drawn())).toBe(true)

    await page.getByRole('button', { name: 'Intercambiar origen y destino' }).click()
    await expect(walk).toContainText('Camina por el pasillo subterráneo hasta Xàtiva')
    await expect(d.locator('.sign__name').first()).toHaveText('Alacant')
    expect(errors).toEqual([])
  })

  test('Xàtiva → Alacant is only a walk', async ({ page }) => {
    await plan(page, 'xativa', 'alacant')
    await expect(page.getByText('Solo a pie').first()).toBeVisible()
    await expect(diagram(page).locator('.walk')).toHaveCount(1)
    await expect(diagram(page).locator('.ride')).toHaveCount(0)
  })

  test('Natzaret → Bétera says when a walk leaves the network, and offers later trains', async ({
    page,
  }) => {
    await plan(page, 'natzaret', 'betera')
    const walk = diagram(page).locator('.walk')
    await expect(walk).toContainText('Camina por la calle hasta Pl. Espanya')
    await expect(walk).toContainText('Tiempo estimado por la distancia')
    await expect(walk).toContainText('antes de 20 minutos')
    // The next departures, each with its own times.
    const first = await page.getByTestId('planner-summary').locator('strong').first().textContent()
    await page.locator('.option').nth(1).click()
    await expect(page.getByTestId('planner-summary').locator('strong').first()).not.toHaveText(
      first ?? '',
    )
    await expect(walk).toContainText('Camina por la calle hasta Pl. Espanya')
  })

  test('same origin and destination, and clearing', async ({ page }) => {
    await plan(page, 'colon', 'colon')
    await expect(page.getByText('El origen y el destino son la misma estación.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Buscar trayecto' })).toBeDisabled()
    await page.getByRole('button', { name: 'Limpiar trayecto' }).click()
    await expect(page.getByRole('combobox', { name: 'Origen', exact: true })).toHaveValue('')
  })

  test('says which tram, direction and where to get off, both ways', async ({ page }) => {
    const errors = trackErrors(page)
    await plan(page, 'estadi ciutat', 'benimaclet')
    const d = diagram(page)
    const sign = d.locator('.sign__name')
    await expect(d.getByText('Sube al tranvía de la Línea 6')).toBeVisible()
    // Each option is one real train. At 10:00 the first one ends early, at Tarongers - Ernest
    // Lluch, and says it is a partial service; the next one runs to Marítim.
    await expect(sign).toHaveText('Tarongers - Ernest Lluch')
    await expect(d.getByText(/Servicio parcial: termina antes de Marítim/)).toBeVisible()
    await page.locator('.option').nth(1).click()
    await expect(sign).toHaveText('Marítim')
    await expect(d.getByText('En carteles antiguos: Marítim-Serrería')).toBeVisible()
    // The stations in between are in the diagram: no «Siguiente parada» sentence.
    await expect(page.getByText(/Siguiente parada/)).toHaveCount(0)
    await expect(d.getByRole('listitem').last()).toHaveText(/Baja en\s*Benimaclet/)
    // Still honest about what it is.
    await expect(page.getByText('Horario programado.')).toBeVisible()

    await page.getByRole('button', { name: 'Intercambiar origen y destino' }).click()
    await expect(sign).toHaveText('Tossal del Rei')
    await expect(d.getByRole('listitem').last()).toHaveText(/Baja en\s*Estadi Ciutat de València/)
    expect(errors).toEqual([])
  })

  test('every station of the itinerary opens its card, by mouse and keyboard', async ({ page }) => {
    await plan(page, 'estadi ciutat', 'benimaclet')
    const card = page.getByRole('complementary', { name: 'Ficha de estación' })
    // Clicking the node on the rail, outside the text.
    const origin = diagram(page).getByRole('listitem').first()
    await origin.click({ position: { x: 14, y: 14 } })
    await expect(card.getByRole('heading', { name: 'Estadi Ciutat de València' })).toBeVisible()
    await page.keyboard.press('Escape')
    await diagram(page)
      .getByRole('button', { name: /paradas/ })
      .click()
    const stop = diagram(page).getByRole('button', { name: 'Orriols' })
    await stop.focus()
    await page.keyboard.press('Enter')
    await expect(card.getByRole('heading', { name: 'Orriols' })).toBeVisible()
  })
})

test.describe('station cards without a photo', () => {
  test('say so plainly, and still describe the station', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/')
    await waitForMap(page)
    const search = page.getByRole('combobox', { name: 'Buscar estación o línea' })
    await search.fill('Aeroport')
    await page
      .getByRole('option', { name: /^Aeroport/ })
      .first()
      .click()
    const card = page.getByRole('complementary', { name: 'Ficha de estación' })
    await expect(card.getByTestId('photo-none')).toHaveText('Aún sin fotografía con licencia libre')
    await expect(card.getByRole('img')).toHaveCount(0)
    await expect(card.getByText('Zona +', { exact: true })).toBeVisible()
    await expect(card.getByTestId('station-about')).toContainText('junto al aeropuerto de Valencia')
    expect(errors).toEqual([])
  })
})
