import * as THREE from 'three'

/* Printed parts of the machine, drawn on canvases: gauge, badge, knob caps, keypad, tray grate. */
function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

export function gaugeTexture(max: number, label: string, sweet: [number, number]) {
  return canvasTex(256, 256, (x) => {
    const g = x.createRadialGradient(128, 110, 10, 128, 128, 128)
    g.addColorStop(0, '#fbf8f2')
    g.addColorStop(1, '#e9e2d6')
    x.fillStyle = g
    x.beginPath()
    x.arc(128, 128, 128, 0, Math.PI * 2)
    x.fill()
    const ang = (v: number) => Math.PI * 0.75 + (v / max) * Math.PI * 1.5
    x.strokeStyle = '#c4532a'
    x.lineWidth = 9
    x.beginPath()
    x.arc(128, 128, 104, ang(sweet[0]), ang(sweet[1]))
    x.stroke()
    x.strokeStyle = '#2a1a10'
    x.fillStyle = '#2a1a10'
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    const steps = max * 2
    for (let i = 0; i <= steps; i++) {
      const a = ang(i / 2)
      const major = i % 2 === 0
      x.lineWidth = major ? 4 : 2
      x.beginPath()
      x.moveTo(128 + Math.cos(a) * (major ? 96 : 104), 128 + Math.sin(a) * (major ? 96 : 104))
      x.lineTo(128 + Math.cos(a) * 114, 128 + Math.sin(a) * 114)
      x.stroke()
      const every = max > 4 ? 4 : 1
      if (major && (i / 2) % every === 0) {
        x.font = '600 22px "Inter Tight", sans-serif'
        x.fillText(String(i / 2), 128 + Math.cos(a) * 74, 128 + Math.sin(a) * 74)
      }
    }
    x.font = '600 15px "Inter Tight", sans-serif'
    x.fillText(label, 128, 186)
    x.font = 'italic 300 15px Fraunces, serif'
    x.fillText('bar', 128, 160)
  })
}

export function badgeTexture() {
  return canvasTex(512, 96, (x) => {
    x.fillStyle = '#e9dcc6'
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.font = '400 46px Fraunces, serif'
    x.fillText('Velvet', 196, 48)
    x.font = 'italic 300 46px Fraunces, serif'
    x.fillText('Crema', 336, 50)
  })
}

/** White knob cap with its function printed on it. */
export function knobLabel(lines: string[]) {
  return canvasTex(128, 128, (x) => {
    x.fillStyle = '#f2efe9'
    x.beginPath()
    x.arc(64, 64, 64, 0, Math.PI * 2)
    x.fill()
    x.fillStyle = '#1a1614'
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.font = '700 19px "Inter Tight", sans-serif'
    lines.forEach((l, i) => x.fillText(l, 64, 64 + (i - (lines.length - 1) / 2) * 22))
  })
}

/** Volumetric keypad: five pale buttons with cup glyphs on a black membrane. */
export function keypadTexture() {
  return canvasTex(512, 128, (x) => {
    x.fillStyle = '#121010'
    x.fillRect(0, 0, 512, 128)
    const glyph = (cx: number, cups: number, big: boolean) => {
      const w = big ? 16 : 11
      const h = big ? 20 : 14
      for (let i = 0; i < cups; i++) {
        const ox = cx + (i - (cups - 1) / 2) * (w + 6) - w / 2
        x.fillRect(ox, 64 - h / 2 + 4, w, h)
        x.fillRect(ox + w, 64 - h / 2 + 8, 4, 3)
      }
    }
    for (let i = 0; i < 5; i++) {
      const cx = 56 + i * 100
      x.fillStyle = '#dcd8d1'
      x.beginPath()
      x.roundRect(cx - 40, 24, 80, 80, 10)
      x.fill()
      x.fillStyle = '#2a2420'
      if (i < 4) glyph(cx, i % 2 === 0 ? 1 : 2, i >= 2)
      else x.fillRect(cx - 18, 60, 36, 8)
    }
  })
}

/** Punched drip-tray grate: staggered slots, used as an alpha cut-out on the steel. */
export function grateAlpha() {
  return canvasTex(
    1024,
    438,
    (x) => {
      x.fillStyle = '#fff'
      x.fillRect(0, 0, 1024, 438)
      x.fillStyle = '#000'
      const rows = 15
      const cols = 36
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const cx = (c + 0.5 + (r % 2) * 0.5) * (1024 / cols)
          const cy = (r + 0.5) * (438 / rows)
          x.beginPath()
          x.roundRect(cx - 9, cy - 4.5, 18, 9, 4.5)
          x.fill()
        }
    },
    false,
  )
}
