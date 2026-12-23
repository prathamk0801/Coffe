import * as THREE from 'three'

/* ------------------------------------------------------------------ */
/*  Procedural textures (generated once, cached)                       */
/* ------------------------------------------------------------------ */
const texCache = new Map<string, THREE.Texture>()
const matCache = new Map<string, THREE.Material>()

function cached<T extends THREE.Texture>(key: string, make: () => T): T {
  if (!texCache.has(key)) texCache.set(key, make())
  return texCache.get(key) as T
}

/** Seeded RNG */
export function rng(seed: number) {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

/** Tileable value-noise fbm in [0,1] over an n×n grid. */
function tileNoise(n: number, period: number, octaves: number, seed: number) {
  const r = rng(seed)
  const lattices: Float32Array[] = []
  for (let o = 0; o < octaves; o++) {
    const p = period << o
    const l = new Float32Array(p * p)
    for (let i = 0; i < l.length; i++) l[i] = r()
    lattices.push(l)
  }
  const out = new Float32Array(n * n)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let v = 0
      let amp = 0.5
      let tot = 0
      for (let o = 0; o < octaves; o++) {
        const p = period << o
        const fx = (x / n) * p
        const fy = (y / n) * p
        const ix = Math.floor(fx)
        const iy = Math.floor(fy)
        const tx = fx - ix
        const ty = fy - iy
        const sx = tx * tx * (3 - 2 * tx)
        const sy = ty * ty * (3 - 2 * ty)
        const L = lattices[o]
        const g = (a: number, b: number) => L[((b % p) + p) % p * p + (((a % p) + p) % p)]
        const a = g(ix, iy) + (g(ix + 1, iy) - g(ix, iy)) * sx
        const b = g(ix, iy + 1) + (g(ix + 1, iy + 1) - g(ix, iy + 1)) * sx
        v += (a + (b - a) * sy) * amp
        tot += amp
        amp *= 0.5
      }
      out[y * n + x] = v / tot
    }
  return out
}

function heightToNormal(h: Float32Array, n: number, strength: number) {
  const c = document.createElement('canvas')
  c.width = c.height = n
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(n, n)
  const at = (x: number, y: number) => h[((y + n) % n) * n + ((x + n) % n)]
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength
      const len = Math.hypot(dx, dy, 1)
      const i = (y * n + x) * 4
      img.data[i] = ((-dx / len) * 0.5 + 0.5) * 255
      img.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255
      img.data[i + 2] = (1 / len) * 0.5 * 255 + 127
      img.data[i + 3] = 255
    }
  ctx.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** Fine, tileable "orange peel" / micro surface normal map. */
export function noiseNormal(kind: 'peel' | 'grain' | 'crinkle' | 'wrinkle' = 'peel') {
  return cached('nn-' + kind, () => {
    const n = 256
    if (kind === 'crinkle') {
      // paper bag: noise + random creases
      const h = tileNoise(n, 6, 4, 11)
      const r = rng(5)
      for (let k = 0; k < 26; k++) {
        const x0 = r() * n
        const y0 = r() * n
        const a = r() * Math.PI
        const ca = Math.cos(a)
        const sa = Math.sin(a)
        const len = 40 + r() * 140
        const amp = 0.06 + r() * 0.1
        for (let y = 0; y < n; y++)
          for (let x = 0; x < n; x++) {
            const dx = x - x0
            const dy = y - y0
            const along = dx * ca + dy * sa
            if (Math.abs(along) > len) continue
            const across = -dx * sa + dy * ca
            h[y * n + x] += amp * Math.max(0, 1 - Math.abs(across) / 3) * (1 - Math.abs(along) / len)
          }
      }
      return heightToNormal(h, n, 6)
    }
    const h = tileNoise(n, kind === 'grain' ? 32 : kind === 'wrinkle' ? 5 : 16, kind === 'wrinkle' ? 5 : 3, kind.length * 13)
    return heightToNormal(h, n, kind === 'grain' ? 9 : kind === 'wrinkle' ? 14 : 4)
  })
}

/** Grayscale tileable noise (for roughness variation). */
export function noiseGray(seed = 3, period = 8) {
  return cached(`ng-${seed}-${period}`, () => {
    const n = 256
    const h = tileNoise(n, period, 4, seed)
    const c = document.createElement('canvas')
    c.width = c.height = n
    const ctx = c.getContext('2d')!
    const img = ctx.createImageData(n, n)
    for (let i = 0; i < n * n; i++) {
      const v = 150 + (h[i] - 0.5) * 140
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v
      img.data[i * 4 + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    return t
  })
}

/** Polished Carrara-style marble: tileable colour + roughness (G) maps. */
export function marbleMaps() {
  const map = cached('marble-c', () => buildMarble('color'))
  const rough = cached('marble-r', () => buildMarble('rough'))
  return { map, rough }
}

function buildMarble(mode: 'color' | 'rough') {
  const n = 512
  const turb = tileNoise(n, 4, 6, 101)
  const fine = tileNoise(n, 16, 3, 202)
  const c = document.createElement('canvas')
  c.width = c.height = n
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(n, n)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x
      const t = turb[i]
      const a = Math.sin(2 * Math.PI * (2 * x / n + 1 * y / n) + t * 9)
      const b = Math.sin(2 * Math.PI * (1 * x / n - 3 * y / n) + t * 13 + 1.7)
      const vein = Math.pow(1 - Math.abs(a), 18) * 0.85 + Math.pow(1 - Math.abs(b), 40) * 0.45
      const cloud = (t - 0.5) * 0.12 + (fine[i] - 0.5) * 0.05
      const o = i * 4
      if (mode === 'rough') {
        img.data[o] = 255
        img.data[o + 1] = (0.12 + vein * 0.15 + fine[i] * 0.06) * 255
        img.data[o + 2] = 0
      } else {
        const base = 236 + cloud * 255
        const v = Math.min(1, vein)
        img.data[o] = base * (1 - v * 0.55) - 6 * v
        img.data[o + 1] = base * (1 - v * 0.55) - 4 * v
        img.data[o + 2] = (base - 6) * (1 - v * 0.5)
      }
      img.data[o + 3] = 255
    }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 8
  if (mode === 'color') tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/* ------------------------------------------------------------------ */
/*  Stoneware glaze maps for lathe geometry                           */
/* ------------------------------------------------------------------ */
export type Zone = 'glaze' | 'clay' | 'rim' | 'inner'

export interface GlazeOpts {
  key: string
  profile: THREE.Vector2[]
  /** classify a point on the profile (index i, interpolated point p, around-angle u 0..1) */
  zone: (i: number, p: THREE.Vector2, u: number, dipAt: (u: number) => number) => Zone
  glaze: string
  clay?: string
  dip?: number // nominal dip line height
  speckle?: number
  /** interior glaze colour ('inner' zone, and the rim of porcelain) */
  inner?: string
  /** fully glazed, fine porcelain: no glaze pooling, glossy rim */
  porcelain?: boolean
}

/**
 * Builds colour + (R = clearcoat, G = roughness) maps for a LatheGeometry,
 * whose uv.y runs along the profile index and uv.x around the axis.
 */
export function glazeMaps(o: GlazeOpts) {
  const k = `${o.key}|${o.glaze}|${o.clay}|${o.inner}|${o.porcelain}|${o.speckle}`
  const map = cached('gm-' + k, () => buildGlaze(o, 'color'))
  const rough = cached('gr-' + k, () => buildGlaze(o, 'rough'))
  return { map, rough }
}

function hexRgb(h: string) {
  const c = new THREE.Color(h)
  return [c.r * 255, c.g * 255, c.b * 255]
}

function buildGlaze(o: GlazeOpts, mode: 'color' | 'rough') {
  const W = 512
  const H = 512
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(W, H)
  const glaze = hexRgb(o.glaze)
  const clay = hexRgb(o.clay ?? '#b0815c')
  const inner = o.inner ? hexRgb(o.inner) : null
  const lum = (glaze[0] + glaze[1] + glaze[2]) / 765
  const n = o.profile.length
  const noise = tileNoise(128, 6, 4, 9)
  const nz = (u: number, v: number) => noise[(Math.floor(v * 127) % 128) * 128 + (Math.floor(u * 127) % 128)]
  const dipBase = o.dip ?? 0.3
  // drips: a few narrow runs where the glaze line drops lower
  const r = rng(o.key.length * 31 + 7)
  const drips = Array.from({ length: 5 }, () => ({ u: r(), w: 0.006 + r() * 0.012, d: 0.03 + r() * 0.06 }))
  const dipAt = (u: number) => {
    let d = dipBase + 0.018 * Math.sin(u * Math.PI * 4 + 1.3) + 0.01 * Math.sin(u * Math.PI * 14) + (nz(u, 0.5) - 0.5) * 0.03
    for (const dr of drips) {
      const du = Math.min(Math.abs(u - dr.u), 1 - Math.abs(u - dr.u))
      d -= dr.d * Math.exp(-(du * du) / (dr.w * dr.w))
    }
    return d
  }

  for (let row = 0; row < H; row++) {
    const v = 1 - row / (H - 1)
    const fi = v * (n - 1)
    const i0 = Math.floor(fi)
    const i1 = Math.min(n - 1, i0 + 1)
    const t = fi - i0
    const p = new THREE.Vector2().lerpVectors(o.profile[i0], o.profile[i1], t)
    for (let col = 0; col < W; col++) {
      const u = col / W
      const zone = o.zone(fi, p, u, dipAt)
      const idx = (row * W + col) * 4
      const grain = nz(u * 3 % 1, v * 2 % 1) - 0.5
      if (mode === 'rough') {
        let rough = zone === 'clay' ? 0.82 : zone === 'rim' && !o.porcelain ? 0.32 : (o.porcelain ? 0.06 : 0.1) + grain * 0.04
        rough = Math.min(1, Math.max(0.02, rough))
        img.data[idx] = zone === 'clay' ? 0 : 255 // clearcoat
        img.data[idx + 1] = rough * 255
        img.data[idx + 2] = 0
      } else {
        let col3: number[]
        if (zone === 'clay') {
          const f = 1 + grain * 0.22
          col3 = clay.map((x) => x * f)
        } else if (o.porcelain) {
          // even, flawless glaze; the lip and the inside take the inner colour
          const src = (zone === 'inner' || zone === 'rim') && inner ? inner : glaze
          const f = 1 + grain * 0.03
          col3 = src.map((x) => x * f)
        } else {
          // glaze pools thicker (darker / richer) just above the dip line
          const above = p.y - dipAt(u)
          const pool = Math.exp(-Math.max(0, above) * 28) * 0.18
          const f = 1 + grain * 0.06 - pool * (lum > 0.5 ? 1 : -0.6)
          col3 = (zone === 'inner' && inner ? inner : glaze).map((x) => x * f)
          if (zone === 'rim') col3 = col3.map((x, k) => x * 0.55 + clay[k] * 0.45)
        }
        img.data[idx] = col3[0]
        img.data[idx + 1] = col3[1]
        img.data[idx + 2] = col3[2]
      }
      img.data[idx + 3] = 255
    }
  }
  // iron speckles
  if (mode === 'color') {
    const sr = rng(77)
    const count = (o.speckle ?? 1) * 2600
    for (let s = 0; s < count; s++) {
      const x = Math.floor(sr() * W)
      const y = Math.floor(sr() * H)
      const dark = 0.25 + sr() * 0.35
      const size = sr() < 0.1 ? 2 : 1
      for (let dy = 0; dy < size; dy++)
        for (let dx = 0; dx < size; dx++) {
          const i = (((y + dy) % H) * W + ((x + dx) % W)) * 4
          img.data[i] = 70 * dark + img.data[i] * (1 - dark)
          img.data[i + 1] = 45 * dark + img.data[i + 1] * (1 - dark)
          img.data[i + 2] = 30 * dark + img.data[i + 2] * (1 - dark)
        }  
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.anisotropy = 8
  if (mode === 'color') tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/* ------------------------------------------------------------------ */
/*  Shared materials                                                   */
/* ------------------------------------------------------------------ */
function mat<T extends THREE.Material>(key: string, make: () => T): T {
  if (!matCache.has(key)) matCache.set(key, make())
  return matCache.get(key) as T
}

export const M = {
  steel: () =>
    mat('steel', () => {
      const m = new THREE.MeshPhysicalMaterial({
        color: '#d4d6d8',
        metalness: 1,
        roughness: 0.24,
        anisotropy: 0.75,
        roughnessMap: noiseGray(21, 4),
      })
      return m
    }),
  chrome: () => mat('chrome', () => new THREE.MeshPhysicalMaterial({ color: '#eef0f2', metalness: 1, roughness: 0.06 })),
  copper: () => mat('copper', () => new THREE.MeshPhysicalMaterial({ color: '#d08a5a', metalness: 1, roughness: 0.2, roughnessMap: noiseGray(4, 6) })),
  brass: () => mat('brass', () => new THREE.MeshPhysicalMaterial({ color: '#d2b06a', metalness: 1, roughness: 0.25 })),
  rubber: () => mat('rubber', () => new THREE.MeshPhysicalMaterial({ color: '#141212', roughness: 0.85, normalMap: noiseNormal('grain'), normalScale: new THREE.Vector2(0.3, 0.3) })),
  powder: (color = '#171514') =>
    mat('powder-' + color, () => {
      const n = noiseNormal('peel')
      n.repeat.set(6, 6)
      return new THREE.MeshPhysicalMaterial({
        color,
        metalness: 0.15,
        roughness: 0.52,
        roughnessMap: noiseGray(8, 12),
        normalMap: n,
        normalScale: new THREE.Vector2(0.14, 0.14),
        clearcoat: 0.2,
        clearcoatRoughness: 0.45,
      })
    }),
  enamel: (color: string) =>
    mat('enamel-' + color, () => {
      const n = noiseNormal('peel')
      return new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.32,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        normalMap: n,
        normalScale: new THREE.Vector2(0.06, 0.06),
      })
    }),
  glass: () =>
    mat('glass', () =>
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        metalness: 0,
        roughness: 0.03,
        transmission: 1,
        thickness: 0.12,
        ior: 1.5,
        specularIntensity: 1,
        envMapIntensity: 1.3,
        attenuationColor: new THREE.Color('#e8f4ef'),
        attenuationDistance: 2.5,
        side: THREE.DoubleSide,
      }),
    ),
  /** Cheap clear glass for thin shells (no transmission pass): reflections + slight tint. */
  thinGlass: () =>
    mat('thinGlass', () =>
      new THREE.MeshPhysicalMaterial({
        color: '#eef5f2',
        roughness: 0.04,
        metalness: 0,
        transparent: true,
        opacity: 0.22,
        clearcoat: 1,
        clearcoatRoughness: 0.03,
        envMapIntensity: 1.6,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    ),
  ice: () =>
    mat('ice', () =>
      new THREE.MeshPhysicalMaterial({
        color: '#f4fbff',
        roughness: 0.12,
        roughnessMap: noiseGray(31, 3),
        transmission: 1,
        thickness: 0.35,
        ior: 1.31,
        normalMap: noiseNormal('wrinkle'),
        normalScale: new THREE.Vector2(0.25, 0.25),
        attenuationColor: new THREE.Color('#dff1ff'),
        attenuationDistance: 1.2,
      }),
    ),
  sugar: () =>
    mat('sugar', () => {
      const n = noiseNormal('grain')
      n.repeat.set(2, 2)
      return new THREE.MeshPhysicalMaterial({
        color: '#fbf8f1',
        roughness: 0.62,
        normalMap: n,
        normalScale: new THREE.Vector2(1.2, 1.2),
        sheen: 0.6,
        sheenColor: new THREE.Color('#ffffff'),
        specularIntensity: 0.8,
      })
    }),
  bean: () =>
    mat('bean', () => {
      const n = noiseNormal('wrinkle')
      return new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.42,
        roughnessMap: noiseGray(12, 10),
        clearcoat: 0.55,
        clearcoatRoughness: 0.35,
        normalMap: n,
        normalScale: new THREE.Vector2(0.45, 0.45),
        sheen: 0.25,
        sheenColor: new THREE.Color('#b0703e'),
      })
    }),
  beanSolid: () =>
    mat('beanSolid', () => {
      const m = (M.bean() as THREE.MeshPhysicalMaterial).clone()
      m.color.set('#5e3019')
      return m
    }),
  darkPlastic: () =>
    mat('dplastic', () =>
      new THREE.MeshPhysicalMaterial({ color: '#1e1917', roughness: 0.45, clearcoat: 0.3, clearcoatRoughness: 0.3, normalMap: noiseNormal('peel'), normalScale: new THREE.Vector2(0.12, 0.12) }),
    ),
}

/** Glazed, map-free ceramic (handles etc). */
export function glazeSolid(color: string) {
  return mat('gs-' + color, () => {
    const n = noiseNormal('peel')
    n.repeat.set(3, 3)
    return new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      normalMap: n,
      normalScale: new THREE.Vector2(0.04, 0.04),
    })
  })
}

/** Clay colour that suits a glaze (darker glazes sit on darker clay). */
export function clayFor(glaze: string) {
  const c = new THREE.Color(glaze)
  const l = (c.r + c.g + c.b) / 3
  return l > 0.5 ? '#b98d68' : '#7a5a44'
}
