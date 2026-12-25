import { useEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeElements } from '@react-three/fiber'
import * as THREE from 'three'
import { motion } from '../lib/motion'
import { noiseNormal } from './materials'

/**
 * Specialty-coffee box pouches: matte stock, colour blocking, geometric patterns and metallic
 * foil. Four styles, one per coffee:
 * - zenith:  white top, emerald lower block with a diamond lattice
 * - harbor:  bright blue, big bold name, copper foil band
 * - cocoa:   matte black, copper foil chevron mark and a hatched copper panel
 * - crimson: burgundy with a tribal triangle pattern and a gold foil sunburst
 */
export type BagDesign = 'zenith' | 'harbor' | 'cocoa' | 'crimson'

export interface BagProduct {
  name: string
  origin: string
  roast: 'Light' | 'Medium' | 'Dark'
  notes: string
  /** the bag's main colour (swatch + page glow) */
  color: string
  ink: string
  price: number
  process: string
  altitude: string
  design: BagDesign
}

export const BAGS: BagProduct[] = [
  { name: 'Yirgacheffe', origin: 'Ethiopia', roast: 'Light', notes: 'Jasmine · Bergamot · Peach', color: '#167a5b', ink: '#0f3d2e', price: 18, process: 'Washed', altitude: '1,950 m', design: 'zenith' },
  { name: 'Huila', origin: 'Colombia', roast: 'Medium', notes: 'Red apple · Panela · Cocoa', color: '#2f6db0', ink: '#f4f1ea', price: 16, process: 'Honey', altitude: '1,700 m', design: 'harbor' },
  { name: 'Midnight', origin: 'House Espresso', roast: 'Dark', notes: 'Dark chocolate · Molasses · Smoke', color: '#1b1817', ink: '#e9dcc6', price: 15, process: 'Blend', altitude: '1,400 m', design: 'cocoa' },
  { name: 'Sakura', origin: 'Kenya · Seasonal', roast: 'Light', notes: 'Blackcurrant · Hibiscus · Lime', color: '#7a1d33', ink: '#f1d9dc', price: 21, process: 'Natural', altitude: '2,050 m', design: 'crimson' },
]

/** Colours of the plain parts (top seal, bottom) and the foil, per design. */
const PALETTE: Record<BagDesign, { bg: string; accent: string; top: string; bottom: string }> = {
  zenith: { bg: '#f2f0eb', accent: '#167a5b', top: '#f2f0eb', bottom: '#167a5b' },
  harbor: { bg: '#2f6db0', accent: '#c98a55', top: '#2a62a0', bottom: '#24548c' },
  cocoa: { bg: '#1b1817', accent: '#b8743f', top: '#1b1817', bottom: '#1b1817' },
  crimson: { bg: '#7a1d33', accent: '#d4a64a', top: '#6a1629', bottom: '#5e1426' },
}

/* ------------------------------------------------------------------ */
/*  Painting: every face is drawn twice, colour + a spec map           */
/*  (G = roughness, B = metalness, as three.js reads them)            */
/* ------------------------------------------------------------------ */
const W = 640
const H = 950
const SIDE_W = 256
const MATTE = 'rgb(0,186,0)' // soft-touch matte, roughness ~0.73
const FOIL = 'rgb(0,95,255)' // satin metallic foil, roughness ~0.37: shows its colour from most angles

interface Paint {
  c: CanvasRenderingContext2D
  s: CanvasRenderingContext2D
  w: number
  h: number
}

/** Draws on the colour map in `style`, and marks the same pixels as foil on the spec map. */
function foil(p: Paint, style: string | CanvasGradient, draw: (x: CanvasRenderingContext2D) => void) {
  for (const [x, st] of [
    [p.c, style],
    [p.s, FOIL],
  ] as const) {
    x.save()
    x.fillStyle = st
    x.strokeStyle = st
    draw(x)
    x.restore()
  }
}

/** Printed ink: colour map in `style`, matte on the spec map (so text over foil isn't mirror-dark). */
function ink(p: Paint, style: string, draw: (x: CanvasRenderingContext2D) => void) {
  for (const [x, st] of [
    [p.c, style],
    [p.s, MATTE],
  ] as const) {
    x.save()
    x.fillStyle = st
    x.strokeStyle = st
    draw(x)
    x.restore()
  }
}

function base(p: Paint, fill: string | CanvasGradient) {
  p.c.fillStyle = fill
  p.c.fillRect(0, 0, p.w, p.h)
  p.s.fillStyle = MATTE
  p.s.fillRect(0, 0, p.w, p.h)
  // faint print grain so flat colour reads as paper stock
  for (let i = 0; i < (p.w * p.h) / 120; i++) {
    p.c.fillStyle = `rgba(${Math.random() > 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.04})`
    p.c.fillRect(Math.random() * p.w, Math.random() * p.h, 1 + Math.random() * 2, 1)
  }
}

const vgrad = (x: CanvasRenderingContext2D, h: number, a: string, b: string) => {
  const g = x.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, a)
  g.addColorStop(1, b)
  return g
}

function clipRect(x: CanvasRenderingContext2D, rx: number, ry: number, rw: number, rh: number) {
  x.beginPath()
  x.rect(rx, ry, rw, rh)
  x.clip()
}

/** Diagonal lines in one or both directions across a rectangle. */
function lines(x: CanvasRenderingContext2D, rx: number, ry: number, rw: number, rh: number, step: number, both: boolean) {
  x.save()
  clipRect(x, rx, ry, rw, rh)
  x.beginPath()
  for (let d = -rh; d < rw + rh; d += step) {
    x.moveTo(rx + d, ry)
    x.lineTo(rx + d + rh, ry + rh)
    if (both) {
      x.moveTo(rx + d + rh, ry)
      x.lineTo(rx + d, ry + rh)
    }
  }
  x.stroke()
  x.restore()
}

/** Rows of small triangles and diamonds, like a woven band. */
function tribal(x: CanvasRenderingContext2D, rx: number, ry: number, rw: number, rh: number, size: number) {
  x.save()
  clipRect(x, rx, ry, rw, rh)
  for (let row = 0, y = ry; y < ry + rh; row++, y += size * 1.2) {
    for (let col = 0, cx = rx - (row % 2) * size * 0.5; cx < rx + rw + size; col++, cx += size) {
      x.beginPath()
      if ((row + col) % 3 === 0) {
        x.moveTo(cx, y + size * 0.5)
        x.lineTo(cx + size * 0.5, y)
        x.lineTo(cx + size, y + size * 0.5)
        x.lineTo(cx + size * 0.5, y + size)
      } else if (row % 2 === 0) {
        x.moveTo(cx, y + size)
        x.lineTo(cx + size * 0.5, y + size * 0.15)
        x.lineTo(cx + size, y + size)
      } else {
        x.moveTo(cx, y + size * 0.15)
        x.lineTo(cx + size * 0.5, y + size)
        x.lineTo(cx + size, y + size * 0.15)
      }
      x.closePath()
      x.fill()
    }
  }
  x.restore()
}

const spaced = (t: string) => t.toUpperCase().split('').join(' ')

function roastDots(x: CanvasRenderingContext2D, cx: number, y: number, roast: BagProduct['roast']) {
  const lvl = roast === 'Light' ? 1 : roast === 'Medium' ? 2 : 3
  x.lineWidth = 2.5
  for (let i = 0; i < 3; i++) {
    x.beginPath()
    x.arc(cx - 44 + i * 44, y, 11, 0, Math.PI * 2)
    x.stroke()
    if (i < lvl) x.fill()
  }
}

function footer(p: Paint, style: string, y: number) {
  ink(p, style, (x) => {
    x.font = '600 24px "Inter Tight", sans-serif'
    x.textAlign = 'left'
    x.fillText('WHOLE BEAN', 54, y)
    x.textAlign = 'right'
    x.fillText('250 G', p.w - 54, y)
  })
}

/* ---------------- fronts ---------------- */
function frontZenith(p: Paint, b: BagProduct) {
  const green = PALETTE.zenith.accent
  base(p, PALETTE.zenith.bg)
  const { c } = p
  c.fillStyle = green
  c.fillRect(0, 540, W, H - 540)
  c.strokeStyle = 'rgba(150,225,190,0.32)'
  c.lineWidth = 2
  lines(c, 0, 540, W, H - 540, 76, true)

  // mark: two nested chevrons
  c.strokeStyle = green
  c.lineWidth = 11
  c.lineJoin = 'miter'
  for (const [dy, s] of [
    [0, 1],
    [34, 0.62],
  ]) {
    c.beginPath()
    c.moveTo(320 - 70 * s, 150 + dy)
    c.lineTo(320, 150 + dy + 70 * s)
    c.lineTo(320 + 70 * s, 150 + dy)
    c.stroke()
  }
  c.fillStyle = green
  c.textAlign = 'center'
  c.font = '600 22px "Inter Tight", sans-serif'
  c.fillText(spaced('Velvet Crema'), 320, 92)
  c.fillStyle = b.ink
  c.font = '400 80px "Fraunces", serif'
  c.fillText(b.name, 320, 380)
  c.fillStyle = green
  c.font = '600 22px "Inter Tight", sans-serif'
  c.fillText(spaced(`${b.origin} · ${b.process}`), 320, 428)
  c.fillRect(220, 462, 200, 2)

  // white label on the green
  c.fillStyle = PALETTE.zenith.bg
  c.beginPath()
  c.roundRect(110, 610, 420, 210, 6)
  c.fill()
  c.fillStyle = b.ink
  c.strokeStyle = b.ink
  c.font = '400 23px "Inter Tight", sans-serif'
  c.fillText(b.notes, 320, 668)
  roastDots(c, 320, 718, b.roast)
  c.font = '600 19px "Inter Tight", sans-serif'
  c.fillText(`${b.roast.toUpperCase()} ROAST`, 320, 772)
  footer(p, '#f2f0eb', 905)
}

function frontHarbor(p: Paint, b: BagProduct) {
  const copper = PALETTE.harbor.accent
  base(p, vgrad(p.c, H, '#3678bf', '#23518a'))
  const { c } = p
  // emblem: a diamond filled with fine stripes
  c.save()
  c.translate(320, 200)
  c.rotate(Math.PI / 4)
  c.strokeStyle = '#f4f1ea'
  c.lineWidth = 4
  c.strokeRect(-62, -62, 124, 124)
  c.lineWidth = 3
  lines(c, -48, -48, 96, 96, 14, false)
  c.restore()
  c.fillStyle = '#f4f1ea'
  c.textAlign = 'center'
  c.font = '600 22px "Inter Tight", sans-serif'
  c.fillText(spaced('Velvet Crema'), 320, 92)
  c.font = '800 132px "Inter Tight", sans-serif'
  c.fillText(b.name.toUpperCase(), 320, 455)
  c.font = '600 24px "Inter Tight", sans-serif'
  c.fillText(spaced(`${b.origin} · ${b.process}`), 320, 505)

  // copper foil band, two fine rules under it; the details print on the blue, where they stay legible
  foil(p, copper, (x) => {
    x.fillRect(0, 590, W, 96)
    x.fillRect(54, 708, W - 108, 3)
    x.fillRect(54, 718, W - 108, 3)
  })
  c.fillStyle = '#f4f1ea'
  c.strokeStyle = '#f4f1ea'
  c.font = '700 22px "Inter Tight", sans-serif'
  c.textAlign = 'left'
  c.fillText(`${b.roast.toUpperCase()} ROAST`, 54, 762)
  c.textAlign = 'right'
  c.fillText(b.altitude.toUpperCase(), W - 54, 762)
  c.textAlign = 'center'
  c.font = '400 23px "Inter Tight", sans-serif'
  c.fillText(b.notes, 320, 812)
  roastDots(c, 320, 852, b.roast)
  footer(p, '#f4f1ea', 905)
}

function frontCocoa(p: Paint, b: BagProduct) {
  const copper = PALETTE.cocoa.accent
  base(p, PALETTE.cocoa.bg)
  const { c } = p
  // copper chevron mark
  foil(p, copper, (x) => {
    for (const dy of [0, 30]) {
      x.beginPath()
      x.moveTo(250, 120 + dy)
      x.lineTo(320, 178 + dy)
      x.lineTo(390, 120 + dy)
      x.lineTo(390, 140 + dy)
      x.lineTo(320, 198 + dy)
      x.lineTo(250, 140 + dy)
      x.closePath()
      x.fill()
    }
    x.font = '600 22px "Inter Tight", sans-serif'
    x.textAlign = 'center'
    x.fillText(spaced('Velvet Crema'), 320, 290)
    x.font = '700 92px "Fraunces", serif'
    x.fillText(b.name.toUpperCase(), 320, 420)
    x.fillRect(240, 448, 160, 3)
  })
  c.fillStyle = b.ink
  c.textAlign = 'center'
  c.font = '500 24px "Inter Tight", sans-serif'
  c.fillText(spaced(b.origin), 320, 494)

  // hatched copper panel, black label on it
  foil(p, copper, (x) => x.fillRect(0, 560, W, H - 560))
  c.strokeStyle = '#7e4a24'
  c.lineWidth = 3
  lines(c, 0, 560, W, H - 560, 22, false)
  ink(p, PALETTE.cocoa.bg, (x) => {
    x.beginPath()
    x.roundRect(140, 630, 360, 200, 4)
    x.fill()
  })
  c.fillStyle = b.ink
  c.font = '400 22px "Inter Tight", sans-serif'
  c.fillText(b.notes, 320, 690)
  foil(p, copper, (x) => {
    roastDots(x, 320, 738, b.roast)
    x.font = '600 19px "Inter Tight", sans-serif'
    x.textAlign = 'center'
    x.fillText(`${b.roast.toUpperCase()} ROAST`, 320, 792)
  })
  // black footer strip so the small print reads in the copper's shade too
  ink(p, PALETTE.cocoa.bg, (x) => x.fillRect(0, 868, W, H - 868))
  footer(p, b.ink, 912)
}

function frontCrimson(p: Paint, b: BagProduct) {
  const gold = PALETTE.crimson.accent
  base(p, vgrad(p.c, H, '#8c2340', '#5c1326'))
  const { c } = p
  c.fillStyle = 'rgba(214,92,120,0.42)'
  tribal(c, 0, 0, W, 120, 40)
  tribal(c, 0, 846, W, 104, 40)
  c.fillStyle = 'rgba(214,92,120,0.12)'
  tribal(c, 0, 120, W, 726, 40)

  // gold foil sunburst
  foil(p, gold, (x) => {
    x.lineWidth = 4
    x.beginPath()
    x.arc(320, 290, 112, 0, Math.PI * 2)
    x.stroke()
    x.lineWidth = 2.2
    x.beginPath()
    for (let i = 0; i < 56; i++) {
      const a = (i / 56) * Math.PI * 2
      x.moveTo(320 + Math.cos(a) * 28, 290 + Math.sin(a) * 28)
      x.lineTo(320 + Math.cos(a) * 100, 290 + Math.sin(a) * 100)
    }
    x.stroke()
    x.beginPath()
    x.arc(320, 290, 16, 0, Math.PI * 2)
    x.fill()
    x.font = '600 22px "Inter Tight", sans-serif'
    x.textAlign = 'center'
    x.fillText(spaced('Velvet Crema'), 320, 152 - 8)
    x.font = 'italic 400 88px "Fraunces", serif'
    x.fillText(b.name, 320, 505)
  })
  c.fillStyle = b.ink
  c.strokeStyle = b.ink
  c.textAlign = 'center'
  c.font = '600 22px "Inter Tight", sans-serif'
  c.fillText(spaced(b.origin), 320, 552)
  c.font = '400 23px "Inter Tight", sans-serif'
  c.fillText(b.notes, 320, 628)
  foil(p, gold, (x) => roastDots(x, 320, 680, b.roast))
  c.font = '600 19px "Inter Tight", sans-serif'
  c.fillText(`${b.roast.toUpperCase()} ROAST · ${b.process.toUpperCase()}`, 320, 734)
  footer(p, b.ink, 810)
}

const FRONT: Record<BagDesign, (p: Paint, b: BagProduct) => void> = {
  zenith: frontZenith,
  harbor: frontHarbor,
  cocoa: frontCocoa,
  crimson: frontCrimson,
}

/* ---------------- sides (gussets): the front's pattern carried round ---------------- */
function drawSide(p: Paint, b: BagProduct) {
  const pal = PALETTE[b.design]
  const { c } = p
  if (b.design === 'zenith') {
    base(p, pal.bg)
    c.fillStyle = pal.accent
    c.fillRect(0, 540, p.w, p.h - 540)
    c.strokeStyle = 'rgba(150,225,190,0.32)'
    c.lineWidth = 2
    lines(c, 0, 540, p.w, p.h - 540, 76, true)
  } else if (b.design === 'harbor') {
    base(p, vgrad(c, p.h, '#3678bf', '#23518a'))
    foil(p, pal.accent, (x) => x.fillRect(0, 590, p.w, 96))
  } else if (b.design === 'cocoa') {
    base(p, pal.bg)
    foil(p, pal.accent, (x) => x.fillRect(0, 560, p.w, p.h - 560))
    c.strokeStyle = '#7e4a24'
    c.lineWidth = 3
    lines(c, 0, 560, p.w, p.h - 560, 22, false)
  } else {
    base(p, vgrad(c, p.h, '#8c2340', '#5c1326'))
    c.fillStyle = 'rgba(214,92,120,0.42)'
    tribal(c, 0, 0, p.w, p.h, 40)
  }
}

/* ---------------- back ---------------- */
function drawBack(p: Paint, b: BagProduct) {
  const pal = PALETTE[b.design]
  const { c } = p
  // same ground as the front, with its band at the bottom
  drawSide(p, b)
  if (b.design === 'zenith' || b.design === 'cocoa') {
    // lift the info panel off the bottom block
    c.fillStyle = pal.bg
    c.fillRect(0, 0, W, 540)
  }
  c.fillStyle = b.ink
  c.textAlign = 'left'
  c.font = 'italic 300 60px "Fraunces", serif'
  c.fillText('Brew notes', 60, 130)
  c.font = '400 24px "Inter Tight", sans-serif'
  const rows = [
    ['Origin', b.origin],
    ['Process', b.process],
    ['Altitude', b.altitude],
    ['Roast', b.roast],
    ['Ratio', '1 : 16'],
    ['Water', '94 °C'],
  ]
  rows.forEach(([k, v], i) => {
    const y = 205 + i * 52
    c.globalAlpha = 0.6
    c.textAlign = 'left'
    c.fillText(k.toUpperCase(), 60, y)
    c.globalAlpha = 1
    c.textAlign = 'right'
    c.fillText(v, W - 60, y)
    c.fillRect(60, y + 18, W - 120, 1)
  })
  // barcode on a white patch, printed (matte) even over foil
  ink(p, '#f7f5f0', (x) => x.fillRect(60, 600, 250, 130))
  ink(p, '#111111', (x) => {
    for (let bx = 76; bx < 294; bx += 4) x.fillRect(bx, 614, Math.random() > 0.5 ? 3 : 1.5, 84)
    x.font = '500 15px "Inter Tight", sans-serif'
    x.textAlign = 'center'
    x.fillText('0 12345 67890 5', 185, 720)
  })
  // the tagline sits on the bottom band: green (zenith), copper foil (harbor, cocoa) or burgundy
  const tagline = { zenith: '#f2f0eb', harbor: '#2a1a10', cocoa: pal.bg, crimson: b.ink }[b.design]
  ink(p, tagline, (x) => {
    x.font = '600 18px "Inter Tight", sans-serif'
    x.textAlign = 'left'
    x.fillText('ROASTED IN', 340, 650)
    x.fillText('SMALL BATCHES', 340, 676)
  })
}

/* ------------------------------------------------------------------ */
/*  Geometry: flat-bottom box pouch                                    */
/* ------------------------------------------------------------------ */
const HW = 0.65 // half width
const HD = 0.27 // half depth (gusset)
const HH = 0.95 // half height

function bagGeometry() {
  const g = new THREE.BoxGeometry(HW * 2, HH * 2, HD * 2, 32, 48, 14)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x0 = p.getX(i)
    const y = p.getY(i)
    const z0 = p.getZ(i)
    const nx = x0 / HW
    const nz = z0 / HD
    const ny = (y + HH) / (HH * 2)
    let x = x0
    let z = z0
    const onSide = Math.abs(nx) > 0.999
    // front and back bulge a little with the beans inside, most in the lower middle
    if (!onSide && Math.abs(nz) > 0.999) z += Math.sign(z0) * 0.045 * (1 - nx * nx) * Math.sin(Math.PI * Math.min(1, ny / 0.85))
    // side gussets fold inward along their centre line, more towards the top
    if (onSide) x = Math.sign(x0) * (HW - 0.1 * THREE.MathUtils.smoothstep(ny, 0.04, 0.78) * (1 - Math.abs(nz)))
    // pinched flat into the heat seal at the top
    if (ny > 0.8) z *= THREE.MathUtils.lerp(1, 0.05, Math.pow((ny - 0.8) / 0.2, 1.3))
    // gentle waist, and soft creases from handling
    x *= 1 - 0.02 * Math.sin(ny * Math.PI)
    const crease = Math.sin(nx * 5.3 + ny * 9.1) * Math.cos(nx * 2.1 - ny * 13.7) * 0.008 + Math.sin(ny * 31 + nx * 3) * 0.003
    if (!onSide) z += Math.sign(z0) * crease * Math.min(1, Math.abs(z) * 8)
    p.setXYZ(i, x, y, z)
  }
  g.computeVertexNormals()
  return g
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */
const FONTS = ['400 40px Fraunces', 'italic 400 40px Fraunces', 'italic 300 40px Fraunces', '700 40px Fraunces', '400 20px "Inter Tight"', '500 20px "Inter Tight"', '600 20px "Inter Tight"', '700 20px "Inter Tight"', '800 40px "Inter Tight"']

function surface(w: number, h: number) {
  const mk = (srgb: boolean) => {
    const cv = document.createElement('canvas')
    cv.width = w
    cv.height = h
    const t = new THREE.CanvasTexture(cv)
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return { t, ctx: cv.getContext('2d')! }
  }
  const color = mk(true)
  const spec = mk(false)
  return { color: color.t, spec: spec.t, paint: { c: color.ctx, s: spec.ctx, w, h } as Paint }
}

type Props = Omit<ThreeElements['group'], 'ref'> & { product: BagProduct; spinKey?: number }

export function CoffeeBag({ product, spinKey = 0, ...props }: Props) {
  const geo = useMemo(bagGeometry, [])
  const tex = useMemo(() => ({ front: surface(W, H), back: surface(W, H), side: surface(SIDE_W, H) }), [])

  useEffect(() => {
    let alive = true
    const redraw = () => {
      if (!alive) return
      FRONT[product.design](tex.front.paint, product)
      drawBack(tex.back.paint, product)
      drawSide(tex.side.paint, product)
      for (const s of [tex.front, tex.back, tex.side]) {
        s.color.needsUpdate = true
        s.spec.needsUpdate = true
      }
    }
    redraw()
    // canvas text needs the exact weights loaded; some aren't used by the page's HTML
    Promise.all(FONTS.map((f) => document.fonts?.load(f))).then(redraw, redraw)
    return () => {
      alive = false
    }
  }, [product, tex])

  const mats = useMemo(() => {
    const crinkle = noiseNormal('crinkle')
    // soft-touch stock: little sheen and a weak specular, so dark inks stay dark instead of greying out
    const stock = { sheen: 0.08, sheenRoughness: 0.8, sheenColor: new THREE.Color('#ffffff'), specularIntensity: 0.55, normalMap: crinkle, normalScale: new THREE.Vector2(0.35, 0.35) }
    const printed = (s: ReturnType<typeof surface>) =>
      new THREE.MeshPhysicalMaterial({ map: s.color, metalnessMap: s.spec, roughnessMap: s.spec, metalness: 1, roughness: 1, ...stock })
    const pal = PALETTE[product.design]
    const side = printed(tex.side)
    return [
      side,
      side,
      new THREE.MeshPhysicalMaterial({ color: pal.top, roughness: 0.7, ...stock }),
      new THREE.MeshPhysicalMaterial({ color: pal.bottom, roughness: 0.75, ...stock }),
      printed(tex.front),
      printed(tex.back),
    ]
  }, [product, tex])

  const spin = useRef({ cur: 0, target: 0 })
  useEffect(() => {
    spin.current.target += Math.PI * 2
  }, [spinKey])

  const inner = useRef<THREE.Group>(null)
  useFrame((state, dt) => {
    const s = spin.current
    s.cur = motion.reduced ? s.target : THREE.MathUtils.damp(s.cur, s.target, 3.2, dt)
    if (inner.current && motion.reduced) inner.current.rotation.y = s.cur
    else if (inner.current) {
      inner.current.rotation.y = s.cur + Math.sin(state.clock.elapsedTime * 0.5) * 0.25
      inner.current.position.y = Math.sin(state.clock.elapsedTime * 1.1) * 0.05
    }
  })

  const pal = PALETTE[product.design]
  return (
    <group {...props}>
      <group ref={inner}>
        <mesh geometry={geo} material={mats} castShadow />
        {/* heat-sealed top: a flat band with crimp ridges */}
        <mesh position={[0, HH + 0.04, 0]} castShadow>
          <boxGeometry args={[HW * 2 * 0.98, 0.09, 0.03]} />
          <meshStandardMaterial color={pal.top} roughness={0.6} />
        </mesh>
        {Array.from({ length: 4 }, (_, i) => (
          <mesh key={i} position={[0, HH + 0.012 + i * 0.02, 0]}>
            <boxGeometry args={[HW * 2 * 0.98, 0.006, 0.034]} />
            <meshStandardMaterial color={pal.top} roughness={0.45} />
          </mesh>
        ))}
        {/* one-way degassing valve: an embossed disc in the bag's own colour, slightly glossier */}
        <group position={[0.4, 0.52, HD + 0.012]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.065, 0.068, 0.012, 32]} />
            <meshStandardMaterial color={pal.top} roughness={0.38} />
          </mesh>
          <mesh position={[0, 0, 0.0065]}>
            <torusGeometry args={[0.03, 0.004, 8, 32]} />
            <meshStandardMaterial color={pal.top} roughness={0.3} />
          </mesh>
        </group>
      </group>
    </group>
  )
}
