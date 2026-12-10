import { expect, test } from '@playwright/test'

test('background defaults to black, samples the selected original photo, and fills the preview', async ({ page }) => {
  await page.goto('pip')
  await page.evaluate(() => {
    localStorage.setItem('stitcher.pip.example-seen', '1')
    localStorage.setItem('stitcher.pip.mode', 'quick')
  })
  await page.reload()
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 800
    canvas.height = 400
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#cc4422'
    ctx.fillRect(0, 0, 800, 400)
    return canvas.toDataURL('image/png').split(',')[1]!
  })
  await page.locator('input[type=file]').first().setInputFiles({ name: 'wide.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') })
  await expect(page.locator('.nav-readout')).toHaveText(/^1 photo/)
  await page.locator('.pip-background-menu summary').click()
  const color = page.getByLabel('Custom background color')
  await expect(color).toHaveValue('#000000')
  await page.getByLabel('Photo fit').selectOption('contain')
  await page.getByRole('button', { name: 'Pick color from photo' }).click()
  await page.getByRole('button', { name: 'Sample center' }).click()
  await expect(color).toHaveValue('#cc4422')
  const previewColor = () => page.locator('.pip-canvas').evaluate((canvas: HTMLCanvasElement) =>
    Array.from(canvas.getContext('2d')!.getImageData(0, 0, 1, 1).data))
  await expect.poll(previewColor).toEqual([204, 68, 34, 255])
  await color.fill('#224466')
  await expect.poll(previewColor).toEqual([34, 68, 102, 255])
  await page.getByRole('button', { name: 'Black', exact: true }).click()
  await expect(color).toHaveValue('#000000')
})
