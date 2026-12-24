import { expect, test, type Page } from '@playwright/test'
import { layerBox, toPage } from './support/carousel'

// Cropping a photo to a frame. The photo is four colored stripes, left to right, so a pixel says
// which part of it shows, on the stage and in the exported file alike.

const STRIPES = ['#ff0000', '#00ff00', '#0000ff', '#ffff00']

async function stripes(page: Page, width = 1600, height = 800, colors = STRIPES) {
  const dataUrl = await page.evaluate(
    ([w, h, list]) => {
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')!
      list.forEach((c, i) => {
        ctx.fillStyle = c
        ctx.fillRect((i * w) / list.length, 0, w / list.length, h)
      })
      return canvas.toDataURL('image/png')
    },
    [width, height, colors] as const,
  )
  return { name: 'stripes.png', mimeType: 'image/png', buffer: Buffer.from(dataUrl.split(',')[1]!, 'base64') }
}

/** The stripe drawn at a world point, by its index, or -1 for anything else. */
async function stripeAt(page: Page, wx: number, wy: number): Promise<number> {
  const p = await toPage(page, wx, wy)
  const [r, g, b] = await page.evaluate(({ x, y }) => {
    const canvas = document.querySelector<HTMLCanvasElement>('.stage-canvas canvas')!
    const rect = canvas.getBoundingClientRect()
    const k = canvas.width / rect.width
    return [...canvas.getContext('2d')!.getImageData(Math.round((x - rect.left) * k), Math.round((y - rect.top) * k), 1, 1).data]
  }, p)
  return STRIPES.findIndex((c) => {
    const n = Number.parseInt(c.slice(1), 16)
    return Math.abs(r! - (n >> 16)) + Math.abs(g! - ((n >> 8) & 255)) + Math.abs(b! - (n & 255)) < 60
  })
}

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  const a = await toPage(page, from.x, from.y)
  const b = await toPage(page, to.x, to.y)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(b.x, b.y, { steps: 10 })
  await page.mouse.up()
}

async function openWithStripes(page: Page) {
  await page.goto('carousel')
  await page.locator('.welcome input[type=file]').setInputFiles(await stripes(page))
  await page.getByRole('button', { name: 'Studio' }).click()
  await page.getByRole('button', { name: 'Free', exact: true }).click()
  await expect.poll(async () => (await layerBox(page)).x).toBe(1123)
}

const cropBar = (page: Page) => page.getByRole('toolbar', { name: 'Crop stripes.png' })

test('crop to a shape, move the photo inside it, and replace the photo without losing the shape', async ({ page }) => {
  await openWithStripes(page)
  await page.getByRole('button', { name: 'Crop', exact: true }).click()
  await cropBar(page).getByLabel('Shape').selectOption('square')
  await cropBar(page).getByRole('button', { name: 'Done' }).click()

  const b = await layerBox(page)
  expect(b.width).toBe(b.height)
  const y = b.y + b.height * 0.2
  // The middle half of the photo shows: green, then blue. It isn't squashed to fit all four.
  await expect.poll(() => stripeAt(page, b.x + b.width * 0.25, y)).toBe(1)
  expect(await stripeAt(page, b.x + b.width * 0.75, y)).toBe(2)

  // Double-click to go back in, then drag the photo as far right as it goes: it stops at its edge.
  const middle = await toPage(page, b.x + b.width / 2, b.y + b.height / 2)
  await page.mouse.dblclick(middle.x, middle.y)
  await expect(cropBar(page)).toBeVisible()
  await drag(page, { x: b.x + b.width * 0.4, y: b.y + b.height * 0.5 }, { x: b.x + b.width * 1.4, y: b.y + b.height * 0.5 })
  await page.keyboard.press('Enter')
  await expect(cropBar(page)).toBeHidden()
  await expect.poll(() => stripeAt(page, b.x + b.width * 0.25, y)).toBe(0)
  expect(await stripeAt(page, b.x + b.width * 0.75, y)).toBe(1)
  expect(await layerBox(page)).toEqual(b)

  // A photo of another shape fills the same frame.
  await page.locator('.studio-inspector input[type=file]').setInputFiles(await stripes(page, 600, 1200, ['#ffff00']))
  await expect.poll(() => stripeAt(page, b.x + b.width * 0.25, y)).toBe(3)
  expect(await layerBox(page)).toEqual(b)
})

test('the handles crop instead of stretching, while dragging too', async ({ page }) => {
  await openWithStripes(page)
  await page.getByRole('button', { name: 'Crop', exact: true }).click()
  await cropBar(page).getByLabel('Shape').selectOption('square')
  await cropBar(page).getByRole('button', { name: 'Done' }).click()
  const b = await layerBox(page)

  // Pull the right side in to half: still held, then let go.
  const from = await toPage(page, b.x + b.width, b.y + b.height / 2)
  const to = await toPage(page, b.x + b.width / 2, b.y + b.height / 2)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 10 })
  // The middle quarter of the photo: half green, half blue.
  for (const when of ['held', 'released'] as const) {
    if (when === 'released') await page.mouse.up()
    await expect.poll(() => stripeAt(page, b.x + b.width * 0.12, b.y + b.height * 0.2), when).toBe(1)
    expect(await stripeAt(page, b.x + b.width * 0.38, b.y + b.height * 0.2), when).toBe(2)
  }
  const after = await layerBox(page)
  expect(Math.abs(after.width - b.width / 2)).toBeLessThan(25)
  expect(after.height).toBe(b.height)
})

test('opening Crop and closing it changes nothing, and Remove crop brings the whole photo back', async ({ page }) => {
  await openWithStripes(page)
  const before = await layerBox(page)
  const crop = page.getByRole('button', { name: 'Crop', exact: true })
  await crop.click()
  await page.keyboard.press('Escape')
  await expect(crop).toHaveAttribute('aria-pressed', 'false')
  expect(await layerBox(page)).toEqual(before)

  await crop.click()
  await cropBar(page).getByLabel('Shape').selectOption('9x16')
  await cropBar(page).getByRole('button', { name: 'Remove crop' }).click()
  await expect(crop).toHaveAttribute('aria-pressed', 'false')
  const b = await layerBox(page)
  expect(Math.abs(b.width / b.height - 2)).toBeLessThan(0.02)
})

test('a crop survives a reload, and the slides draw it as the canvas does', async ({ page }) => {
  await openWithStripes(page)
  await page.getByRole('button', { name: 'Crop', exact: true }).click()
  await cropBar(page).getByLabel('Shape').selectOption('square')
  await cropBar(page).getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: 'Fill this slide' }).click()
  await expect.poll(() => layerBox(page)).toEqual({ x: 1080, y: 0, width: 1080, height: 1350 })
  await page.waitForTimeout(1200) // the autosave's debounce
  await page.reload()
  await expect(page.locator('.slide-strip-item')).toHaveCount(3)

  // Slide 2 is covered by the photo's middle, at its own proportions: 1080 of its 2700 px width.
  const thumb = page.locator('.slide-strip-item').nth(1).locator('img')
  await expect(thumb).toBeVisible()
  await expect
    .poll(async () =>
      thumb.evaluate((img: HTMLImageElement) => {
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth
        canvas.height = img.naturalHeight
        const ctx = canvas.getContext('2d')!
        ctx.drawImage(img, 0, 0)
        return [0.05, 0.4, 0.6, 0.95].map((k) => [...ctx.getImageData(Math.floor(k * canvas.width), 20, 1, 1).data].slice(0, 3).map((v) => (v > 127 ? 1 : 0)).join(''))
      }),
    )
    .toEqual(['010', '010', '001', '001'])
})
