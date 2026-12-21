import { expect, test } from '@playwright/test'

// What search engines and link previews read, and the meta Content-Security-Policy (GitHub Pages
// can't send headers). Deep links are served from 404.html, a copy of index.html, so they get the
// same head.

for (const path of ['', 'carousel']) {
  test(`/${path} has a title, a description and link-preview tags`, async ({ page }) => {
    await page.goto(path)
    await expect(page).toHaveTitle(/^Stitcher/)
    const meta = (selector: string) => page.locator(`head ${selector}`).getAttribute('content')
    expect(await meta('meta[name="description"]')).toContain('never leave your device')
    expect(await meta('meta[property="og:title"]')).toMatch(/^Stitcher/)
    expect(await meta('meta[property="og:url"]')).toBe('https://shanerich5.github.io/stitcher/')
    expect(await meta('meta[name="twitter:card"]')).toBe('summary')
    await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://shanerich5.github.io/stitcher/',
    )
  })
}

test('the Content-Security-Policy blocks plugins and stray <base> tags, and nothing the app does', async ({
  page,
}) => {
  const violations: string[] = []
  await page.exposeFunction('reportViolation', (v: string) => violations.push(v))
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) =>
      (window as unknown as { reportViolation: (v: string) => void }).reportViolation(
        `${e.violatedDirective} ${e.blockedURI}`,
      ),
    )
  })
  await page.goto('')
  expect(
    await page.locator('head meta[http-equiv="Content-Security-Policy"]').getAttribute('content'),
  ).toBe("object-src 'none'; base-uri 'self'")
  await page.goto('collage')
  await page.goto('pip')
  await expect(page.locator('#root')).not.toBeEmpty()
  expect(violations).toEqual([])
})
