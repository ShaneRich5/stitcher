import { expect, test } from '@playwright/test'

// Delete (or Backspace) removes the selected photo in each timeline tool, but not while the quick
// guide or the Start over dialog is open. Each tool opens on its example the first time, so there
// are photos to remove without importing any.

const tools = [
  { path: 'gif', unit: 'frame' },
  { path: 'collage', unit: 'photo' },
  { path: 'pip', unit: 'photo' },
] as const

for (const { path, unit } of tools) {
  test(`Delete removes the selected ${unit} in /${path}, but not under a dialog`, async ({ page }) => {
    // Keep the collage's background remover from downloading; its cutouts just fail.
    await page.route('**/huggingface.co/**', (route) => route.abort())
    await page.goto(path)
    const readout = page.locator('.nav-readout')
    await expect(readout).toHaveText(new RegExp(`^\\d+ ${unit}s`))
    const count = async () => Number((await readout.textContent())!.match(/^(\d+)/)![1])
    const start = await count()

    // The first visit's quick guide is open: Delete leaves the photos alone.
    const guide = page.getByRole('dialog', { name: /quick guide/ })
    await expect(guide).toBeVisible()
    await page.keyboard.press('Delete')
    await expect(readout).toHaveText(new RegExp(`^${start} ${unit}s`))

    await page.keyboard.press('Escape')
    await expect(guide).toBeHidden()
    await page.keyboard.press('Delete')
    await expect(readout).toHaveText(new RegExp(`^${start - 1} ${unit}`))
    await page.keyboard.press('Backspace')
    await expect(readout).toHaveText(new RegExp(`^${start - 2} ${unit}`))

    // Nor under Start over's confirmation.
    await page.getByRole('button', { name: 'Start over' }).first().click()
    await expect(page.getByRole('alertdialog', { name: 'Start over?' })).toBeVisible()
    await page.keyboard.press('Delete')
    await expect(readout).toHaveText(new RegExp(`^${start - 2} ${unit}`))
  })
}
