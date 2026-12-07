import { expect, test } from '@playwright/test'

test('stop-motion guidance is discreet and can be opened by keyboard', async ({ page }) => {
  await page.goto('pip')
  const guide = page.getByRole('dialog', { name: 'Photo in Photo quick guide' })
  await expect(guide).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Studio', exact: true }).click()
  const help = page.getByLabel('About stop-motion timing')
  const note = page.getByText(/At 30 fps, try 4–5 frames per pose/)
  await expect(help).toBeVisible()
  await expect(note).toBeHidden()
  await help.focus()
  await page.keyboard.press('Space')
  await expect(note).toBeVisible()
  await page.keyboard.press('Space')
  await expect(note).toBeHidden()
})
