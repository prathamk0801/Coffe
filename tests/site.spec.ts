import { expect, test, type Page } from '@playwright/test'

/** Opens the page in light mode (faster to test) and waits until the loading screen has gone. */
async function open(page: Page, url = '/?quality=low') {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(url, { waitUntil: 'commit' })
  await page.locator('.loader-text').first().waitFor()
  await expect(page.locator('.loader-text')).toHaveCount(0, { timeout: process.env.CI ? 90_000 : 30_000 })
  return errors
}

const scenes = (page: Page) => page.locator('.scene canvas')
const placeholders = (page: Page) => page.locator('[data-no-scene]')

const showMenu = (page: Page) =>
  page.evaluate(() => {
    const r = document.querySelector('#menu canvas')!.getBoundingClientRect()
    window.scrollTo({ top: r.top + scrollY + r.height / 2 - innerHeight / 2, behavior: 'instant' })
  })

test('opens with every scene, and light mode does not download the effects', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  const errors = await open(page)
  await expect(scenes(page)).toHaveCount(7)
  await expect(placeholders(page)).toHaveCount(0)
  expect(requests.filter((u) => u.includes('Effects'))).toEqual([])
  expect(requests.filter((u) => !u.startsWith('http://localhost') && !u.startsWith('data:') && !u.startsWith('blob:'))).toEqual([])
  expect(errors).toEqual([])
})

test('full mode opens with the effects', async ({ page }) => {
  const errors = await open(page, '/?quality=high')
  await expect(scenes(page)).toHaveCount(7)
  await expect(placeholders(page)).toHaveCount(0)
  expect(errors).toEqual([])
})

test('build a drink, pull a shot, change the weather', async ({ page }) => {
  await open(page)
  const click = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((el: HTMLElement) => el.click())
  await expect(page.getByLabel('Cart, 0 items')).toBeVisible()
  await click('#build button:has-text("Large")')
  await click('#build button:has-text("Oat")')
  await expect(page.locator('#build')).toContainText('$5.50')
  await click('#build button:has-text("Add to")')
  await expect(page.getByLabel('Cart, 1 items')).toBeVisible()
  await click('#machine button:has-text("Grind the beans")')
  await expect(page.locator('#machine')).toContainText('Pull the shot', { timeout: 20_000 })
  await click('#mood button:has-text("Night")')
  await expect(page.locator('#mood')).toContainText('Decaf Ember Mocha')
})

test('without WebGL the page still opens, with drawings in place of the scenes', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return /webgl/.test(type) ? null : (original as (...a: unknown[]) => unknown).call(this, type, ...rest)
    } as typeof original
  })
  const errors = await open(page, '/')
  await expect(placeholders(page)).toHaveCount(7)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(errors).toEqual([])
})

test('missing lighting and wood pictures do not blank a scene', async ({ page }) => {
  await page.route(/\.(hdr|jpg)$/, (r) => r.abort())
  await open(page)
  await expect(scenes(page)).toHaveCount(7)
  await expect(placeholders(page)).toHaveCount(0)
})

test('offers a reload when the page itself cannot be downloaded', async ({ page }) => {
  await page.route('**/assets/Site-*.js', (r) => r.abort())
  await open(page)
  await expect(page.getByRole('alert')).toContainText('Reload')
})

test('a lost WebGL context comes back, or the canvas starts over', async ({ page }) => {
  await open(page)
  await showMenu(page)
  const canvas = page.locator('#menu canvas')
  const lost = () => canvas.evaluate((c: HTMLCanvasElement) => c.getContext('webgl2')!.isContextLost())
  const first = await canvas.elementHandle()

  await first!.evaluate((c) => {
    const ext = (c as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!
    ext.loseContext()
    setTimeout(() => ext.restoreContext(), 500)
  })
  await expect.poll(lost).toBe(true)
  await expect.poll(lost).toBe(false)
  expect(await first!.evaluate((c) => c.isConnected)).toBe(true)

  await first!.evaluate((c) => (c as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext())
  await expect.poll(() => first!.evaluate((c) => c.isConnected), { timeout: 20_000 }).toBe(false)
  await expect(canvas).toHaveCount(1)
  await expect.poll(lost).toBe(false)
})

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('swiping up on a scene scrolls the page', async ({ page }) => {
    await open(page, '/')
    await showMenu(page)
    await page.waitForTimeout(300)
    const before = await page.evaluate(() => scrollY)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.synthesizeScrollGesture', { x: 195, y: 420, yDistance: -250, gestureSourceType: 'touch', speed: 800 })
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 150)
  })

  test('the menu button opens the section links', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await open(page)
    const button = page.getByRole('button', { name: 'Open the menu' })
    const dialog = page.getByRole('dialog', { name: 'Sections' })
    await button.tap()
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(button).toBeFocused()
    await button.tap()
    await dialog.getByRole('button', { name: 'Shop' }).tap()
    await expect(dialog).toBeHidden()
    await expect.poll(() => page.evaluate(() => Math.abs(document.getElementById('shop')!.getBoundingClientRect().top))).toBeLessThan(5)
  })
})

test('with reduced motion the title is simply there and links jump', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  const moved = await page.locator('.hero-char').evaluateAll((all) => all.filter((el) => (el as HTMLElement).style.transform).length)
  expect(moved).toBe(0)
  await page.getByRole('button', { name: 'Shop' }).first().click()
  await page.waitForTimeout(150)
  expect(await page.evaluate(() => Math.abs(document.getElementById('shop')!.getBoundingClientRect().top))).toBeLessThan(5)
})

test('works from the keyboard: skip link first, and Tab continues in the section that was opened', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to the page' })).toBeFocused()
  await page.getByRole('navigation').getByRole('button', { name: 'Shop' }).press('Enter')
  await page.keyboard.press('Tab')
  expect(await page.evaluate(() => !!document.activeElement?.closest('#shop'))).toBe(true)
})

test('has a page for unknown addresses and a picture for link previews', async ({ page, request }) => {
  await page.goto('/404.html')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This cup is empty.')
  await page.getByRole('link', { name: 'Back to the coffee house' }).click()
  await expect(page.locator('.loader-text').first()).toBeVisible()
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/share\.jpg$/)
  for (const file of ['/share.jpg', '/apple-touch-icon.png']) expect((await request.get(file)).headers()['content-type']).toMatch(/^image/)
  expect(await (await request.get('/robots.txt')).text()).toContain('User-agent')
})
