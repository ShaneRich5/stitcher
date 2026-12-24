import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

// Photo in Photo: each photo shows through a window in the one before, and the camera zooms
// through them. The geometry and timing are covered by the unit tests on `pipViewAt` and
// `pipPhaseAt`; these drive the built app: the example, importing, ordering, the window editor,
// formats and a real export, checked by playing it back.

/** A plain photo made in the page, so the tests need no image files. */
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

const readout = (page: Page) => page.locator('.nav-readout')
const rows = (page: Page) => page.locator('.photo-rows li')
async function openQuickSettings(page: Page, title: string) {
  const details = page.locator('.pip-quick-settings').filter({ has: page.locator('summary strong', { hasText: title }) })
  // The Motion panel also contains a nested Timing tips disclosure.
  if (await details.getAttribute('open') === null) await details.locator(':scope > summary').click()
}

/** Skip the example, so the tool opens on its landing page in Quick. */
async function openEmpty(page: Page) {
  await page.goto('pip')
  await page.evaluate(() => {
    localStorage.setItem('stitcher.pip.example-seen', '1')
    localStorage.setItem('stitcher.pip.mode', 'quick')
  })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Every photo hidden inside the next.' })).toBeVisible()
}

async function addRedGreenBlue(page: Page) {
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles([
      await photo(page, 'red.png', '#ff0000', 1200, 900),
      await photo(page, 'green.png', '#00ff00'),
      await photo(page, 'blue.png', '#0000ff', 900, 900),
    ])
  await expect(readout(page)).toHaveText(/^3 photos/)
}

test('the first visit opens on the example, playing, with its guide, zooming out', async ({ page }) => {
  await page.goto('pip')
  await expect(readout(page)).toHaveText(/^4 photos/)
  const direction = page.getByRole('group', { name: 'Direction' })
  await expect(direction.getByRole('button', { name: 'Zoom out' })).toHaveAttribute('aria-pressed', 'true')
  await expect(direction.getByRole('button', { name: 'Zoom in' })).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('dialog', { name: 'Photo in Photo quick guide' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pause' }).first()).toBeVisible()
})

test('the tool is linked from the landing page and every tool’s nav, and survives a reload', async ({ page }) => {
  await page.goto('')
  await page.getByRole('link', { name: /Open Photo in Photo/ }).click()
  await expect(page).toHaveURL(/\/stitcher\/pip$/)
  await page.goto('collage')
  await page.getByRole('navigation', { name: 'Tools' }).getByRole('link', { name: 'Photo in Photo' }).click()
  await expect(page).toHaveURL(/\/stitcher\/pip$/)
  await page.reload()
  await expect(page.getByRole('link', { name: 'Photo in Photo' }).first()).toHaveClass(/active/)
})

test('import, skip what isn’t an image, reorder and remove, keeping each photo’s window', async ({ page }) => {
  await openEmpty(page)
  // One photo: nothing to export yet.
  await page.locator('input[type=file]').first().setInputFiles(await photo(page, 'only.png', '#ff0000'))
  await expect(readout(page)).toHaveText(/^1 photo ·/)
  await expect(page.getByRole('button', { name: /Export MP4/ })).toBeDisabled()

  await page
    .locator('.quick > input[type=file]')
    .setInputFiles([
      { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a photo') },
      await photo(page, 'two.png', '#00ff00'),
    ])
  // Slider outputs also have an implicit status role; target the import notification.
  await expect(page.getByRole('status').filter({ hasText: "notes.txt isn't an image" })).toBeVisible()
  await expect(readout(page)).toHaveText(/^2 photos/)
  await expect(page.getByRole('button', { name: /Export MP4/ })).toBeEnabled()

  // Use a deliberate centered 40% geometry fixture instead of the random import default.
  await openQuickSettings(page, 'Windows')
  await page.getByRole('button', { name: 'Center 40% wide' }).click()
  // Loop is off by default, so photo 1 has no window yet: loop it, and photo 1 hosts the last photo.
  await page.getByRole('switch', { name: 'Loop off' }).click()
  // Move the first photo's window with the keyboard, then reorder: it goes with the photo.
  await rows(page).nth(0).locator('.layer-row-main').click()
  const window = page.locator('.pip-inset')
  await expect(window).toBeVisible()
  const before = await window.boundingBox()
  await window.focus()
  await page.keyboard.press('Shift+ArrowLeft')
  await page.keyboard.press('Shift+ArrowUp')
  const moved = await window.boundingBox()
  expect(moved!.x).toBeLessThan(before!.x)
  expect(moved!.y).toBeLessThan(before!.y)

  await page.getByRole('button', { name: 'Studio', exact: true }).click()
  await rows(page).nth(0).locator('.layer-row-main').click()
  const across = page.locator('.range-field').filter({ has: page.getByText('Across', { exact: true }) }).locator('output')
  await expect(across).toHaveText('45%')
  await page.getByRole('button', { name: 'Move later' }).click()
  await expect(rows(page).nth(1)).toContainText('only.png')
  await rows(page).nth(1).locator('.layer-row-main').click()
  await expect(across).toHaveText('45%')

  await page.getByRole('button', { name: 'Remove photo' }).click()
  await expect(readout(page)).toHaveText(/^1 photo ·/)
  await expect(rows(page)).toHaveCount(1)
  await expect(page.getByRole('button', { name: /Export MP4/ })).toBeDisabled()
})

test('drag a window and resize it from a corner, kept inside the frame', async ({ page }) => {
  await openEmpty(page)
  await addRedGreenBlue(page)
  await openQuickSettings(page, 'Windows')
  await page.getByRole('button', { name: 'Center 40% wide' }).click()
  // Loop is off by default, so photo 1 has no window until the loop hands the last photo to it.
  await page.getByRole('switch', { name: 'Loop off' }).click()
  await rows(page).nth(0).locator('.layer-row-main').click()
  const window = page.locator('.pip-inset')
  const frame = await page.locator('.pip-frame').boundingBox()
  const start = await window.boundingBox()

  // Dragged far past the corner, it stops at the frame's edge.
  await page.mouse.move(start!.x + start!.width / 2, start!.y + start!.height / 2)
  await page.mouse.down()
  await page.mouse.move(frame!.x - 400, frame!.y - 400, { steps: 6 })
  await page.mouse.up()
  const dragged = await window.boundingBox()
  expect(dragged!.x).toBeCloseTo(frame!.x, 0)
  expect(dragged!.y).toBeCloseTo(frame!.y, 0)

  // The corner keeps the frame's shape as it grows.
  const se = await page.locator('.pip-inset-handle.is-se').boundingBox()
  await page.mouse.move(se!.x + 8, se!.y + 8)
  await page.mouse.down()
  await page.mouse.move(se!.x + 80, se!.y + 20, { steps: 6 })
  await page.mouse.up()
  const resized = await window.boundingBox()
  expect(resized!.width).toBeGreaterThan(dragged!.width)
  expect(resized!.width / resized!.height).toBeCloseTo(frame!.width / frame!.height, 1)

  // Playing hides the editor; it's only for the paused preview.
  await page.getByRole('button', { name: 'Play' }).first().click()
  await expect(window).toHaveCount(0)
})

test('shapes and sizes: landscape and portrait Full HD, square, and a custom size', async ({ page }) => {
  await openEmpty(page)
  await addRedGreenBlue(page)
  await page.getByRole('button', { name: 'Studio', exact: true }).click()
  const chip = page.locator('.stage-chip')
  await expect(chip).toContainText('1080 × 1920')
  await page.locator('#pip-aspect').selectOption('wide')
  await expect(chip).toContainText('1920 × 1080')
  await page.locator('#pip-aspect').selectOption('square')
  await page.locator('#pip-size').selectOption('1080')
  await expect(chip).toContainText('1080 × 1080')

  await page.locator('#pip-aspect').selectOption('custom')
  await page.getByLabel('Width in pixels').fill('1001')
  await expect(page.getByRole('alert')).toContainText('even')
  await expect(chip).toContainText('1080 × 1080')
  await page.getByLabel('Width in pixels').fill('1000')
  await page.getByLabel('Height in pixels').fill('700')
  await expect(chip).toContainText('1000 × 700')
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('the zoom stutters by default, and Quick and Studio turn it off and on alike', async ({ page }) => {
  await openEmpty(page)
  await addRedGreenBlue(page)
  const chip = page.getByRole('switch', { name: /Stutter/ })
  await expect(chip).toHaveAttribute('aria-checked', 'true')
  await chip.click()
  await expect(chip).toHaveAttribute('aria-checked', 'false')
  await expect(chip).toContainText('Stutter off')

  await page.getByRole('button', { name: 'Studio', exact: true }).click()
  const style = page.getByLabel('Motion style')
  await expect(style).toHaveValue('smooth')
  await style.selectOption('frames')
  await page.getByRole('button', { name: 'Quick', exact: true }).click()
  await expect(page.getByRole('switch', { name: /Stutter/ })).toHaveAttribute('aria-checked', 'true')
})

test('reference timing exposes frame controls in Quick and carries them into Studio', async ({ page }) => {
  await openEmpty(page)
  await addRedGreenBlue(page)
  await openQuickSettings(page, 'Motion')
  await expect(page.getByLabel('Motion style')).toHaveValue('frames')
  await expect(page.getByLabel('Transition poses')).toHaveValue('6')
  await expect(page.getByLabel('Frames per pose')).toHaveValue('4')
  await expect(page.getByLabel('Photo hold frames')).toHaveValue('6')
  await page.getByLabel('Frames per pose').focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByLabel('Frames per pose')).toHaveValue('5')
  await page.getByRole('button', { name: 'Studio', exact: true }).click()
  await expect(page.getByLabel('Frames per pose')).toHaveValue('5')
  await page.getByRole('button', { name: 'Use reference timing' }).click()
  await expect(page.getByLabel('Frames per pose')).toHaveValue('4')
})

test('new windows start small off center, then support presets, bulk placement and selected-photo arrows', async ({ page }) => {
  await openEmpty(page)
  await addRedGreenBlue(page)
  await rows(page).nth(1).locator('.layer-row-main').click()
  await openQuickSettings(page, 'Windows')
  await expect(page.getByLabel('Window size')).toHaveValue('0.14')
  const x = page.getByLabel('Window across')
  const y = page.getByLabel('Window down')
  expect([await x.inputValue(), await y.inputValue()]).not.toEqual(['0.5', '0.5'])
  await page.getByRole('button', { name: 'Photo 2 options' }).click()
  await page.getByLabel('Move inset in photo 2').selectOption('center')
  await expect(x).toHaveValue('0.5')
  await rows(page).nth(1).locator('.layer-row-main').click()
  await page.keyboard.press('ArrowRight')
  await expect(x).toHaveValue('0.51')
  await page.keyboard.press('Shift+ArrowDown')
  await expect(y).toHaveValue('0.55')
  await page.getByRole('button', { name: 'Bulk edit' }).click()
  await page.getByRole('button', { name: 'Select all' }).click()
  await page.getByLabel('Move selected insets').selectOption('bottom-right')
  await expect(x).toHaveValue('0.78')
  await expect(y).toHaveValue('0.78')
  await rows(page).nth(2).locator('.layer-row-main').click()
  await expect(x).toHaveValue('0.78')
  await expect(y).toHaveValue('0.78')
  await expect(page.getByLabel('Window size')).toHaveValue('0.14')
})

test('Shuffle positions moves the windows, and only the ticked photos’ in Bulk edit', async ({ page }) => {
  await openEmpty(page)
  await addRedGreenBlue(page)
  await openQuickSettings(page, 'Windows')
  const spot = async (row: number) => {
    await rows(page).nth(row).locator('.layer-row-main').click()
    return [await page.getByLabel('Window across').inputValue(), await page.getByLabel('Window down').inputValue()].join()
  }
  const before = [await spot(1), await spot(2)]
  expect(before[0]).not.toBe(before[1])
  await page.getByRole('button', { name: 'Shuffle positions' }).click()
  const after = [await spot(1), await spot(2)]
  expect(after[0]).not.toBe(before[0])
  expect(after[1]).not.toBe(before[1])
  expect(after[0]).not.toBe(after[1])

  await page.getByRole('button', { name: 'Bulk edit' }).click()
  await expect(page.getByRole('button', { name: 'Shuffle selected' })).toBeDisabled()
  await page.getByLabel('Select photo 3').check()
  await page.getByRole('button', { name: 'Shuffle selected' }).click()
  expect(await spot(1)).toBe(after[0])
  expect(await spot(2)).not.toBe(after[1])
})

test('Bulk edit deletes the ticked photos together, by button or key, once confirmed', async ({ page }) => {
  await openEmpty(page)
  await addRedGreenBlue(page)
  await page.getByRole('button', { name: 'Bulk edit' }).click()
  const button = page.getByRole('button', { name: 'Delete selected' })
  await expect(button).toBeDisabled()
  await page.getByLabel('Select photo 1').check()
  await page.getByLabel('Select photo 3').check()
  await button.click()
  const dialog = page.getByRole('alertdialog', { name: 'Delete 2 photos?' })
  await dialog.getByRole('button', { name: 'Keep editing' }).click()
  await expect(readout(page)).toHaveText(/^3 photos/)

  // The key asks about the ticked photos too, with the focus still on a checkbox.
  await page.getByLabel('Select photo 3').focus()
  await page.keyboard.press('Delete')
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(readout(page)).toHaveText(/^1 photo ·/)
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page).first()).toContainText('green.png')
  await expect(page.getByText('0 selected')).toBeVisible()

  // Deleting the last of them leaves the landing page.
  await page.getByRole('button', { name: 'Select all' }).click()
  await button.click()
  await page.getByRole('alertdialog', { name: 'Delete 1 photo?' }).getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Every photo hidden inside the next.' })).toBeVisible()
})

test('photo menu can extend one hold, reset it, or set holds in bulk without changing the transition', async ({ page }) => {
  await openEmpty(page)
  await addRedGreenBlue(page)
  await page.getByRole('button', { name: 'Photo 1 options' }).click()
  await page.getByLabel('Hold photo 1').selectOption('1500')
  await expect(rows(page).nth(0)).toContainText('1.5s hold')
  await expect(readout(page)).toContainText('3.5s')
  await page.getByRole('button', { name: 'Extend hold for photo 1' }).click()
  await expect(rows(page).nth(0)).toContainText('1.75s hold')
  await page.getByLabel('Hold photo 1').selectOption('default')
  await expect(rows(page).nth(0)).toContainText('0.2s hold')
  await openQuickSettings(page, 'Motion')
  await page.getByLabel('Default photo hold').selectOption('1000')
  await expect(readout(page)).toContainText('4.6s')
  await expect(page.getByLabel('Frames per pose')).toHaveValue('4')
  await page.getByRole('button', { name: 'Bulk edit' }).click()
  await page.getByRole('button', { name: 'Select all' }).click()
  await page.getByLabel('Set selected photo holds').selectOption('2000')
  await expect(readout(page)).toContainText('7.6s')
  await expect(rows(page).nth(2)).toContainText('2s hold')
})

test('preview beat is opt-in and can be turned off', async ({ page }) => {
  await openEmpty(page)
  await addRedGreenBlue(page)
  const beat = page.getByRole('button', { name: /Preview beat/ })
  await expect(beat).toHaveAttribute('aria-pressed', 'false')
  await beat.click()
  await expect(beat).toHaveAttribute('aria-pressed', 'true')
  await beat.click()
  await expect(beat).toHaveAttribute('aria-pressed', 'false')
})

const RED = [255, 0, 0]
const GREEN = [0, 255, 0]
const BLUE = [0, 0, 255]

/**
 * What each hold of a red, green, blue video without a loop shows: at the edge, at (0.35, 0.35)
 * inside a centered 40% window, and at the center, inside the window within that window.
 */
const EXPECTED = {
  // Zooming out: each photo sits in a window of the next, so the windows fill up as it goes.
  out: [
    [RED, RED, RED],
    [GREEN, RED, RED],
    [BLUE, GREEN, RED],
  ],
  // Zooming in: each photo holds the next in its window, so the windows empty as it goes.
  in: [
    [RED, GREEN, BLUE],
    [GREEN, BLUE, BLUE],
    [BLUE, BLUE, BLUE],
  ],
}

for (const direction of ['out', 'in'] as const) {
  test(`zooming ${direction}, export plays back at the chosen size and length, in order, with no editor marks`, async ({ page }) => {
    test.setTimeout(120_000)
    await openEmpty(page)
    await addRedGreenBlue(page)
    await openQuickSettings(page, 'Windows')
  await page.getByRole('button', { name: 'Center 40% wide' }).click()
    await page.getByRole('button', { name: 'Studio', exact: true }).click()
    await page.getByRole('group', { name: 'Direction' }).getByRole('button', { name: direction === 'out' ? 'Zoom out' : 'Zoom in' }).click()

    // Snappy, and no loop (the default): 3 holds of 0.4 s and 2 zooms of 0.7 s. A reduced custom size keeps CI fast.
    await page.getByRole('group', { name: 'Pace' }).getByRole('button', { name: 'Snappy' }).click()
    await expect(page.getByLabel('Loop: the last photo leads back to the first')).not.toBeChecked()
    await expect(readout(page)).toContainText('2.6s')
    await page.locator('#pip-aspect').selectOption('custom')
    await page.getByLabel('Width in pixels').fill('360')
    await page.getByLabel('Height in pixels').fill('640')

    // H.264 needs a browser build with it (Chrome has it, Playwright's Chromium may not): use WebM there.
    const mp4 = await page.evaluate(async () =>
      typeof VideoEncoder !== 'undefined' &&
      !!(await VideoEncoder.isConfigSupported({ codec: 'avc1.42001f', width: 360, height: 640 })).supported,
    )
    if (!mp4) await page.locator('#pip-file').selectOption('webm')
    const ext = mp4 ? 'mp4' : 'webm'

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: new RegExp(`Export ${ext === 'mp4' ? 'MP4' : 'WebM'}`) }).click(),
    ])
    expect(download.suggestedFilename()).toBe(`stitcher-photo-in-photo.${ext}`)
    const file = await download.path()
    const base64 = readFileSync(file).toString('base64')

    const result = await page.evaluate(
      async ([data, type]) => {
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
        const video = document.createElement('video')
        video.muted = true
        video.src = URL.createObjectURL(new Blob([bytes], { type }))
        await new Promise((resolve, reject) => {
          video.onloadeddata = resolve
          video.onerror = () => reject(new Error('The exported video did not play'))
        })
        const canvas = document.createElement('canvas')
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!
        const at = async (t: number, fx: number, fy: number) => {
          video.currentTime = t
          await new Promise((resolve) => (video.onseeked = resolve))
          ctx.drawImage(video, 0, 0)
          return Array.from(ctx.getImageData(Math.round(fx * canvas.width), Math.round(fy * canvas.height), 1, 1).data.slice(0, 3))
        }
        // One hold of each photo, 0.1 s, 1.3 s and 2.5 s in, seeked one after another.
        const holds: number[][][] = []
        for (const t of [0.1, 1.3, 2.5]) holds.push([await at(t, 0.1, 0.1), await at(t, 0.35, 0.35), await at(t, 0.5, 0.5)])
        return {
          width: video.videoWidth,
          height: video.videoHeight,
          duration: video.duration,
          holds,
        }
      },
      [base64, mp4 ? 'video/mp4' : 'video/webm'] as const,
    )

    expect([result.width, result.height]).toEqual([360, 640])
    if (Number.isFinite(result.duration)) expect(Math.abs(result.duration - 2.6)).toBeLessThanOrEqual(1 / 30 + 0.01)
    const near = (rgb: number[], target: number[]) => rgb.every((v, i) => Math.abs(v - target[i]!) < 60)
    expect(result.holds.map((hold, h) => hold.map((rgb, i) => near(rgb, EXPECTED[direction][h]![i]!)))).toEqual([
      [true, true, true],
      [true, true, true],
      [true, true, true],
    ])
  })
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('Quick plays, and a window can be placed with the controls in reach', async ({ page }) => {
    await openEmpty(page)
    await addRedGreenBlue(page)
    await rows(page).nth(1).locator('.layer-row-main').click()
    await expect(page.locator('.pip-inset')).toBeVisible()
    await page.getByRole('button', { name: /Center its window/ }).click()
    await page.getByRole('button', { name: 'Studio', exact: true }).click()
    await page.getByRole('tab', { name: 'Window' }).click()
    await expect(page.locator('.range-field', { hasText: 'Size' })).toBeVisible()
    await page.getByRole('tab', { name: 'Video' }).click()
    await expect(page.locator('#pip-aspect')).toBeVisible()
  })
})

test('loop is off by default, and turning it on explains the window in photo 1', async ({ page }) => {
  await openEmpty(page)
  await addRedGreenBlue(page)
  await page.getByRole('button', { name: 'Studio', exact: true }).click()
  const loop = page.getByLabel('Loop: the last photo leads back to the first')
  await expect(loop).not.toBeChecked()
  await expect(page.getByText('Photo 1 shows photo 3 inside')).toHaveCount(0)
  await loop.check()
  await expect(page.getByText('Photo 1 shows photo 3 inside, so the end meets the start.')).toBeVisible()
})


test('Quick settings start collapsed and summarize changes without shrinking the photo list', async ({ page }) => {
  await openEmpty(page)
  await addRedGreenBlue(page)
  const settings = page.locator('.pip-quick-settings')
  await expect(settings).toHaveCount(3)
  await expect(page.locator('.pip-quick-settings[open]')).toHaveCount(0)
  await expect(page.locator('.pip-photos-card')).toBeVisible()
  const motion = settings.filter({ has: page.locator('summary strong', { hasText: 'Motion' }) })
  const motionSummary = motion.locator(':scope > summary')
  await expect(motionSummary).toContainText('4 frames/pose')
  await motionSummary.click()
  await page.getByLabel('Motion style').selectOption('smooth')
  await motionSummary.click()
  await expect(motionSummary).toContainText('Smooth zoom')
  await expect(rows(page)).toHaveCount(3)
})
