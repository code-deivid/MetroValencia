import { expect, test, type Page } from '@playwright/test'
import { trackErrors, waitForMap } from './helpers'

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

  test('the plan opens whole, and pinches and pans without moving the page', async ({ page }) => {
    const errors = trackErrors(page)
    await page.goto('/')
    await page.getByRole('radio', { name: 'Plano' }).tap()
    const stage = page.locator('.stage-plan')
    await expect(stage).toHaveAttribute('data-ready', 'true')
    await page.waitForFunction(() => document.querySelector('#plan > g')?.getAttribute('transform'))
    const inside = await page.evaluate(() => {
      const plan = document.querySelector('.plan')?.getBoundingClientRect() ?? new DOMRect()
      const box = document.querySelector('.stage-plan')?.getBoundingClientRect() ?? new DOMRect()
      return plan.left >= box.left && plan.right <= box.right && plan.top >= box.top
    })
    expect(inside).toBe(true)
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

  test('the lines open as a screen; a line goes back to the map and stays selected', async ({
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
    await expect(screen.getByText('Rafelbunyol – Aeroport').first()).toBeVisible()
    await screen.getByRole('button', { name: 'Ver en el mapa' }).tap()
    await expect(screen).toBeHidden()
    const peek = page.locator('.peek')
    await expect(peek).toContainText('Rafelbunyol – Aeroport')
    // The bar opens the line again; its cross clears it.
    await peek.getByRole('button', { name: 'Ver el recorrido de la línea 3' }).tap()
    await expect(page.getByRole('dialog', { name: 'Red de Metrovalencia' })).toBeVisible()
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
    await expect(page.getByRole('option').first()).toBeVisible()
    await origin.press('Enter')
    await expect(planner.locator('.sign__name')).toBeVisible()
    await planner.getByRole('button', { name: 'Ver recorrido en el mapa' }).tap()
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
    await expect(page.locator('.sign__name')).toHaveText('Marítim')
    await planner.getByRole('button', { name: 'Volver al mapa' }).tap()
    await expect(planner).toBeHidden()
    await page.getByRole('button', { name: 'Planificar' }).tap()
    await expect(page.locator('.sign__name')).toHaveText('Marítim')
    expect(await pageScroll(page)).toEqual([0, 0])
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
