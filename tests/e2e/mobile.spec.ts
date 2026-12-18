import { expect, test, type Page } from '@playwright/test'
import { fixClock, trackErrors, waitForMap } from './helpers'

/** No page scroll in either direction: the map and the screens scroll on their own. */
async function pageScroll(page: Page) {
  return page.evaluate(() => [
    document.documentElement.scrollWidth - innerWidth,
    document.documentElement.scrollHeight - innerHeight,
  ])
}

async function search(page: Page, text: string) {
  const box = page.getByRole('combobox', { name: 'Buscar estación o línea' })
  await box.tap()
  await box.fill(text)
  await expect(page.getByRole('option').first()).toBeVisible()
  await box.press('Enter')
}

test.describe('mobile', () => {
  // «Leave now» itineraries: always at the same moment of the published timetable.
  test.beforeEach(async ({ page }) => {
    await fixClock(page)
  })

  test('opens on a full-screen map, with no bottom panel', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/')
    await waitForMap(page)
    await expect(page.getByRole('radio', { name: 'Mapa' })).toHaveAttribute('aria-checked', 'true')
    const toolbar = page.getByRole('navigation', { name: 'Explorar la red' })
    for (const name of ['Líneas', 'Planificar']) {
      const button = toolbar.getByRole('button', { name })
      expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    }
    // The map takes everything below the header; nothing is docked at the foot.
    const stage = await page.locator('.stage').boundingBox()
    const header = await page.locator('.header').boundingBox()
    expect((stage?.height ?? 0) + (header?.height ?? 0)).toBeGreaterThanOrEqual(
      page.viewportSize()?.height ?? 0,
    )
    await expect(page.locator('.peek')).toHaveCount(0)
    expect(await pageScroll(page)).toEqual([0, 0])
    expect(errors).toEqual([])
  })

  test('the plan opens on the centre, fits whole on demand, and pinches without moving the page', async ({
    page,
  }) => {
    const errors = trackErrors(page)
    await page.goto('/')
    await page.getByRole('radio', { name: 'Plano' }).tap()
    const stage = page.locator('.stage-plan')
    await expect(stage).toHaveAttribute('data-ready', 'true')
    await page.waitForFunction(() => document.querySelector('#plan > g')?.getAttribute('transform'))
    // The starting view is the centre of the network, Xàtiva on screen; the whole is one tap away.
    const within = () =>
      page.evaluate(() => {
        const plan = document.querySelector('.plan')?.getBoundingClientRect() ?? new DOMRect()
        const box = document.querySelector('.stage-plan')?.getBoundingClientRect() ?? new DOMRect()
        const xativa = document
          .querySelector('.names [data-station="S71"]')
          ?.getBoundingClientRect()
        return {
          whole: plan.left >= box.left && plan.right <= box.right && plan.top >= box.top,
          xativa: !!xativa && xativa.left >= box.left && xativa.right <= box.right,
        }
      })
    expect(await within()).toEqual({ whole: false, xativa: true })
    await page.getByRole('button', { name: 'Ver la red completa' }).tap()
    await expect.poll(async () => (await within()).whole).toBe(true)
    const scale = () =>
      page.evaluate(() =>
        Number(
          /scale\(([\d.]+)\)/.exec(
            document.querySelector('#plan > g')?.getAttribute('transform') ?? '',
          )?.[1],
        ),
      )
    const before = await scale()
    // A two-finger pinch, as pointer events: the fingers move apart.
    await page.evaluate(() => {
      const svg = document.querySelector('#plan')
      if (!svg) return
      const at = (id: number, x: number, y: number, type: string) =>
        svg.dispatchEvent(
          new PointerEvent(type, {
            pointerId: id,
            pointerType: 'touch',
            clientX: x,
            clientY: y,
            bubbles: true,
            isPrimary: id === 1,
          }),
        )
      at(1, 180, 400, 'pointerdown')
      at(2, 210, 400, 'pointerdown')
      for (let i = 1; i <= 10; i++) {
        at(1, 180 - i * 8, 400, 'pointermove')
        at(2, 210 + i * 8, 400, 'pointermove')
      }
      at(1, 100, 400, 'pointerup')
      at(2, 290, 400, 'pointerup')
    })
    expect(await scale()).toBeGreaterThan(before * 2)
    expect(await pageScroll(page)).toEqual([0, 0])
    await expect(page.getByRole('button', { name: 'Planificar' })).toBeVisible()
    expect(errors).toEqual([])
  })

  test('a line chosen in the list goes straight to the map, focused, with its diagram a tap away', async ({
    page,
  }) => {
    await page.goto('/')
    await waitForMap(page)
    await page.getByRole('button', { name: 'Líneas' }).tap()
    const screen = page.getByRole('dialog', { name: 'Red de Metrovalencia' })
    await expect(screen.getByRole('heading', { name: 'Metro', exact: true })).toBeVisible()
    await expect(screen.getByRole('heading', { name: 'Tranvía', exact: true })).toBeVisible()
    const line = screen.getByRole('button', { name: /^Línea 3/ })
    expect((await line.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    await line.tap()
    // No step back: the list folds away and the line is on the map, the rest dimmed.
    await expect(screen).toBeHidden()
    await expect(page).toHaveURL(/\/$/)
    const peek = page.locator('.peek')
    await expect(peek).toContainText('Rafelbunyol – Aeroport')
    // The plan shows the same focus: L3 on, the others dimmed.
    await page.getByRole('radio', { name: 'Plano' }).tap()
    await expect(page.locator('.plan')).toHaveAttribute('data-line-focus', 'L3')
    // The bar opens the line's diagram; its cross clears it.
    await peek.getByRole('button', { name: 'Ver el diagrama de la línea 3' }).tap()
    const detail = page.getByRole('dialog', { name: 'Red de Metrovalencia' })
    await expect(detail.getByRole('button', { name: /Aeroport/ }).first()).toBeVisible()
    await expect(detail.locator('[data-landmark="airport"]').first()).toBeVisible()
    await page.goBack()
    await page.getByRole('button', { name: 'Quitar la línea seleccionada' }).tap()
    await expect(peek).toHaveCount(0)
  })

  test('a station opens as a screen, with its own scroll and one action', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/')
    await waitForMap(page)
    await search(page, 'Colón')
    const screen = page.getByRole('dialog', { name: 'Ficha de estación' })
    await expect(screen.getByRole('heading', { name: 'Colón' })).toBeVisible()
    await expect(screen.getByRole('button', { name: 'Ir hasta aquí' })).toBeVisible()
    await expect(screen.getByRole('button', { name: 'Salir desde aquí' })).toHaveCount(0)
    await expect(screen.getByRole('region', { name: 'Salidas' })).toBeVisible()
    // The screen scrolls; the page and the map behind it do not.
    await screen.locator('.screen__body').evaluate((body) => body.scrollTo({ top: 600 }))
    expect(
      await screen.locator('.screen__body').evaluate((body) => body.scrollTop),
    ).toBeGreaterThan(0)
    expect(await pageScroll(page)).toEqual([0, 0])
    // Back to the map: the station stays selected, in a bar that opens it again.
    await screen.getByRole('button', { name: 'Volver al mapa' }).tap()
    await expect(screen).toBeHidden()
    await expect(page).toHaveURL(/\/$/)
    const open = page.getByRole('button', { name: 'Abrir ficha de Colón' })
    await expect(open).toBeVisible()
    await open.tap()
    await expect(page.getByRole('dialog', { name: 'Ficha de estación' })).toBeVisible()
    // The system back button closes the screen too.
    await page.goBack()
    await expect(page.getByRole('dialog', { name: 'Ficha de estación' })).toBeHidden()
    await expect(open).toBeVisible()
    expect(errors).toEqual([])
  })

  test('«Ir hasta aquí» opens the planner, asks for the origin and shows the route on the map', async ({
    page,
  }) => {
    const errors = trackErrors(page)
    await page.goto('/')
    await waitForMap(page)
    await search(page, 'Colón')
    await page.getByRole('button', { name: 'Ir hasta aquí' }).tap()
    const planner = page.getByRole('dialog', { name: 'Planificar trayecto' })
    await expect(planner).toBeVisible()
    await expect(planner.getByRole('combobox', { name: 'Destino', exact: true })).toHaveValue(
      'Colón',
    )
    const origin = planner.getByRole('combobox', { name: 'Origen', exact: true })
    await expect(origin).toBeFocused()
    await origin.fill('benimaclet')
    // The suggestion is chosen with a tap, as on a phone (this is what failed on iOS).
    await page
      .getByRole('option', { name: /Benimaclet/ })
      .first()
      .tap()
    await expect(origin).toHaveValue('Benimaclet')
    await expect(page.getByRole('listbox')).toBeHidden()
    await expect(origin).not.toBeFocused()
    await planner.getByRole('button', { name: 'Buscar trayecto' }).tap()
    // Straight back to the map, with the itinerary drawn and a summary at the foot.
    await expect(planner).toBeHidden()
    const peek = page.locator('.peek')
    await expect(peek).toContainText('Benimaclet → Colón')
    // The same itinerary on the plan, and back on the map, without losing it.
    await page.getByRole('radio', { name: 'Plano' }).tap()
    await expect(page.locator('[data-route-stop][data-kind="origin"]')).toHaveCount(1)
    await page.getByRole('radio', { name: 'Mapa' }).tap()
    await expect(peek).toContainText('Benimaclet → Colón')
    await peek.getByRole('button', { name: 'Ver el itinerario' }).tap()
    await expect(page.getByRole('dialog', { name: 'Planificar trayecto' })).toBeVisible()
    expect(errors).toEqual([])
  })

  test('the planner opens from the toolbar, and from a link', async ({ page }) => {
    await page.goto('/planificar')
    await waitForMap(page)
    const planner = page.getByRole('dialog', { name: 'Planificar trayecto' })
    await expect(planner).toBeVisible()
    for (const [label, text] of [
      ['Origen', 'estadi ciutat'],
      ['Destino', 'benimaclet'],
    ] as const) {
      const box = planner.getByRole('combobox', { name: label, exact: true })
      await box.tap()
      await box.fill(text)
      await expect(page.getByRole('option').first()).toBeVisible()
      await box.press('Enter')
    }
    const searchButton = planner.getByRole('button', { name: 'Buscar trayecto' })
    expect((await searchButton.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    await searchButton.tap()
    await expect(planner).toBeHidden()
    await page.getByRole('button', { name: 'Planificar' }).tap()
    // At 10:00 the next tram ends early, at Tarongers - Ernest Lluch (a partial service).
    await expect(page.locator('.sign__name')).toHaveText('Tarongers - Ernest Lluch')
    expect(await pageScroll(page)).toEqual([0, 0])
  })

  test('a shared link opens the itinerary; the preview runs over the map with its controls', async ({
    page,
  }) => {
    const errors = trackErrors(page)
    await page.goto('/planificar?de=S54&a=S67&fecha=2026-12-25&hora=10:00&opcion=2')
    const planner = page.getByRole('dialog', { name: 'Planificar trayecto' })
    await expect(planner.getByTestId('planner-summary')).toContainText(/10:48\s*→\s*11:46/)
    await planner.getByTestId('preview-start').tap()
    // The sheet folds away: the preview runs on the map, its controls over the bar.
    await expect(planner).toBeHidden()
    const peek = page.locator('.peek')
    await expect(peek.getByTestId('preview-step')).toHaveText('Etapa 1 de 2')
    await expect(peek.getByText('no indica dónde están los trenes')).toBeVisible()
    await expect(page).toHaveURL(/de=S54&a=S67&fecha=2026-12-25&hora=10:00&opcion=2/)
    await peek.getByTestId('preview-stop').tap()
    await expect(peek.getByTestId('preview-controls')).toHaveCount(0)
    expect(await pageScroll(page)).toEqual([0, 0])
    expect(errors).toEqual([])
  })

  test('Benimaclet → Aeroport by touch: the plane, the search button and the plan', async ({
    page,
  }) => {
    const errors = trackErrors(page)
    await page.goto('/planificar')
    await waitForMap(page)
    const planner = page.getByRole('dialog', { name: 'Planificar trayecto' })
    const button = planner.getByRole('button', { name: 'Buscar trayecto' })
    await expect(button).toBeDisabled()
    const origin = planner.getByRole('combobox', { name: 'Origen', exact: true })
    await origin.tap()
    await origin.fill('benim')
    await page
      .getByRole('option', { name: /Benimaclet/ })
      .first()
      .tap()
    await expect(origin).toHaveValue('Benimaclet')
    await expect(button).toBeDisabled()
    const destination = planner.getByRole('combobox', { name: 'Destino', exact: true })
    await destination.tap()
    await destination.fill('aerop')
    const option = page.getByRole('option', { name: /Aeroport/ }).first()
    await expect(option.locator('[data-landmark="airport"]')).toBeVisible()
    await option.tap()
    await expect(destination).toHaveValue('Aeroport')
    await expect(button).toBeEnabled()
    await button.tap()
    await expect(planner).toBeHidden()
    const peek = page.locator('.peek')
    await expect(peek).toContainText('Benimaclet → Aeroport')
    await expect(peek.locator('[data-landmark="airport"]')).toBeVisible()
    // Scheduled departure and arrival, in the bar itself.
    await expect(peek).toContainText(/\d\d:\d\d\s*→\s*\d\d:\d\d/)
    // On the plan the itinerary is drawn and animated; the plane follows the name.
    await page.getByRole('radio', { name: 'Plano' }).tap()
    await expect(page.locator('.route')).toHaveAttribute('data-animating', 'true')
    await expect(page.locator('.plan [data-landmark="S182"]')).toHaveCount(1)
    // The summary opens the directions again, without «Siguiente parada».
    await peek.getByRole('button', { name: 'Ver el itinerario' }).tap()
    await expect(planner.getByRole('list', { name: 'Diagrama del itinerario' })).toBeVisible()
    await expect(planner.getByText(/Siguiente parada/)).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('a chosen day and time fit the screen, and the answer keeps its times', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/planificar')
    await waitForMap(page)
    const planner = page.getByRole('dialog', { name: 'Planificar trayecto' })
    for (const [label, text, name] of [
      ['Origen', 'castel', /Castelló/],
      ['Destino', 'rafel', /Rafelbunyol/],
    ] as const) {
      const box = planner.getByRole('combobox', { name: label, exact: true })
      await box.tap()
      await box.fill(text)
      await page.getByRole('option', { name }).first().tap()
    }
    await planner.getByRole('radio', { name: 'Elegir día y hora' }).tap()
    await planner.getByTestId('planner-date').fill('2026-12-18')
    await planner.getByTestId('planner-time').fill('23:15')
    await planner.getByTestId('planner-time').blur()
    expect(await pageScroll(page)).toEqual([0, 0])
    const fields = await planner.locator('.when__fields').boundingBox()
    expect(fields && fields.x + fields.width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0)
    await planner.getByRole('button', { name: 'Buscar trayecto' }).tap()
    await expect(planner).toBeHidden()
    const peek = page.locator('.peek')
    await expect(peek).toContainText(/\d\d:\d\d\s*→\s*\d\d:\d\d/)
    // No trains left that night: the directions say when the first one leaves.
    await peek.getByRole('button', { name: 'Ver el itinerario' }).tap()
    await expect(planner.getByTestId('planner-summary')).toContainText(
      'Ese día ya no quedan trenes',
    )
    expect(errors).toEqual([])
  })

  test('the overflow menu opens the about screen, with the future network', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Más opciones' }).tap()
    const about = page.getByRole('dialog', { name: 'Acerca de MetroVLC Explorer' })
    await expect(about.getByText('Proyecto no oficial')).toBeVisible()
    await about.getByRole('button', { name: 'Valencia del futuro' }).tap()
    await expect(page.getByRole('dialog', { name: 'Valencia del futuro' })).toBeVisible()
  })

  test('a phone on its side keeps the phone layout', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 })
    await page.goto('/')
    await waitForMap(page)
    await expect(page.locator('.shell')).toHaveAttribute('data-layout', 'mobile')
    await expect(page.getByRole('button', { name: 'Líneas' })).toBeVisible()
    expect(await pageScroll(page)).toEqual([0, 0])
  })
})
