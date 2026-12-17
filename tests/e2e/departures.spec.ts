import { expect, test, type Page } from '@playwright/test'
import { trackErrors, waitForMap } from './helpers'

// The device is abroad: times must still be those of Valencia.
test.use({ timezoneId: 'America/New_York' })

/** Opens a station card with the clock set to an instant. Returns its departures section. */
async function openStation(page: Page, name: string, now: string) {
  await page.clock.install({ time: new Date(now) })
  await page.goto('/')
  await waitForMap(page)
  await page.keyboard.press('/')
  await page.keyboard.type(name)
  await expect(page.getByRole('option').first()).toBeVisible()
  await page.keyboard.press('Enter')
  return page.getByRole('region', { name: 'Salidas' })
}
const board = (page: Page) =>
  page.getByRole('list', { name: 'Próximas salidas programadas' }).getByRole('listitem')

test.describe('scheduled departures', () => {
  test('loads only the timetable of the open station', async ({ page }) => {
    const errors = trackErrors(page)
    const requests: string[] = []
    page.on('request', (r) => {
      const file = /(timetable\/.*|calendar\.json)$/.exec(r.url())
      if (file) requests.push(file[0])
    })
    await page.goto('/')
    await waitForMap(page)
    expect(requests).toEqual([])
    const section = await openStation(page, 'colon', '2026-12-17T08:12:20+01:00')
    await expect(board(page)).toHaveCount(6)
    expect(requests.sort()).toEqual(['calendar.json', expect.stringMatching(/^timetable\/S\d+/)])
    // Real trips of the GTFS at Colón on a Thursday.
    await expect(board(page).nth(0)).toContainText(/Aeroport\s*08:14\s*2\s*min/)
    await expect(board(page).nth(1)).toContainText(/Marítim\s*08:14\s*2\s*min/)
    await expect(section.getByText(/No es información en directo/)).toBeVisible()
    expect(errors).toEqual([])
  })

  test('the minutes go down while the card is open, and the train leaves the list', async ({
    page,
  }) => {
    const section = await openStation(page, 'colon', '2026-12-17T08:12:20+01:00')
    await expect(board(page).first()).toContainText(/08:14\s*2\s*min/)
    await page.clock.runFor(60_000)
    await expect(board(page).first()).toContainText(/08:14\s*1\s*min/)
    await page.clock.runFor(60_000)
    await expect(board(page).first()).toContainText(/08:14\s*<1\s*min/)
    await page.clock.runFor(60_000)
    await expect(board(page).first()).toContainText(/Torrent Avinguda\s*08:16\s*1\s*min/)
    await expect(section.getByText(/Ahora son las\s*08:15/)).toBeVisible()
  })

  test('filters by line and direction', async ({ page }) => {
    const section = await openStation(page, 'colon', '2026-12-17T08:12:20+01:00')
    await section.getByRole('button', { name: 'Línea 7' }).click()
    await expect(board(page)).toHaveCount(6)
    for (const row of await board(page).all()) await expect(row).toContainText('línea 7')
    await section
      .getByRole('combobox', { name: 'Filtrar por dirección' })
      .selectOption({ label: 'Hacia Torrent Avinguda' })
    for (const row of await board(page).all()) await expect(row).toContainText('Torrent Avinguda')
    // Line 3 does not go that way: the direction goes back to all.
    await section.getByRole('button', { name: 'Línea 3' }).click()
    await expect(section.getByRole('combobox', { name: 'Filtrar por dirección' })).toHaveValue('')
    await expect(board(page)).toHaveCount(6)
  })

  test('after midnight it still shows the trains of the night before', async ({ page }) => {
    await openStation(page, 'xativa', '2026-12-19T00:48:00+01:00')
    await expect(board(page).first()).toContainText(/Aeroport\s*00:48\s*<1\s*min/)
  })

  test('at the end of the day it gives the next service', async ({ page }) => {
    const section = await openStation(page, 'colon', '2026-12-17T23:40:00+01:00')
    await expect(board(page).last()).toContainText('Último del día')
    await expect(section.getByText(/Siguiente servicio: viernes, 18 de diciembre/)).toBeVisible()
  })

  test('says it when there is no service or no published timetable', async ({ page }) => {
    const section = await openStation(page, 'font del barranc', '2026-12-25T12:00:00+01:00')
    await expect(section.getByText('Hoy circula un horario especial.')).toBeVisible()
    await expect(section.getByText('No quedan salidas programadas hoy.')).toBeVisible()
    await expect(section.getByText(/sábado, 26 de diciembre, a las 05:41/)).toBeVisible()
    await page.clock.setFixedTime(new Date('2027-07-15T10:00:00+02:00'))
    await page.reload()
    await waitForMap(page)
    await page.keyboard.press('/')
    await page.keyboard.type('colon')
    await page.keyboard.press('Enter')
    await expect(
      page.getByText('El horario publicado termina el 30 de junio de 2027.', { exact: false }),
    ).toBeVisible()
  })

  test('shows the whole timetable of another date, with first and last trains', async ({
    page,
  }) => {
    const section = await openStation(page, 'colon', '2026-12-17T08:12:20+01:00')
    await section.getByRole('radio', { name: 'Por día' }).click()
    await expect(section.getByText('Horario habitual')).toBeVisible()
    const ends = section.getByRole('table', { name: /Primer y último/ })
    await expect(ends.getByRole('row', { name: /Torrent Avinguda/ })).toContainText(
      /06:16\s*7\s*22:16/,
    )
    await section.getByLabel('Fecha del horario').fill('2027-01-06')
    await expect(section.getByText('Miércoles, 6 de enero')).toBeVisible()
    await expect(section.getByText('Horario de domingos y festivos')).toBeVisible()
    // A Friday: trains after midnight belong to its timetable and say so.
    await section.getByLabel('Fecha del horario').fill('2026-12-18')
    await expect(section.getByText('Pasada la medianoche, ya en sábado')).toBeVisible()
    const hour = section.getByRole('button', { name: /^02\s*h/ })
    await hour.click()
    await expect(hour).toHaveAttribute('aria-expanded', 'true')
    await section.getByLabel('Fecha del horario').fill('2027-06-30')
    await expect(section.getByRole('button', { name: 'Día siguiente' })).toBeDisabled()
  })

  test('a failed download can be tried again', async ({ page }) => {
    await page.route('**/timetable/S*.json', (route) => route.abort())
    const section = await openStation(page, 'colon', '2026-12-17T08:12:20+01:00')
    await expect(section.getByText('No se han podido cargar los horarios.')).toBeVisible()
    await page.unroute('**/timetable/S*.json')
    await section.getByRole('button', { name: 'Reintentar' }).click()
    await expect(board(page)).toHaveCount(6)
  })
})
