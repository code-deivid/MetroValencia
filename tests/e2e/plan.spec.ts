import { expect, test, type Locator, type Page } from '@playwright/test'
import { fixClock, trackErrors, waitForMap } from './helpers'

/** The schematic plan inside the app: same state as the map, its own camera. */

const COLON = 'S70'
const BENIMACLET = 'S67'

/** The element's box; fails the test if it is not rendered. */
async function box(locator: Locator) {
  const rect = await locator.boundingBox()
  if (!rect) throw new Error('Element not rendered')
  return rect
}

/** Opens the plan view, with the clock fixed inside the published timetable (`at`, ISO). */
async function openPlan(page: Page, path = '/', at?: string) {
  await fixClock(page, at)
  await page.goto(path)
  await page.getByRole('radio', { name: 'Plano' }).click()
  await expect(page.locator('.stage-plan')).toHaveAttribute('data-ready', 'true')
  await page.waitForFunction(() => document.querySelector('#plan > g')?.getAttribute('transform'))
}

const transform = (page: Page) =>
  page.evaluate(() => document.querySelector('#plan > g')?.getAttribute('transform') ?? '')

const scale = async (page: Page) => Number(/scale\(([\d.]+)\)/.exec(await transform(page))?.[1])

/** Waits for the camera to stop moving: the transform unchanged for a few frames. */
async function settled(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        let last = ''
        let still = 0
        const tick = () => {
          const now = document.querySelector('#plan > g')?.getAttribute('transform') ?? ''
          still = now === last ? still + 1 : 0
          last = now
          if (still > 10) done()
          else requestAnimationFrame(tick)
        }
        tick()
      }),
  )
}

async function choose(page: Page, label: string, text: string) {
  const box = page.getByRole('combobox', { name: label, exact: true })
  await box.click()
  await box.fill(text)
  await expect(page.getByRole('option').first()).toBeVisible()
  await box.press('Enter')
}

const routeStops = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<SVGElement>('[data-route-stop]')].map(
      (e) => `${e.dataset.kind}:${e.dataset.routeStop}`,
    ),
  )

const card = (page: Page) => page.getByRole('complementary', { name: 'Ficha de estación' })

test.describe('schematic plan', () => {
  test('opens on Valencia at a readable size; the whole network is one button away', async ({
    page,
  }) => {
    const errors = trackErrors(page)
    await openPlan(page)
    // Starting view: the centre of the network, names at a readable size, Xàtiva in view.
    expect((await scale(page)) * 16.5).toBeGreaterThanOrEqual(10.5)
    const xativa = await box(page.locator('.names [data-station="S71"]'))
    const stage = await box(page.locator('.stage-plan'))
    expect(xativa.x).toBeGreaterThan(stage.x + 320)
    expect(xativa.x + xativa.width).toBeLessThan(stage.x + stage.width)
    expect(xativa.y).toBeGreaterThan(stage.y)
    expect(xativa.y + xativa.height).toBeLessThan(stage.y + stage.height)

    await page.getByRole('button', { name: 'Ver la red completa' }).click()
    await settled(page)
    const fit = await page.evaluate(() => {
      const plan = document.querySelector('.plan')?.getBoundingClientRect() ?? new DOMRect()
      const stage = document.querySelector('.stage-plan')?.getBoundingClientRect() ?? new DOMRect()
      const left = stage.left + 320
      return {
        inside:
          plan.left >= left &&
          plan.right <= stage.right &&
          plan.top >= stage.top &&
          plan.bottom <= stage.bottom,
        centre: Math.abs((plan.left + plan.right) / 2 - (left + stage.right) / 2),
        scroll: [
          document.documentElement.scrollWidth - innerWidth,
          document.documentElement.scrollHeight - innerHeight,
        ],
        // The ten lines are all drawn.
        lines: document.querySelectorAll('.plan .line').length,
        stations: document.querySelectorAll('.plan .mark:not(.mark--special)').length,
        special: document.querySelectorAll('.plan .mark--special').length,
      }
    })
    expect(fit.inside).toBe(true)
    expect(fit.centre).toBeLessThan(40)
    expect(fit.scroll).toEqual([0, 0])
    expect(fit.lines).toBe(10)
    // The 143 GTFS stations, and Fira València apart (special service only).
    expect(fit.stations).toBe(143)
    expect(fit.special).toBe(1)
    expect(errors).toEqual([])
  })

  test('zooms with buttons and wheel, pans by dragging, and fits again', async ({ page }) => {
    await openPlan(page)
    const start = await transform(page)
    const k0 = await scale(page)
    await page.getByRole('button', { name: 'Acercar' }).click()
    await settled(page)
    expect(await scale(page)).toBeGreaterThan(k0 * 1.4)
    await page.mouse.move(800, 450)
    await page.mouse.wheel(0, 400)
    expect(await scale(page)).toBeLessThan(k0 * 1.4)
    const before = await transform(page)
    await page.mouse.down()
    await page.mouse.move(900, 500, { steps: 5 })
    await page.mouse.up()
    expect(await transform(page)).not.toBe(before)
    // Dragging over a station does not select it.
    await expect(card(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'Volver a la vista inicial' }).click()
    await settled(page)
    expect(await transform(page)).toBe(start)
  })

  test('reframes the network when the side panel closes', async ({ page }) => {
    await openPlan(page)
    await page.getByRole('button', { name: 'Ver la red completa' }).click()
    await settled(page)
    const left = () =>
      page.evaluate(
        () => (document.querySelector('.plan')?.getBoundingClientRect() ?? new DOMRect()).left,
      )
    const open = await left()
    await page.getByRole('button', { name: 'Ocultar panel' }).click()
    // Centred again in the whole width: it moves into the space the panel leaves.
    await expect.poll(left).toBeLessThan(open - 100)
    await settled(page)
    const inside = await page.evaluate(() => {
      const plan = document.querySelector('.plan')?.getBoundingClientRect() ?? new DOMRect()
      return plan.left >= 0 && plan.right <= innerWidth
    })
    expect(inside).toBe(true)
  })

  test('selects a station by its name, and the search finds Montesol on the plan', async ({
    page,
  }) => {
    await openPlan(page)
    await page.locator('.names [data-station="S67"]').click()
    await expect(card(page).getByRole('heading', { name: 'Benimaclet' })).toBeVisible()
    await expect(page.locator('.marks [data-station="S67"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    await page.getByRole('combobox', { name: 'Buscar estación o línea' }).fill('montesol')
    await page.keyboard.press('Enter')
    await expect(card(page).getByRole('heading', { name: 'Montesol' })).toBeVisible()
    await settled(page)
    const centred = await page.evaluate(() => {
      const ring =
        document.querySelector('.selected-ring')?.getBoundingClientRect() ?? new DOMRect()
      const stage = document.querySelector('.stage-plan')?.getBoundingClientRect() ?? new DOMRect()
      // Between the left panel (320) and the card (380).
      const middle = (stage.left + 320 + stage.right - 380) / 2
      return Math.abs((ring.left + ring.right) / 2 - middle)
    })
    expect(centred).toBeLessThan(40)
  })

  test('L3 from the list stands out, and the card stays open', async ({ page }) => {
    await openPlan(page)
    // Montesol is outside the starting view: its symbol, once the plan shows the whole network.
    await page.getByRole('button', { name: 'Ver la red completa' }).click()
    await settled(page)
    await page.locator('.marks [data-station="S49"]').click()
    await page.getByRole('button', { name: /^Línea 3,/ }).click()
    await expect(page.locator('.plan')).toHaveAttribute('data-line-focus', 'L3')
    await expect(page.locator('.line[data-line="L3"]')).toHaveClass(/\bon\b/)
    await expect(page.locator('.line[data-line="L1"]')).toHaveClass(/\boff\b/)
    await expect(card(page).getByRole('heading', { name: 'Montesol' })).toBeVisible()
    await page.getByRole('button', { name: 'Toda la red' }).click()
    await expect(page.locator('.plan')).not.toHaveAttribute('data-line-focus', /L/)
  })

  test('draws Colón → Benimaclet, reverses it, and keeps it across both views', async ({
    page,
  }) => {
    const errors = trackErrors(page)
    await openPlan(page, '/planificar')
    await choose(page, 'Origen', 'Colón')
    await choose(page, 'Destino', 'Benimaclet')
    await page.getByRole('button', { name: 'Buscar trayecto' }).click()
    await expect.poll(() => routeStops(page)).toContain(`origin:${COLON}`)
    expect((await routeStops(page)).at(-1)).toBe(`destination:${BENIMACLET}`)
    await expect(page.locator('.route')).toHaveAttribute('data-animating', 'true')
    expect(await page.locator('.chevrons path').count()).toBeGreaterThan(0)

    await page.getByRole('button', { name: 'Intercambiar origen y destino' }).click()
    await expect.poll(async () => (await routeStops(page))[0]).toBe(`origin:${BENIMACLET}`)

    // A station open while the itinerary is shown.
    await page.locator('.names [data-station="S69"]').click()
    await expect(card(page).getByRole('heading', { name: 'Alameda' })).toBeVisible()

    await page.getByRole('radio', { name: 'Mapa' }).click()
    await waitForMap(page)
    // The plan stops animating while hidden; the itinerary and the card are still there.
    await expect(page.locator('.route')).toHaveAttribute('data-animating', 'false')
    await expect(page.getByRole('list', { name: 'Diagrama del itinerario' })).toBeVisible()
    await expect(card(page).getByRole('heading', { name: 'Alameda' })).toBeVisible()

    await page.getByRole('radio', { name: 'Plano' }).click()
    expect((await routeStops(page))[0]).toBe(`origin:${BENIMACLET}`)
    await expect(page.locator('.route')).toHaveAttribute('data-animating', 'true')
    await expect(card(page).getByRole('heading', { name: 'Alameda' })).toBeVisible()
    expect(errors).toEqual([])
  })

  test('plans on the timetable of a chosen day: times, waits, real trains, never live', async ({
    page,
  }) => {
    const errors = trackErrors(page)
    await openPlan(page, '/planificar')
    await choose(page, 'Origen', 'Llíria')
    await choose(page, 'Destino', 'Dr. Lluch')
    await page.getByRole('radio', { name: 'Elegir día y hora' }).click()
    await page.getByTestId('planner-date').fill('2026-12-25')
    await page.getByTestId('planner-time').fill('10:00')
    await page.getByTestId('planner-time').blur()
    await page.getByRole('button', { name: 'Buscar trayecto' }).click()

    // Labelled as scheduled, with the day asked for.
    await expect(page.getByTestId('planner-scheduled')).toContainText(
      'No es información en tiempo real',
    )
    await expect(
      page.getByText('Saliendo el viernes, 25 de diciembre desde las 10:00'),
    ).toBeVisible()
    // Several departures, each with its times; the chosen one sums up and fills the diagram.
    const options = page.getByRole('radiogroup', { name: 'Itinerarios' }).getByRole('radio')
    expect(await options.count()).toBeGreaterThan(1)
    await expect(options.first()).toContainText(/\d\d:\d\d\s*→\s*\d\d:\d\d/)
    const summary = page.getByTestId('planner-summary')
    await expect(summary).toContainText(/^10:\d\d → \d\d:\d\d/)
    await expect(summary).toContainText('después de la hora elegida')
    const diagram = page.getByRole('list', { name: 'Diagrama del itinerario' })
    await expect(diagram).toContainText(/Espera \d+ min/)
    await expect(diagram).toContainText('Torrent Avinguda')
    await expect(diagram.locator('.row__time').first()).toHaveText(/^10:\d\d$/)
    // The folded stops carry the time the train calls there.
    await diagram
      .getByRole('button', { name: /paradas · \d+ min/ })
      .first()
      .click()
    expect(await diagram.locator('.row__time--stop').count()).toBeGreaterThan(5)
    // Another option redraws the plan with its own lines.
    await expect.poll(() => routeStops(page)).toContain('origin:S54')
    await options.nth(1).click()
    await expect(options.nth(1)).toHaveAttribute('aria-checked', 'true')
    await expect(page.locator('.route')).toHaveAttribute('data-animating', 'true')
    expect(errors).toEqual([])
  })

  test('a day outside the published timetable says so', async ({ page }) => {
    await openPlan(page, '/planificar')
    await choose(page, 'Origen', 'Colón')
    await choose(page, 'Destino', 'Benimaclet')
    await page.getByRole('radio', { name: 'Elegir día y hora' }).click()
    // The field is bounded by the timetable; a date typed past it still gets an answer.
    await expect(page.getByTestId('planner-date')).toHaveAttribute('max', '2027-06-30')
    await page.getByTestId('planner-date').fill('2027-07-15')
    await page.getByRole('button', { name: 'Buscar trayecto' }).click()
    await expect(page.getByRole('heading', { name: 'Fuera del horario publicado' })).toBeVisible()
    await expect(
      page.getByText(/cubre del 13 de diciembre de 2026 al 30 de junio de 2027/),
    ).toBeVisible()
  })

  test('transfers keep each line colour; walks have their own dashes', async ({ page }) => {
    await openPlan(page, '/planificar')
    await choose(page, 'Origen', 'Paterna')
    await choose(page, 'Destino', 'Aeroport')
    await page.getByRole('button', { name: 'Buscar trayecto' }).click()
    await expect
      .poll(async () => (await routeStops(page)).some((s) => s.startsWith('transfer')))
      .toBe(true)
    const lines = await page.evaluate(() =>
      [...document.querySelectorAll<SVGElement>('.route .core')].map((e) => e.dataset.line),
    )
    expect(new Set(lines).size).toBeGreaterThan(1)

    await choose(page, 'Origen', 'Colón')
    await choose(page, 'Destino', 'Natzaret')
    await page.getByRole('button', { name: 'Buscar trayecto' }).click()
    await expect(page.locator('.route .walk-leg')).toHaveCount(1)
  })

  test('draws a train that runs on another line (L7 to Machado) whole', async ({ page }) => {
    // These trains run in the evening only (from 21:45 on the timetable of 18 December).
    await openPlan(page, '/planificar', '2026-12-18T21:50:00+01:00')
    await choose(page, 'Origen', 'Torrent Avinguda')
    await choose(page, 'Destino', 'Machado')
    await page.getByRole('button', { name: 'Buscar trayecto' }).click()
    await page.locator('.option', { hasText: 'Directo' }).first().click()
    await expect.poll(() => routeStops(page)).toContain('destination:S66')
    expect(await routeStops(page)).toHaveLength(15)
    await expect(page.locator('.route .core')).toHaveCount(1)
  })

  test('reduced motion keeps the direction marks still', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openPlan(page, '/planificar')
    await choose(page, 'Origen', 'Colón')
    await choose(page, 'Destino', 'Benimaclet')
    await page.getByRole('button', { name: 'Buscar trayecto' }).click()
    await expect(page.locator('.route')).toHaveAttribute('data-animating', 'false')
    expect(await page.locator('.chevrons path').count()).toBeGreaterThan(0)
  })

  test('works with the keyboard: stations, zoom and the whole network', async ({ page }) => {
    await openPlan(page)
    const start = await transform(page)
    await page.locator('#plan').focus()
    await page.keyboard.press('+')
    expect(await transform(page)).not.toBe(start)
    await page.keyboard.press('Home')
    expect(await transform(page)).toBe(start)
    await page.keyboard.press('0')
    expect(await scale(page)).toBeLessThan(Number(/scale\(([\d.]+)\)/.exec(start)?.[1]))
    await page.keyboard.press('Home')
    await page.keyboard.press('Tab')
    const focused = () =>
      page.evaluate(() => (document.activeElement as SVGElement | null)?.dataset?.station)
    expect(await focused()).toBe('S71')
    await page.keyboard.press('ArrowRight')
    const next = await focused()
    expect(next).toMatch(/^S\d+$/)
    expect(next).not.toBe('S71')
    await page.keyboard.press('Enter')
    await expect(card(page)).toBeVisible()
  })

  test('fare zones: on by default, under the network, with a legend, and a switch', async ({
    page,
  }) => {
    await openPlan(page)
    const layer = page.locator('[data-layer="fare-zones"]')
    await expect(layer).toHaveCount(1)
    // Three large areas; the overlap is where A and B meet (no area, no stripes of its own).
    for (const zone of ['A', 'B', 'plus'])
      await expect(layer.locator(`[data-zone="${zone}"]`)).toHaveCount(1)
    await expect(layer.locator('[data-zone="AB"], pattern')).toHaveCount(0)
    // Areas, then edges, then letters; drawn first, so track, symbols and names are on top.
    expect(
      await layer.evaluate((g) => [...g.children].map((c) => c.getAttribute('data-layer'))),
    ).toEqual(['zone-areas', 'zone-edges', 'zone-letters'])
    expect(
      await page.evaluate(() => document.querySelector('.plan')?.firstElementChild?.classList[0]),
    ).toBe('zones')
    // As rendered: each station falls inside the areas of its own zone.
    const inside = await page.evaluate(() => {
      const areas = ['A', 'B', 'plus'].map(
        (z) => [z, document.querySelector<SVGPathElement>(`[data-zone="${z}"]`)] as const,
      )
      const at = (id: string) => {
        const hit = document.querySelector<SVGCircleElement>(`.marks [data-station="${id}"] .hit`)
        return new DOMPoint(hit?.cx.baseVal.value, hit?.cy.baseVal.value)
      }
      return Object.fromEntries(
        ['S71', 'S65', 'S44', 'S182', 'S1', 'S17', 'S20', 'S184', 'S188'].map((id) => [
          id,
          areas
            .filter(([, path]) => path?.isPointInFill(at(id)))
            .map(([z]) => z)
            .join(''),
        ]),
      )
    })
    expect(inside).toEqual({
      S71: 'A', // Xàtiva
      S65: 'B', // Entrepins
      S44: 'AB', // Paterna
      S182: 'plus', // Aeroport
      S1: 'B', // Castelló
      S17: 'AB', // Torrent
      S20: 'A', // València Sud
      S184: 'AB', // La Presa
      S188: 'B', // València la Vella
    })
    const zones = page.getByRole('region', { name: 'Zonas tarifarias' })
    await expect(zones.getByText('A y B: la estación está en las dos')).toBeVisible()
    await expect(zones.getByText('Zona +: Aeroport')).toBeVisible()
    const toggle = zones.getByRole('switch', { name: 'Zonas tarifarias' })
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await toggle.click()
    await expect(layer).toHaveCount(0)
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    // Remembered.
    await page.reload()
    await expect(page.locator('.stage-plan')).toHaveAttribute('data-ready', 'true')
    await expect(page.locator('[data-layer="fare-zones"]')).toHaveCount(0)
    await page.getByRole('switch', { name: 'Zonas tarifarias' }).click()
    await expect(page.locator('[data-layer="fare-zones"]')).toHaveCount(1)
  })

  test('an itinerary found on the map is framed when the plan opens', async ({ page }) => {
    await page.goto('/planificar')
    await waitForMap(page)
    await choose(page, 'Origen', 'Paterna')
    await choose(page, 'Destino', 'Aeroport')
    await page.getByRole('button', { name: 'Buscar trayecto' }).click()
    await page.getByRole('radio', { name: 'Plano' }).click()
    await expect(page.locator('.stage-plan')).toHaveAttribute('data-ready', 'true')
    await expect(page.locator('.route')).toHaveAttribute('data-animating', 'true')
    await settled(page)
    const stage = await box(page.locator('.stage-plan'))
    for (const id of ['S44', 'S182']) {
      const mark = await box(page.locator(`.marks [data-station="${id}"]`))
      expect(mark.x).toBeGreaterThan(stage.x + 320)
      expect(mark.x + mark.width).toBeLessThan(stage.x + stage.width)
      expect(mark.y).toBeGreaterThan(stage.y)
      expect(mark.y + mark.height).toBeLessThan(stage.y + stage.height)
    }
    // The plane follows Aeroport's name.
    await expect(page.locator('.plan [data-landmark="S182"]')).toHaveCount(1)
  })

  test('Fira València: special branch, card with its notice, never in an itinerary', async ({
    page,
  }) => {
    const errors = trackErrors(page)
    await openPlan(page)
    const fira = page.locator('.marks [data-station="X-fira-valencia"]')
    await expect(fira).toHaveCount(1)
    await expect(page.locator('.specials [data-special="X-fira-valencia"] path')).toHaveCount(2)
    // Found by the search: its card says it only runs during some events, without times.
    const search = page.getByRole('combobox', { name: 'Buscar estación o línea' })
    await search.fill('Fira Val')
    await expect(page.getByRole('option', { name: /Fira València/ })).toBeVisible()
    await search.press('Enter')
    // The plan frames it, selected.
    await expect(fira).toHaveAttribute('aria-pressed', 'true')
    const card = page.getByRole('article', { name: 'Fira València' })
    await expect(card.getByTestId('station-special')).toContainText(
      'Servicio especial. Esta estación presta servicio con motivo de determinados eventos. Consulta la programación oficial de Metrovalencia',
    )
    await expect(card.getByText('Zonas A y B')).toBeVisible()
    await expect(card.locator('.photo__img')).toBeVisible()
    // With L4 selected it stays in focus; with L1 it fades with the rest.
    await page.goto('/')
    await page.getByRole('button', { name: /^Línea 4,/ }).click()
    await expect(page.locator('.marks [data-station="X-fira-valencia"]')).not.toHaveClass(/\boff\b/)
    await page.getByRole('button', { name: /Toda la red/ }).click()
    await page.getByRole('button', { name: /^Línea 1,/ }).click()
    await expect(page.locator('.marks [data-station="X-fira-valencia"]')).toHaveClass(/\boff\b/)
    // As a destination, the planner explains and does not search.
    await page.goto('/planificar')
    const destination = page.getByRole('combobox', { name: 'Destino', exact: true })
    await destination.click()
    await destination.fill('Fira Val')
    await expect(page.getByRole('option').first()).toBeVisible()
    await destination.press('Enter')
    await expect(page.getByTestId('planner-special')).toContainText('no tiene servicio ordinario')
    await expect(page.getByTestId('planner-search')).toBeDisabled()
    expect(errors).toEqual([])
  })
})
