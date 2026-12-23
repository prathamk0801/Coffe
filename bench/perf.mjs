/**
 * FPS, draw calls, triangles and load time of every 3D section, on the real GPU.
 *
 *   node bench/perf.mjs <url> [auto|high|low] [desktop|mobile] [cpuSlowdown]
 *
 * Use a production build (npm run build && npm run preview), close other heavy apps, and never
 * run two at once: they would share the GPU. 'mobile' only emulates the screen, not a phone's GPU.
 */
import { chromium } from 'playwright'
const [, , url = 'http://localhost:4173', tier = 'auto', device = 'desktop', thr = '1'] = process.argv
const args = [
  '--use-angle=metal',
  '--enable-gpu',
  '--ignore-gpu-blocklist',
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
  '--enable-precise-memory-info',
]
const b = await chromium.launch({ channel: 'chromium', headless: true, args })
const ctx = await b.newContext(
  device === 'mobile'
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
    : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
)
const page = await ctx.newPage()
const errs = []
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type())) errs.push(m.text().slice(0, 160))
})
page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message.slice(0, 160)))
await page.addInitScript(() => {
  const st = (window.__st = { draws: 0, tris: 0, ctx: 0, long: [], cpu: 0, progs: 0 })
  const P = WebGL2RenderingContext.prototype
  const w = (n, f) => {
    const o = P[n]
    P[n] = function (...a) {
      f(a)
      return o.apply(this, a)
    }
  }
  const T = (m, c) => (m === 4 ? c / 3 : m === 5 || m === 6 ? Math.max(0, c - 2) : 0)
  w('drawArrays', (a) => {
    st.draws++
    st.tris += T(a[0], a[2])
  })
  w('drawElements', (a) => {
    st.draws++
    st.tris += T(a[0], a[1])
  })
  w('drawArraysInstanced', (a) => {
    st.draws++
    st.tris += T(a[0], a[2]) * a[3]
  })
  w('drawElementsInstanced', (a) => {
    st.draws++
    st.tris += T(a[0], a[1]) * a[4]
  })
  w('linkProgram', () => st.progs++)
  const seen = new WeakSet(),
    g = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (t, ...r) {
    const c = g.call(this, t, ...r)
    if (c && /webgl/.test(t) && !seen.has(c)) {
      seen.add(c)
      st.ctx++
    }
    return c
  }
  const raf = window.requestAnimationFrame.bind(window)
  window.__raf = raf
  window.requestAnimationFrame = (cb) =>
    raf((t) => {
      const s = performance.now()
      try {
        cb(t)
      } finally {
        st.cpu += performance.now() - s
      }
    })
  try {
    new PerformanceObserver((l) => l.getEntries().forEach((e) => st.long.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({
      type: 'longtask',
      buffered: true,
    })
  } catch {}
})
if (+thr > 1) {
  const c = await ctx.newCDPSession(page)
  await c.send('Emulation.setCPUThrottlingRate', { rate: +thr })
}
const t0 = Date.now()
await page.goto(url + (tier === 'auto' ? '' : '/?quality=' + tier), { waitUntil: 'load' })
await page.waitForFunction(() => !document.querySelector('.loader-text'), null, { timeout: 45000, polling: 100 })
const ready = Date.now() - t0
await page.waitForTimeout(2500)
const info = await page.evaluate(() => {
  const c = document.createElement('canvas').getContext('webgl2')
  const e = c.getExtension('WEBGL_debug_renderer_info')
  const l = window.__st.long
  return {
    gpu: c.getParameter(e.UNMASKED_RENDERER_WEBGL),
    low: document.documentElement.classList.contains('q-low'),
    contexts: window.__st.ctx - 1,
    programs: window.__st.progs,
    longTasksLoad: l.length,
    longTotalMs: l.reduce((a, x) => a + x[1], 0),
    longest: Math.max(0, ...l.map((x) => x[1])),
    heapMB: Math.round(performance.memory.usedJSHeapSize / 1e6),
  }
})
console.log(tier, device, 'readyMs', ready, JSON.stringify(info))
const sample = (ms) =>
  page.evaluate(
    (ms) =>
      new Promise((res) => {
        const s = window.__st,
          a = { ...s },
          d = []
        let l = performance.now()
        const t0 = l
        const f = () => {
          const n = performance.now()
          d.push(n - l)
          l = n
          if (n - t0 < ms) window.__raf(f)
          else {
            const N = d.length
            d.sort((x, y) => x - y)
            res({
              fps: +((1000 * N) / (n - t0)).toFixed(1),
              p95: +d[Math.floor(N * 0.95)].toFixed(1),
              max: +d[N - 1].toFixed(0),
              cpuMs: +((s.cpu - a.cpu) / N).toFixed(2),
              draws: Math.round((s.draws - a.draws) / N),
              kTris: Math.round((s.tris - a.tris) / N / 1000),
            })
          }
        }
        window.__raf(f)
      }),
    ms,
  )
const secs = [
  ['top', 0.0],
  ['pour', 0.5],
  ['menu', null],
  ['build', null],
  ['machine', null],
  ['shop', null],
  ['mood', null],
]
for (const [id, f] of secs) {
  await page.evaluate(
    ([id, f]) => {
      const e = document.getElementById(id)
      const r = e.getBoundingClientRect()
      const top = r.top + scrollY
      let y
      if (f !== null) y = top + (r.height - innerHeight) * f
      else {
        const c = e.querySelector('canvas').getBoundingClientRect()
        y = c.top + scrollY + c.height / 2 - innerHeight / 2
      }
      window.scrollTo({ top: y, behavior: 'instant' })
    },
    [id, f],
  )
  await page.waitForTimeout(1300)
  const r = await sample(2500)
  const cv = await page.evaluate(() =>
    [...document.querySelectorAll('canvas')]
      .filter((c) => {
        const r = c.getBoundingClientRect()
        return r.bottom > 0 && r.top < innerHeight
      })
      .map((c) => c.width + 'x' + c.height)
      .join(' '),
  )
  console.log(id.padEnd(8), JSON.stringify(r), cv)
}
if (device === 'desktop') {
  // real wheel scroll through page
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await page.waitForTimeout(800)
  await page.evaluate(() => (window.__st.long.length = 0))
  const p = sample(9000)
  {
    await page.mouse.move(700, 450)
    const h = await page.evaluate(() => document.body.scrollHeight)
    for (let i = 0; i < 80; i++) {
      await page.mouse.wheel(0, h / 72)
      await page.waitForTimeout(95)
    }
  }
  console.log('scroll  ', JSON.stringify(await p), 'longtasks', JSON.stringify(await page.evaluate(() => window.__st.long.slice(0, 12))))
}
console.log(
  'low at end:',
  await page.evaluate(() => document.documentElement.classList.contains('q-low')),
  'errors:',
  JSON.stringify([...new Set(errs)].slice(0, 8)),
)
await b.close()
