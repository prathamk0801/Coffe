/**
 * Repeatable screenshots of every 3D scene, and a pixel diff between two builds.
 *
 *   node bench/visual.mjs shoot <url> <outDir> [high|low] [only names containing this]
 *   node bench/visual.mjs diff  <dirA> <dirB> <diffDir>
 *
 * The page runs on a fake clock that only moves when this script steps it, and Math.random is
 * seeded, so two runs of the same build give (nearly) the same pixels.
 */
import { chromium } from 'playwright'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'
import fs from 'node:fs'
import path from 'node:path'

const [cmd, a, b, c, only] = process.argv.slice(2)
if (cmd === 'shoot') await shoot(a, b, c ?? 'high')
else if (cmd === 'diff') diff(a, b, c)
else console.log('usage: visual.mjs shoot <url> <outDir> [high|low] | diff <dirA> <dirB> <diffDir>')

async function shoot(url, out, tier) {
  fs.mkdirSync(out, { recursive: true })
  const browser = await chromium.launch({
    channel: 'chromium',
    headless: true,
    args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding'],
  })
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    // fake clock
    const T = (window.__t = { now: 0, queue: new Map(), id: 0, scenes: [] })
    const realRaf = window.requestAnimationFrame.bind(window)
    performance.now = () => T.now
    const base = new Date('2026-01-05T10:00:00').getTime()
    const RealDate = Date
    window.Date = class extends RealDate {
      constructor(...args) {
        super(...(args.length ? args : [base + T.now]))
      }
      static now() {
        return base + T.now
      }
    }
    window.requestAnimationFrame = (cb) => (T.queue.set(++T.id, cb), T.id)
    window.cancelAnimationFrame = (id) => T.queue.delete(id)
    window.__step = (frames, dt = 1000 / 30) =>
      new Promise((done) => {
        const tick = () => {
          if (frames-- <= 0) return done()
          T.now += dt
          const q = [...T.queue.values()]
          T.queue.clear()
          for (const cb of q) cb(T.now)
          realRaf(tick)
        }
        realRaf(tick)
      })
    // Seeded per call site, so extra or missing calls elsewhere don't shift the sequence, and
    // restarted for every task, because React re-runs a suspended render an unknown number of
    // times. three's UUIDs must stay unique, so that one call site keeps the real thing.
    const realRandom = Math.random
    const sites = new Map()
    const isUuid = new Map()
    const files = new Map()
    const checkUuid = (site) => {
      const [, url, line, col] = site.match(/(https?:[^\s)]+?):(\d+):(\d+)/) ?? []
      if (!url) return false
      if (!files.has(url)) {
        const x = new XMLHttpRequest()
        x.open('GET', url, false)
        x.send()
        files.set(url, x.responseText.split('\n'))
      }
      return /4294967295|0xffffffff/.test((files.get(url)[line - 1] ?? '').slice(col - 1, +col + 35))
    }
    Math.random = () => {
      const site = new Error().stack.split('\n')[2] ?? ''
      if (!isUuid.has(site)) isUuid.set(site, checkUuid(site))
      if (isUuid.get(site)) return realRandom()
      if (!sites.size) queueMicrotask(() => sites.clear())
      const s = ((sites.get(site) ?? 12345) * 16807) % 2147483647
      sites.set(site, s)
      return (s - 1) / 2147483646
    }
    // three.js announces every scene here; R3F hangs its store on the scene
    window.__THREE_DEVTOOLS__ = new EventTarget()
    window.__THREE_DEVTOOLS__.addEventListener('observe', (e) => e.detail.isScene && T.scenes.push(e.detail))
  })
  await page.goto(`${url}/?quality=${tier}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(5000) // real time: assets decode and shaders compile while the clock stands still
  const step = (n, dt) => page.evaluate(([n, dt]) => window.__step(n, dt), [n, dt])
  for (let i = 0; i < 12 && (await page.$('.loader-text')); i++) {
    await step(20)
    await page.waitForTimeout(150)
  }

  const shot = async (name, id, at) => {
    if (only && !name.includes(only)) return
    await page.evaluate(
      ([id, at]) => {
        const el = document.getElementById(id)
        const r = el.getBoundingClientRect()
        const cv = el.querySelector('canvas').getBoundingClientRect()
        const y = at === undefined ? cv.top + scrollY + cv.height / 2 - innerHeight / 2 : r.top + scrollY + (r.height - innerHeight) * at
        window.scrollTo({ top: y, behavior: 'instant' })
      },
      [id, at],
    )
    await page.waitForTimeout(250)
    await step(80, 50) // 4 s: pour, fills and tweens settle
    // The hero cup turns at 0.12 rad/s from the moment its canvas starts, so its angle depends on
    // the loading time. Find that group by its speed and put it at a fixed angle.
    if (id === 'top') {
      await page.evaluate(() => {
        window.__t.turning = []
        for (const s of window.__t.scenes) s.traverse((o) => window.__t.turning.push([o, o.rotation.y]))
      })
      await step(5, 50)
      await page.evaluate(() => {
        for (const [o, y] of window.__t.turning) if (Math.abs(o.rotation.y - y - 0.03) < 1e-4) o.rotation.y = 0.6
      })
    }
    // same clock in every build, whatever happened while loading
    await page.evaluate(() => {
      for (const s of window.__t.scenes) {
        const st = s.__r3f?.root?.getState?.()
        if (!st || st.frameloop === 'never') continue
        st.clock.elapsedTime = 10
      }
    })
    await step(3, 0)
    const box = await page.evaluate((id) => {
      const r = document.getElementById(id).querySelector('canvas').getBoundingClientRect()
      const x = Math.max(0, r.left),
        y = Math.max(0, r.top)
      return { x, y, width: Math.min(innerWidth, r.right) - x, height: Math.min(innerHeight, r.bottom) - y }
    }, id)
    await page.screenshot({ path: path.join(out, `${tier}-${name}.png`), clip: box, animations: 'disabled' })
  }
  const click = (sel) =>
    page
      .locator(sel)
      .first()
      .evaluate((el) => el.click())

  await shot('hero', 'top', 0)
  await shot('hero-drop', 'top', 0.6)
  await shot('pour', 'pour', 0.5)
  await shot('menu-latte', 'menu')
  await click('#menu button:has-text("Cold Brew")')
  await shot('menu-coldbrew', 'menu')
  await click('#menu button:has-text("Mocha")')
  await click('#menu button:has-text("Cross-section")')
  await shot('menu-cutaway', 'menu')
  await shot('builder', 'build')
  await shot('machine', 'machine')
  await shot('shop', 'shop')
  await shot('mood-rainy', 'mood')
  for (const w of ['Sunny', 'Cloudy', 'Night']) {
    await click(`#mood button:has-text("${w}")`)
    await shot(`mood-${w.toLowerCase()}`, 'mood')
  }
  if (errors.length) console.log('page errors:', errors)
  await browser.close()
}

function diff(dirA, dirB, out) {
  fs.mkdirSync(out, { recursive: true })
  for (const f of fs.readdirSync(dirA).filter((f) => f.endsWith('.png'))) {
    if (!fs.existsSync(path.join(dirB, f))) continue
    const [x, y] = [dirA, dirB].map((d) => PNG.sync.read(fs.readFileSync(path.join(d, f))))
    if (x.width !== y.width || x.height !== y.height) {
      console.log(f.padEnd(24), 'SIZE DIFFERS', x.width, x.height, y.width, y.height)
      continue
    }
    const d = new PNG({ width: x.width, height: x.height })
    const n = pixelmatch(x.data, y.data, d.data, x.width, x.height, { threshold: 0.06 })
    let sum = 0
    for (let i = 0; i < x.data.length; i++) sum += Math.abs(x.data[i] - y.data[i])
    fs.writeFileSync(path.join(out, f), PNG.sync.write(d))
    console.log(
      f.padEnd(24),
      ((100 * n) / (x.width * x.height)).toFixed(3).padStart(7) + '% pixels',
      ' mean diff',
      (sum / x.data.length).toFixed(3),
      '/255',
    )
  }
}
