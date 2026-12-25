/**
 * What a first-time visitor waits for: first paint, the page being revealed, and the bytes it took.
 *
 *   node bench/load.mjs <url> [desktop|phone] [runs]
 *
 * 'phone' is a 390 px screen on slow 4G (1.6 Mbit/s, 150 ms) with a 4x slower CPU; its GPU is still
 * this computer's. Every run starts with an empty cache; the medians are printed. Serve the build
 * with compression, and don't run it next to another benchmark.
 */
import { chromium } from 'playwright'

const [, , url = 'http://localhost:4173', device = 'desktop', runs = '3'] = process.argv
const phone = device === 'phone'
const browser = await chromium.launch({
  channel: 'chromium',
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
})
const results = []
for (let i = 0; i < +runs; i++) {
  const ctx = await browser.newContext(
    phone
      ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
      : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  )
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Network.enable')
  if (phone) {
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 0.75e6 / 8 })
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  }
  let bytes = 0
  cdp.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength))
  await page.addInitScript(() => {
    window.__long = 0
    new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__long += Math.max(0, e.duration - 50)))).observe({ type: 'longtask', buffered: true })
    const watch = () => {
      const there = !!document.querySelector('.loader-text')
      if (there) window.__seen = true
      if (window.__seen && !there) window.__revealed = performance.now()
      else requestAnimationFrame(watch)
    }
    watch()
  })
  await page.goto(url, { waitUntil: 'commit' })
  await page.waitForFunction(() => window.__revealed, null, { timeout: 90000, polling: 100 })
  const untilReveal = bytes
  const r = await page.evaluate(() => ({
    firstPaint: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0,
    revealed: window.__revealed,
    blocked: window.__long,
  }))
  await page.waitForTimeout(phone ? 1000 : 2000)
  results.push({ ...r, kB: untilReveal / 1000, errors: errors.length })
  if (errors.length) console.log(errors.slice(0, 3))
  await ctx.close()
}
await browser.close()
const median = (k) => Math.round(results.map((r) => r[k]).sort((a, b) => a - b)[Math.floor(results.length / 2)])
console.log(
  device.padEnd(8),
  JSON.stringify(Object.fromEntries(Object.keys(results[0]).map((k) => [k, median(k)]))),
  'revealed:',
  results.map((r) => Math.round(r.revealed)).join(' '),
)
