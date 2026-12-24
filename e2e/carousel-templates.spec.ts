import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { toPage } from './support/carousel'

// Saving a layout as a template, then using it with other photos. Photos are plain colors, so the
// pixels say which one went into which slot.

async function photo(page: Page, name: string, color: string, width = 800, height = 1000) {
  const dataUrl = await page.evaluate(
    ([c, w, h]) => {
      const canvas = document.createElement('canvas')
      canvas.width = Number(w)
      canvas.height = Number(h)
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = String(c)
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      return canvas.toDataURL('image/png')
    },
    [color, width, height] as const,
  )
  return { name, mimeType: 'image/png', buffer: Buffer.from(dataUrl.split(',')[1]!, 'base64') }
}

async function colorAt(page: Page, wx: number, wy: number): Promise<string> {
  const p = await toPage(page, wx, wy)
  return page.evaluate(({ x, y }) => {
    const canvas = document.querySelector<HTMLCanvasElement>('.stage-canvas canvas')!
    const r = canvas.getBoundingClientRect()
    const k = canvas.width / r.width
    const [red, green, blue] = canvas.getContext('2d')!.getImageData(Math.round((x - r.left) * k), Math.round((y - r.top) * k), 1, 1).data
    // The tiles empty slots draw, in turn.
    if (['221,216,205', '205,211,209', '217,205,198', '208,207,219'].includes([red, green, blue].join())) return 'slot'
    const on = (v: number | undefined) => (v! > 200 ? 1 : v! < 60 ? 0 : 'x')
    return ({ '100': 'red', '010': 'green', '001': 'blue', '111': 'white' } as Record<string, string>)[`${on(red)}${on(green)}${on(blue)}`] ?? 'other'
  }, p)
}

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Templates' })
const addInput = (page: Page) => page.locator('.carousel-controls input[type=file][multiple]')

/** Three photos, one on each slide, saved as a template called Trio. */
async function saveTrio(page: Page) {
  await page.goto('carousel')
  await page.locator('.welcome input[type=file]').setInputFiles(await photo(page, 'red.png', '#ff0000'))
  await page.getByRole('button', { name: 'Free', exact: true }).click()
  await page.locator('.slide-thumb').first().click()
  await addInput(page).setInputFiles([await photo(page, 'green.png', '#00ff00')])
  await page.locator('.slide-thumb').nth(2).click()
  await addInput(page).setInputFiles([await photo(page, 'blue.png', '#0000ff')])
  await page.getByRole('button', { name: 'Templates' }).click()
  await dialog(page).getByLabel('Save this layout').fill('Trio')
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog(page).getByRole('region', { name: 'My templates' }).getByText('3 slides · 3 photos · 4:5')).toBeVisible()
}

test('save a layout, start over from it, and fill its slots in order', async ({ page }) => {
  await saveTrio(page)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Start over' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Start over' }).click()

  // It outlives a reload, and the empty carousel offers it.
  await page.reload()
  await page.getByRole('button', { name: 'Start from a template' }).click()
  await dialog(page).getByRole('button', { name: 'Use Trio' }).click()
  await expect(dialog(page)).toBeHidden()
  const exportButton = page.getByRole('button', { name: /^Export/ })
  await expect(exportButton).toBeDisabled()

  // Photos of other shapes: the slots keep theirs.
  await addInput(page).setInputFiles([await photo(page, 'wide.png', '#0000ff', 2000, 500), await photo(page, 'tall.png', '#ff0000', 400, 2000)])
  await expect(page.getByText('1 slot left to fill')).toBeVisible()
  await expect(exportButton).toBeEnabled()
  for (const [slide, color] of [[0, 'blue'], [1, 'red'], [2, 'slot']] as const) {
    for (const dy of [0.08, 0.85]) {
      await expect.poll(() => colorAt(page, (slide + 0.5) * 1080, 1350 * dy), `slide ${slide + 1}`).toBe(color)
    }
  }

  // Double-click the last slot to choose its photo.
  const chooser = page.waitForEvent('filechooser')
  const last = await toPage(page, 2.5 * 1080, 300)
  await page.mouse.dblclick(last.x, last.y)
  await (await chooser).setFiles([await photo(page, 'green.png', '#00ff00')])
  await expect.poll(() => colorAt(page, 2.5 * 1080, 300)).toBe('green')
})

test('a template takes the photos already there, and undo puts everything back', async ({ page }) => {
  await saveTrio(page)
  await dialog(page).getByRole('button', { name: 'Close' }).click()
  // Two slides fewer than the template, one photo spread over them.
  await page.getByRole('button', { name: 'Start over' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Start over' }).click()
  await page.locator('.welcome input[type=file]').setInputFiles(await photo(page, 'red.png', '#ff0000'))
  await expect.poll(() => colorAt(page, 2.5 * 1080, 675)).toBe('red')

  await page.getByRole('button', { name: 'Templates' }).click()
  await dialog(page).getByRole('button', { name: 'Use Trio' }).click()
  await expect.poll(() => colorAt(page, 540, 300)).toBe('red')
  expect(await colorAt(page, 2.5 * 1080, 300)).toBe('slot')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(() => colorAt(page, 2.5 * 1080, 300)).toBe('red')
})

test('empty slots survive a reload', async ({ page }) => {
  await saveTrio(page)
  await dialog(page).getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Start over' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Start over' }).click()
  await page.getByRole('button', { name: 'Start from a template' }).click()
  await dialog(page).getByRole('button', { name: 'Use Trio' }).click()
  await addInput(page).setInputFiles([await photo(page, 'red.png', '#ff0000')])
  await expect.poll(() => colorAt(page, 540, 300)).toBe('red')
  await page.waitForTimeout(1200) // the autosave's debounce
  await page.reload()
  await expect.poll(() => colorAt(page, 540, 300)).toBe('red')
  expect(await colorAt(page, 1.5 * 1080, 300)).toBe('slot')
})

test('a starter lays out an empty carousel, and keeps filling the slides in another format', async ({ page }) => {
  await page.goto('carousel')
  await page.getByRole('button', { name: 'Start from a template' }).click()
  await dialog(page).getByRole('button', { name: 'Use Wide opener' }).click()
  await addInput(page).setInputFiles([
    await photo(page, 'blue.png', '#0000ff'),
    await photo(page, 'red.png', '#ff0000'),
    await photo(page, 'green.png', '#00ff00'),
  ])
  await expect.poll(() => colorAt(page, 100, 40)).toBe('blue')
  expect(await colorAt(page, 2100, 1310)).toBe('blue')
  expect(await colorAt(page, 2.5 * 1080, 300)).toBe('red')
  expect(await colorAt(page, 2.5 * 1080, 1000)).toBe('green')

  await page.getByRole('group', { name: 'Slide format' }).getByRole('button', { name: '9:16' }).click()
  await expect
    .poll(async () =>
      page.locator('.slide-strip-item img').first().evaluate((img: HTMLImageElement) => {
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth
        canvas.height = img.naturalHeight
        const ctx = canvas.getContext('2d')!
        ctx.drawImage(img, 0, 0)
        const h = canvas.height
        return [Math.round((canvas.width / h) * 100), ...[3, h - 4].map((y) => [...ctx.getImageData(5, y, 1, 1).data].slice(0, 3).join())]
      }),
    )
    .toEqual([56, '0,0,255', '0,0,255'])
})

test('export a template as a file, and import it back', async ({ page }) => {
  await saveTrio(page)
  const download = page.waitForEvent('download')
  await dialog(page).getByRole('button', { name: 'Export Trio' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('stitcher-template-trio.json')
  const text = readFileSync(await file.path(), 'utf8')
  expect(text).not.toContain('.png')

  const upload = (name: string, body: string) =>
    dialog(page).getByLabel('Template file').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(body) })
  await upload('again.json', text)
  await expect(page.getByText('You already have everything in that file')).toBeVisible()

  await dialog(page).getByRole('button', { name: 'Delete Trio' }).click()
  await dialog(page).getByRole('button', { name: 'Delete', exact: true }).click()
  await upload('trio.json', text)
  await expect(page.getByText('Added 1 template')).toBeVisible()
  await expect(dialog(page).getByRole('button', { name: 'Use Trio' })).toBeVisible()

  await upload('other.json', '{"hello":1}')
  await expect(page.getByText('That isn’t a Stitcher template file')).toBeVisible()
  await expect(dialog(page).getByRole('button', { name: 'Use Trio' })).toHaveCount(1)
})

test('rename and delete a template', async ({ page }) => {
  await saveTrio(page)
  await dialog(page).getByRole('button', { name: 'Rename Trio' }).click()
  await dialog(page).getByLabel('Template name').fill('Three up')
  await page.keyboard.press('Enter')
  await expect(dialog(page).getByRole('button', { name: 'Use Three up' })).toBeVisible()
  await dialog(page).getByRole('button', { name: 'Delete Three up' }).click()
  await dialog(page).getByRole('button', { name: 'Keep' }).click()
  await dialog(page).getByRole('button', { name: 'Delete Three up' }).click()
  await dialog(page).getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(dialog(page).getByText('Nothing saved yet')).toBeVisible()
})
