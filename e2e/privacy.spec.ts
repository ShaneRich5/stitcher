import { expect, test } from '@playwright/test'

// The privacy page says what a crash report holds and lets anyone turn crash reports off. The test
// build has no Sentry DSN, so nothing is ever sent from here; this checks the page and the switch.

test('the home page’s footer links to the privacy page', async ({ page }) => {
  await page.goto('')
  await page.locator('.landing-footer').getByRole('link', { name: 'Privacy' }).click()
  await expect(page).toHaveURL(/\/stitcher\/privacy$/)
  await expect(page.getByRole('heading', { name: 'Privacy', level: 1 })).toBeVisible()
})

test('it lists what a crash report has and never has', async ({ page }) => {
  await page.goto('privacy')
  await expect(page.getByText('The tool you were in, and whether it was in Quick or Studio mode')).toBeVisible()
  await expect(page.getByText('Your photos, videos, cutouts or anything you export')).toBeVisible()
  await expect(page.getByText('File names, and any text you type')).toBeVisible()
})

test('crash reports can be turned off, and stay off', async ({ page }) => {
  await page.goto('privacy')
  const send = page.getByRole('checkbox', { name: /Send crash reports/ })
  await expect(send).toBeChecked()
  await send.uncheck()
  await expect(page.getByText('Off in this browser. Stitcher doesn’t contact Sentry at all.')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('stitcher.crashReports'))).toBe('off')

  await page.reload()
  await expect(send).not.toBeChecked()
  await send.check()
  await expect(send).toBeChecked()
  expect(await page.evaluate(() => localStorage.getItem('stitcher.crashReports'))).toBeNull()
})

test('it asks for ideas and bug reports on GitHub', async ({ page }) => {
  await page.goto('privacy')
  const feedback = page.locator('section', { has: page.getByRole('heading', { name: 'Ideas and bug reports' }) })
  await expect(feedback.getByRole('link', { name: 'Request a feature or suggest an improvement' })).toHaveAttribute(
    'href',
    /labels=enhancement/,
  )
  await expect(feedback.getByRole('link', { name: 'Report an issue' })).toHaveAttribute('href', /labels=bug/)
})
