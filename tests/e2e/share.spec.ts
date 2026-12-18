import { expect, test } from '@playwright/test'
import { fixClock, trackErrors } from './helpers'

/**
 * Entrega F, revisión: itinerarios compartidos por enlace y vista previa del recorrido, en el
 * mapa y en el plano. La vista previa es una simulación: nunca se presenta como posición de trenes.
 */
test.describe('compartir y vista previa', () => {
  test.beforeEach(async ({ page }) => {
    await fixClock(page)
  })

  test('a shared link with a day and time opens the same itinerary and option', async ({
    page,
  }) => {
    const errors = trackErrors(page)
    await page.goto('/planificar?de=S54&a=S67&fecha=2026-12-25&hora=10:00&opcion=2')
    const summary = page.getByTestId('planner-summary')
    await expect(summary).toContainText(/10:48\s*→\s*11:46/)
    await expect(page.locator('.option').nth(1)).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByTestId('planner-date')).toHaveValue('2026-12-25')
    await expect(page.getByTestId('planner-time')).toHaveValue('10:00')
    await expect(page.locator('.option').first().locator('.kind')).toHaveText(['Recomendada'])
    await expect(page.getByText('El enlace muestra este mismo itinerario')).toBeVisible()
    // Choosing another option rewrites the link, without new history entries.
    await page.locator('.option').nth(2).click()
    await expect(page).toHaveURL(/opcion=3/)
    expect(errors).toEqual([])
  })

  test('«Salir ahora» shares only the stations: whoever opens it plans from their own present', async ({
    page,
  }) => {
    await page.goto('/planificar?de=S70&a=S67')
    await expect(page.getByTestId('planner-summary')).toBeVisible()
    await expect(page.locator('.results__requested')).toContainText('Saliendo ahora')
    await expect(page).toHaveURL(/\/planificar\?de=S70&a=S67$/)
    await expect(page.getByText('calcula el trayecto en el momento de abrirlo')).toBeVisible()
  })

  test('«Compartir» copies the link when the system has no share sheet', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { value: undefined })
    })
    await page.goto('/planificar?de=S54&a=S67&fecha=2026-12-25&hora=10:00&opcion=2')
    await expect(page.getByTestId('planner-summary')).toBeVisible()
    await page.getByTestId('planner-share').click()
    await expect(page.getByText('Enlace copiado')).toBeVisible()
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied).toContain('fecha=2026-12-25&hora=10:00&opcion=2')
    expect(copied).toContain('Llíria → Benimaclet')
  })

  test('the route preview goes through the stages on the map and the plan, and stops', async ({
    page,
  }) => {
    await page.goto('/planificar?de=S54&a=S67&fecha=2026-12-25&hora=10:00&opcion=2')
    await page.getByTestId('preview-start').click()
    await expect(page.getByTestId('preview-step')).toHaveText('Etapa 1 de 2')
    await expect(page.getByTestId('preview-text')).toContainText(
      'línea 2, dirección Torrent Avinguda',
    )
    await expect(page.getByText('no indica dónde están los trenes')).toBeVisible()
    await expect(page.getByTestId('map-preview')).toBeVisible()
    // Pause and resume.
    await page.getByTestId('preview-pause').click()
    await expect(page.getByTestId('preview-resume')).toBeVisible()
    await page.getByTestId('preview-resume').click()
    // The change of train is pointed out, then the second train and its direction.
    await expect(page.getByTestId('preview-step')).toHaveText('Etapa 2 de 2', { timeout: 10_000 })
    await expect(page.getByTestId('preview-text')).toContainText('línea 9')
    // The plan shows the same preview, with the other legs stepping back.
    await page.getByText('Plano', { exact: true }).first().click()
    await expect(page.getByTestId('plan-preview')).toBeVisible()
    await expect(page.locator('.route .core.is-dim')).toHaveCount(1)
    await expect(page.getByTestId('preview-text')).toContainText('Llegas a Benimaclet', {
      timeout: 10_000,
    })
    await page.getByTestId('preview-stop').click()
    await expect(page.getByTestId('plan-preview')).toHaveCount(0)
    await expect(page.locator('.route .is-dim')).toHaveCount(0)
  })

  test('with reduced motion the preview does not move: it goes stage by stage', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/planificar?de=S54&a=S67&fecha=2026-12-25&hora=10:00&opcion=2')
    await page.getByTestId('preview-start').click()
    await expect(page.getByTestId('preview-pause')).toHaveCount(0)
    await expect(page.getByText('Movimiento reducido activado')).toBeVisible()
    await expect(page.getByTestId('preview-previous')).toBeDisabled()
    await page.getByTestId('preview-next').click()
    await expect(page.getByTestId('preview-step')).toHaveText('Etapa 2 de 2')
    await page.getByTestId('preview-next').click()
    await expect(page.getByTestId('preview-text')).toHaveText('Llegas a Benimaclet.')
    await expect(page.getByTestId('preview-next')).toBeDisabled()
  })
})
