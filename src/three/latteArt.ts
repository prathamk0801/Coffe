import type { Art } from '../lib/drinks'

export interface TopSpec {
  art: Art
  progress: number // 0..1 how much of the pour is drawn
  base: string // top-layer colour when no art
  foam?: string // crema colour around the art
  dust?: boolean
  drizzle?: string | null
}

/*
 * The drink's surface, painted on a square canvas mapped onto the liquid disc.
 * Canvas top = far side of the cup, bottom = near side (towards the camera at rest).
 *
 * Modelled on real pours: a satin caramel crema that darkens to a thin ring at the
 * wall, milk shapes with a soft golden halo where they fold into the crema, and the
 * fine brown ripple lines a barista's wiggle leaves inside the white.
 */

const S = 512
const C = S / 2
const MILK_HI = '#fffaf2'
const MILK_LO = '#f1e4cf'
const clamp = (v: number) => Math.min(1, Math.max(0, v))
const range = (v: number, a: number, b: number) => clamp((v - a) / (b - a))
const eo = (t: number) => 1 - Math.pow(1 - t, 3)

function rand(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
/** mix a hex colour towards white (k > 0) or black (k < 0) */
function shade(hex: string, k: number, alpha = 1) {
  const [r, g, b] = rgb(hex)
  const t = k > 0 ? 255 : 0
  const a = Math.abs(k)
  const m = (v: number) => Math.round(v + (t - v) * a)
  return `rgba(${m(r)},${m(g)},${m(b)},${alpha})`
}

/**
 * The crema and the cocoa dust are seeded, so they are identical on every frame of a pour.
 * Painting them takes ~1,400 fills each: do it once per colour, then just copy the result.
 */
const layers = new Map<string, HTMLCanvasElement>()
function layer(key: string, paint: (ctx: CanvasRenderingContext2D) => void) {
  let c = layers.get(key)
  if (!c) {
    c = document.createElement('canvas')
    c.width = c.height = S
    paint(c.getContext('2d')!)
    layers.set(key, c)
  }
  return c
}

export function drawTop(ctx: CanvasRenderingContext2D, spec: TopSpec) {
  const { art, progress: p } = spec
  ctx.save()
  ctx.clearRect(0, 0, S, S)

  if (art === 'none') {
    ctx.fillStyle = spec.base
    ctx.fillRect(0, 0, S, S)
    const g = ctx.createRadialGradient(C, C, 40, C, C, C)
    g.addColorStop(0, 'rgba(255,255,255,0.08)')
    g.addColorStop(1, 'rgba(0,0,0,0.25)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, S, S)
  } else {
    const crema = spec.foam ?? '#9a5a2c'
    ctx.drawImage(
      layer(`crema-${crema}`, (c) => drawCrema(c, crema)),
      0,
      0,
    )
    const art2: Art2 = { ctx, crema }
    if (art === 'heart') drawHeartArt(art2, p)
    else if (art === 'leaf') drawRosetta(art2, p)
    else drawTulip(art2, p)
  }

  if (spec.dust) ctx.drawImage(layer('dust', drawDust), 0, 0)

  if (spec.drizzle) {
    ctx.strokeStyle = spec.drizzle
    ctx.globalAlpha = 0.9
    ctx.lineWidth = 9
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    const n = 7
    for (let i = 0; i <= n; i++) {
      const y = 80 + (i / n) * 352
      const x = i % 2 === 0 ? 110 : 402
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.arc(C, C, 170, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  ctx.restore()
}

/** Cocoa: heavier towards the rim, as if shaken over a stencil edge. */
function drawDust(ctx: CanvasRenderingContext2D) {
  const r = rand(42)
  for (let i = 0; i < 1400; i++) {
    const a = r() * Math.PI * 2
    const d = Math.pow(r(), 0.35) * S * 0.49
    ctx.fillStyle = `rgba(62,26,10,${0.12 + r() * 0.4})`
    ctx.beginPath()
    ctx.arc(C + Math.cos(a) * d, C + Math.sin(a) * d, r() * 2 + 0.4, 0, Math.PI * 2)
    ctx.fill()
  }
}

/* ------------------------------------------------------------------ */
/*  Crema                                                              */
/* ------------------------------------------------------------------ */
function drawCrema(ctx: CanvasRenderingContext2D, crema: string) {
  const g = ctx.createRadialGradient(C, C + 14, 10, C, C, C)
  g.addColorStop(0, shade(crema, 0.3))
  g.addColorStop(0.45, shade(crema, 0.12))
  g.addColorStop(0.78, crema)
  g.addColorStop(0.9, shade(crema, -0.22))
  g.addColorStop(0.965, shade(crema, -0.45))
  g.addColorStop(1, shade(crema, -0.6))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, S, S)

  // tiger mottling: soft light and dark flecks
  const r = rand(7)
  for (let i = 0; i < 900; i++) {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r()) * C
    const light = r() < 0.55
    ctx.fillStyle = light ? shade(crema, 0.35, 0.05 + r() * 0.05) : shade(crema, -0.4, 0.05 + r() * 0.06)
    ctx.beginPath()
    ctx.ellipse(C + Math.cos(a) * d, C + Math.sin(a) * d, 2 + r() * 6, 1 + r() * 3, a, 0, Math.PI * 2)
    ctx.fill()
  }
  // micro-bubbles gathered along the wall
  for (let i = 0; i < 500; i++) {
    const a = r() * Math.PI * 2
    const d = C * (0.86 + r() * 0.13)
    ctx.fillStyle = r() < 0.5 ? 'rgba(255,236,214,0.12)' : shade(crema, -0.55, 0.22)
    ctx.beginPath()
    ctx.arc(C + Math.cos(a) * d, C + Math.sin(a) * d, 0.6 + r() * 1.6, 0, Math.PI * 2)
    ctx.fill()
  }
}

/* ------------------------------------------------------------------ */
/*  Milk helpers                                                       */
/* ------------------------------------------------------------------ */
interface Art2 {
  ctx: CanvasRenderingContext2D
  crema: string
}

/** Fill the current path with milk, haloed in light crema where it meets the coffee. */
function fillMilk({ ctx, crema }: Art2, halo = 16) {
  const g = ctx.createRadialGradient(C, C + 30, 20, C, C, C * 0.95)
  g.addColorStop(0, MILK_HI)
  g.addColorStop(1, MILK_LO)
  ctx.save()
  ctx.shadowColor = shade(crema, 0.55, 0.95)
  ctx.shadowBlur = halo
  ctx.fillStyle = g
  ctx.fill()
  ctx.restore()
}

/** Crema showing through the milk: the brown ripple lines and gaps. */
function cremaInk({ ctx, crema }: Art2, soft = 3) {
  ctx.shadowColor = shade(crema, 0.15, 0.8)
  ctx.shadowBlur = soft
  ctx.strokeStyle = shade(crema, 0.08)
  ctx.fillStyle = shade(crema, 0.1)
}

/** Parametric heart: lobes towards the far side (up), point towards the near side (down). */
function heartPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, k: number, morph = 1, wobble = 0, seed = 0) {
  ctx.beginPath()
  for (let i = 0; i <= 140; i++) {
    const t = (i / 140) * Math.PI * 2
    const hx = 16 * Math.pow(Math.sin(t), 3)
    const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))
    // a round blob grows first and pinches into the heart as the pitcher lifts
    const cxp = 14 * Math.sin(t)
    const cyp = -14 * Math.cos(t)
    const w = 1 + wobble * Math.sin(t * 9 + seed)
    const x = cx + (cxp + (hx - cxp) * morph) * k * w
    const y = cy + (cyp + (hy - cyp) * morph) * k * w
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
}

/** U-shaped ripple: lower half of an ellipse plus a little up the sides, with a pour wobble. */
function ripplePath(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, open: number, seed: number) {
  ctx.beginPath()
  const a0 = -open
  const a1 = Math.PI + open
  for (let i = 0; i <= 80; i++) {
    const a = a0 + (i / 80) * (a1 - a0)
    const w = 1 + 0.006 * Math.sin(a * 9 + seed) + 0.003 * Math.sin(a * 21 + seed * 2)
    const x = cx + Math.cos(a) * rx * w
    const y = cy + Math.sin(a) * ry * w
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
}

/**
 * One rosetta leaf around the origin: a chevron-shaped band whose middle the
 * pull-through dragged towards the near side, tips curling up and out.
 */
function leafPath(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.beginPath()
  ctx.moveTo(-w, -h * 0.9)
  ctx.quadraticCurveTo(-w * 0.55, h * 1.15, 0, h)
  ctx.quadraticCurveTo(w * 0.55, h * 1.15, w, -h * 0.9)
  ctx.quadraticCurveTo(w * 0.5, h * 0.05, 0, h * 0.05)
  ctx.quadraticCurveTo(-w * 0.5, h * 0.05, -w, -h * 0.9)
  ctx.closePath()
}

/** Thin tapering pull-through line from (x0,y0) to (x1,y1), bending through (mx,my). */
function pullThrough(a: Art2, x0: number, y0: number, mx: number, my: number, x1: number, y1: number, w0: number, w1: number, t: number) {
  const { ctx } = a
  if (t <= 0) return
  ctx.save()
  cremaInk(a, 2)
  const N = 40
  const pts: [number, number][] = []
  for (let i = 0; i <= N; i++) {
    const s = (i / N) * t
    const x = (1 - s) * (1 - s) * x0 + 2 * (1 - s) * s * mx + s * s * x1
    const y = (1 - s) * (1 - s) * y0 + 2 * (1 - s) * s * my + s * s * y1
    pts.push([x, y])
  }
  ctx.lineCap = 'round'
  for (let i = 0; i < N; i++) {
    const s = i / N
    ctx.lineWidth = w0 + (w1 - w0) * s
    ctx.beginPath()
    ctx.moveTo(...pts[i])
    ctx.lineTo(...pts[i + 1])
    ctx.stroke()
  }
  ctx.restore()
}

/* ------------------------------------------------------------------ */
/*  Layered heart                                                      */
/* ------------------------------------------------------------------ */
function drawHeartArt(a: Art2, p: number) {
  const { ctx } = a
  const grow = eo(range(p, 0, 0.55))
  const morph = eo(range(p, 0.45, 0.9))
  if (grow < 0.01) return
  const cx = C
  const cy = C + 6
  const k = 10.2 * (0.35 + 0.65 * grow)

  heartPath(ctx, cx, cy, k, morph, 0.006, 1)
  fillMilk(a)

  // ripple rings bunched towards the point, where the milk was pushed through
  ctx.save()
  cremaInk(a)
  const rings = [0.86, 0.73, 0.6, 0.48]
  rings.forEach((s, i) => {
    const show = range(p, 0.15 + i * 0.1, 0.4 + i * 0.1)
    if (show <= 0) return
    ctx.globalAlpha = show
    ctx.lineWidth = 5.5 - i * 0.7
    heartPath(ctx, cx, cy - (1 - s) * k * 7, k * s, morph, 0.01, i * 2.1)
    ctx.stroke()
  })
  ctx.restore()

  // the stroke the pitcher draws through the middle on its way out
  pullThrough(a, cx, cy - k * 9.5, cx + 2, cy, cx, cy + k * 15.5, 4.5, 1.2, eo(range(p, 0.82, 1)))
}

/* ------------------------------------------------------------------ */
/*  Winged rosetta (wing tulip)                                        */
/* ------------------------------------------------------------------ */
function drawRosetta(a: Art2, p: number) {
  const { ctx } = a
  const cx = C
  const cy = C + 14

  // 1. the wing: a wide milk base whose ripples wrap the near side
  const wing = eo(range(p, 0, 0.42))
  if (wing > 0.01) {
    ctx.save()
    ctx.translate(cx, cy + 40)
    ctx.scale(wing, wing)
    ctx.translate(-cx, -(cy + 40))
    // the open throat between the wings (where the leaves sit) is left as bare crema:
    // clip it out so the milk's halo wraps its edges too
    ctx.beginPath()
    ctx.rect(-S, -S, S * 3, S * 3)
    ctx.moveTo(cx - 168, cy - 190)
    ctx.bezierCurveTo(cx - 150, cy + 20, cx - 92, cy + 108, cx, cy + 114)
    ctx.bezierCurveTo(cx + 92, cy + 108, cx + 150, cy + 20, cx + 168, cy - 190)
    ctx.closePath()
    ctx.clip('evenodd')
    ctx.beginPath()
    ctx.ellipse(cx, cy, 188, 170, 0, 0, Math.PI * 2)
    fillMilk(a, 18)

    // ripples, kept inside the milk
    ctx.beginPath()
    ctx.ellipse(cx, cy, 188, 170, 0, 0, Math.PI * 2)
    ctx.clip()
    cremaInk(a)
    const RINGS = 9
    for (let i = 0; i < RINGS; i++) {
      const s = 1 - (i + 1) * 0.05
      ctx.lineWidth = 4.2 - i * 0.22
      // one shared wiggle phase: the ripples of a real pour run parallel
      ripplePath(ctx, cx, cy - i * 3, 188 * s, 170 * s - i * 2.5, 0.5, 0.8)
      ctx.stroke()
    }
    ctx.restore()
  }

  // 2. feathered leaves up a slightly curving stem, smaller towards the far side
  const N = 8
  const stemX = (y: number) => cx + 14 * Math.sin((cy + 90 - y) / 110)
  for (let i = 0; i < N; i++) {
    const t = eo(range(p, 0.3 + i * 0.06, 0.46 + i * 0.06))
    if (t <= 0) continue
    const y = cy + 78 - i * 27
    const x = stemX(y)
    const w = (94 - i * 7.5) * t
    const h = (24 - i * 1.2) * t
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(-0.07 * i + 0.05)
    leafPath(ctx, w, h)
    fillMilk(a, 7)
    ctx.restore()
  }

  // 3. two little hearts to finish, at the far end
  const hearts: [number, number][] = [
    [cy - 146, 2.1],
    [cy - 176, 1.45],
  ]
  hearts.forEach(([y, k], i) => {
    const t = eo(range(p, 0.74 + i * 0.06, 0.88 + i * 0.06))
    if (t <= 0) return
    heartPath(ctx, stemX(y) + 4, y, k * t, 1)
    fillMilk(a, 8)
  })

  // 4. pull-through from the near edge of the wing up into the last heart
  pullThrough(a, stemX(cy + 104), cy + 104, stemX(cy - 40) - 6, cy - 40, stemX(cy - 170) + 4, cy - 170, 3.2, 1.3, eo(range(p, 0.86, 1)))
}

/* ------------------------------------------------------------------ */
/*  Stacked tulip                                                      */
/* ------------------------------------------------------------------ */
function drawTulip(a: Art2, p: number) {
  const { ctx } = a
  const cx = C
  const blobs = [
    { y: 336, r: 112 },
    { y: 250, r: 90 },
    { y: 176, r: 70 },
    { y: 118, r: 50 },
  ]
  blobs.forEach((b, i) => {
    const t = eo(range(p, i * 0.2, i * 0.2 + 0.3))
    if (t <= 0) return
    ctx.beginPath()
    ctx.ellipse(cx, b.y, b.r * t, b.r * 0.7 * t, 0, 0, Math.PI * 2)
    fillMilk(a, 14)
    ctx.save()
    cremaInk(a)
    // one ripple line inside each layer
    ctx.lineWidth = 4 - i * 0.6
    ripplePath(ctx, cx, b.y - b.r * 0.05 * t, b.r * 0.8 * t, b.r * 0.52 * t, 0.3, i * 1.9)
    ctx.stroke()
    // the next layer pushes in and leaves a crema crescent above this one
    if (i < blobs.length - 1) {
      ctx.beginPath()
      ctx.ellipse(cx, b.y - b.r * 0.6 * t, b.r * 0.78 * t, b.r * 0.4 * t, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  })
  pullThrough(a, cx, 94, cx + 3, 250, cx, 428, 1.5, 4.5, eo(range(p, 0.82, 1)))
}

export const TOP_SIZE = S
