import { expect, test } from '@playwright/test'

for (const width of [320, 390, 430]) {
  test(`compact mobile header at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('')
    const picker = page.getByRole('combobox', { name: 'Choose a Stitcher tool' })
    const nav = page.locator('.app-nav')
    await expect(picker).toBeVisible()
    await expect(page.locator('.app-nav-links')).toBeHidden()

    await picker.selectOption('/pip')
    await expect(page).toHaveURL(/\/pip\/?$/)
    await expect(picker).toHaveValue('/pip')
    const guide = page.getByRole('dialog', { name: 'Photo in Photo quick guide' })
    await expect(guide).toBeVisible()
    await guide.getByRole('button', { name: 'Skip guide' }).click()
    await expect(page.locator('.app-nav-primary button')).toBeVisible()
    expect((await nav.boundingBox())!.height).toBeLessThanOrEqual(120)
    expect(await nav.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)

    await page.reload()
    await expect(page.locator('.welcome')).toBeVisible()
    await expect(page.locator('.app-nav-primary')).toBeHidden()
    await expect(picker).toHaveValue('/pip')
    expect((await nav.boundingBox())!.height).toBeLessThanOrEqual(120)

    for (const tool of ['carousel', 'gif', 'collage']) {
      await page.goto(tool)
      await expect(picker).toHaveValue('/' + tool)
      expect((await nav.boundingBox())!.height).toBeLessThanOrEqual(120)
      expect(await nav.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    }
  })
}

test('desktop keeps the four tool links', async ({ page }) => {
  await page.goto('')
  await expect(page.locator('.app-nav-tool-picker')).toBeHidden()
  await expect(page.locator('.app-nav-links a')).toHaveCount(4)
  await expect(page.locator('.app-nav-links')).toBeVisible()
})
