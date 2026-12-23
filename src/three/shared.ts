import * as THREE from 'three'

/* ------------------------------------------------------------------ */
/*  Vessels                                                            */
/* ------------------------------------------------------------------ */
export interface VesselSpec {
  kind: 'cup' | 'glass'
  H: number // body height
  rB: number // outer radius at the bottom of the body
  rT: number // outer radius at the rim
  wall: number
  floor: number // inner floor height
  maxFill: number // highest liquid y
  belly: number // >1 = rounded bowl, 1 = straight taper
  foot: number // foot-ring height
  fillet: number // inner floor fillet height
}

export const CUP: VesselSpec = { kind: 'cup', H: 1, rB: 0.33, rT: 0.56, wall: 0.045, floor: 0.11, maxFill: 0.92, belly: 2.1, foot: 0.06, fillet: 0.16 }
export const DEMI: VesselSpec = { kind: 'cup', H: 0.6, rB: 0.22, rT: 0.33, wall: 0.035, floor: 0.08, maxFill: 0.54, belly: 1.9, foot: 0.04, fillet: 0.1 }
export const GLASS: VesselSpec = { kind: 'glass', H: 1.7, rB: 0.37, rT: 0.46, wall: 0.03, floor: 0.24, maxFill: 1.58, belly: 1, foot: 0, fillet: 0.05 }

export function outerR(v: VesselSpec, y: number) {
  const t = Math.min(1, Math.max(0, y / v.H))
  return v.rB + (v.rT - v.rB) * (1 - Math.pow(1 - t, v.belly))
}

/** Inner radius at height y (includes the rounded inner floor). */
export function innerR(v: VesselSpec, y: number) {
  const base = outerR(v, y) - v.wall
  const s = Math.min(1, Math.max(0, (y - v.floor) / v.fillet))
  const k = v.kind === 'glass' ? 0.82 : 0.3
  return base * (k + (1 - k) * Math.sqrt(1 - (1 - s) * (1 - s)))
}

export interface Profile {
  points: THREE.Vector2[]
  outerEnd: number // last index on the outside wall
  rimEnd: number // last index of the rim
}

export function vesselProfile(v: VesselSpec): Profile {
  const P = (x: number, y: number) => new THREE.Vector2(x, y)
  const pts: THREE.Vector2[] = []
  if (v.kind === 'cup') {
    // concave base + foot ring
    const ring = outerR(v, v.foot) * 0.86
    pts.push(P(0, v.foot * 0.35), P(ring * 0.82, v.foot * 0.35), P(ring * 0.86, v.foot * 0.12), P(ring * 0.9, 0), P(ring * 1.0, 0), P(ring * 1.05, v.foot * 0.35))
    const steps = 26
    for (let i = 0; i <= steps; i++) {
      const y = v.foot + (i / steps) * (v.H - v.foot)
      pts.push(P(outerR(v, y), y))
    }
  } else {
    pts.push(P(0, 0.012), P(v.rB - 0.06, 0.012), P(v.rB - 0.02, 0), P(v.rB - 0.004, 0.012), P(v.rB, 0.04))
    const steps = 14
    for (let i = 1; i <= steps; i++) {
      const y = 0.04 + (i / steps) * (v.H - 0.04)
      pts.push(P(outerR(v, y), y))
    }
  }
  const outerEnd = pts.length - 1
  // rounded rim
  const rr = v.wall / 2
  const cx = outerR(v, v.H) - rr
  for (let i = 1; i < 10; i++) {
    const a = (i / 10) * Math.PI
    pts.push(P(cx + Math.cos(a) * rr, v.H + Math.sin(a) * rr * 0.9))
  }
  const rimEnd = pts.length - 1
  const steps = 30
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const y = v.H - Math.pow(t, 0.8) * (v.H - v.floor)
    pts.push(P(innerR(v, y), y))
  }
  pts.push(P(0, v.floor))
  return { points: pts, outerEnd, rimEnd }
}

const cache = new Map<string, THREE.BufferGeometry>()
function memo<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  if (!cache.has(key)) cache.set(key, make())
  return cache.get(key) as T
}

export const vesselGeometry = (v: VesselSpec, key: string) =>
  memo('vessel-' + key, () => new THREE.LatheGeometry(vesselProfile(v).points, 96))

/** Flat cross-section of the wall (both sides), lying in the z=0 plane. */
export const vesselCutGeometry = (v: VesselSpec, key: string) =>
  memo('vcut-' + key, () => {
    const prof = vesselProfile(v).points
    const right = new THREE.ShapeGeometry(new THREE.Shape(prof))
    const left = right.clone()
    left.scale(-1, 1, 1)
    flipWinding(left)
    return mergeSimple([right, left])
  })

function liquidPoints(v: VesselSpec) {
  const ys: number[] = []
  const steps = 40
  for (let i = 0; i <= steps; i++) ys.push(v.floor + Math.pow(i / steps, 1.6) * (v.maxFill - v.floor))
  return ys.map((y) => new THREE.Vector2(Math.max(0.001, innerR(v, y) - 0.004), y))
}

/** Full inner liquid volume (floor -> maxFill), sliced into layers via clipping planes. */
export const liquidGeometry = (v: VesselSpec, key: string) =>
  memo('liq-' + key, () => {
    const pts = [new THREE.Vector2(0, v.floor + 0.002), ...liquidPoints(v)]
    return new THREE.LatheGeometry(pts, 72)
  })

/** Cross-section of the liquid in the z=0 plane. */
export const liquidCutGeometry = (v: VesselSpec, key: string) =>
  memo('lcut-' + key, () => {
    const right = liquidPoints(v)
    const left = [...right].reverse().map((p) => new THREE.Vector2(-p.x, p.y))
    const g = new THREE.ShapeGeometry(new THREE.Shape([...right, ...left]))
    g.translate(0, 0, -0.002)
    return g
  })

/** Liquid surface with a small meniscus that climbs the wall. */
export const topGeometry = () =>
  memo('top', () => {
    const g = new THREE.RingGeometry(0, 1, 96, 10)
    g.rotateX(-Math.PI / 2)
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getX(i), p.getZ(i))
      const m = Math.max(0, (r - 0.86) / 0.14)
      p.setY(i, m * m * 0.018)
    }
    g.computeVertexNormals()
    return g
  })

/* ------------------------------------------------------------------ */
/*  Handle: swept ellipse with tapering cross-section                  */
/* ------------------------------------------------------------------ */
export function sweep(curve: THREE.Curve<THREE.Vector3>, segs: number, radial: number, size: (t: number) => [number, number]) {
  const frames = curve.computeFrenetFrames(segs, false)
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const P = new THREE.Vector3()
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    curve.getPointAt(t, P)
    const N = frames.normals[i]
    const B = frames.binormals[i]
    const [a, b] = size(t)
    for (let j = 0; j <= radial; j++) {
      const ang = (j / radial) * Math.PI * 2
      const c = Math.cos(ang) * a
      const s = Math.sin(ang) * b
      pos.push(P.x + N.x * c + B.x * s, P.y + N.y * c + B.y * s, P.z + N.z * c + B.z * s)
      uv.push(t, j / radial)
    }
  }
  for (let i = 0; i < segs; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j
      const b = a + radial + 1
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export const handleGeometry = (v: VesselSpec, key: string) =>
  memo('handle-' + key, () => {
    const s = v.H
    const y1 = v.H * 0.8
    const y2 = v.H * 0.36
    const x1 = outerR(v, y1) - 0.02
    const x2 = outerR(v, y2) - 0.02
    const curve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(x1, y1, 0),
        new THREE.Vector3(x1 + 0.12 * s, y1 + 0.03 * s, 0),
        new THREE.Vector3(x1 + 0.25 * s, y1 - 0.04 * s, 0),
        new THREE.Vector3(x1 + 0.28 * s, (y1 + y2) / 2 - 0.02 * s, 0),
        new THREE.Vector3(x2 + 0.2 * s, y2 + 0.03 * s, 0),
        new THREE.Vector3(x2 + 0.07 * s, y2 - 0.01 * s, 0),
        new THREE.Vector3(x2, y2, 0),
      ],
      false,
      'centripetal',
    )
    return sweep(curve, 80, 20, (t) => {
      const ends = Math.pow(Math.abs(t - 0.5) * 2, 6)
      return [(0.034 + 0.02 * ends) * s, (0.058 + 0.025 * ends) * s]
    })
  })

export function saucerProfile(): Profile {
  const p = [
    [0, 0.01],
    [0.27, 0.01],
    [0.28, 0.003],
    [0.295, 0],
    [0.33, 0],
    [0.345, 0.008],
    [0.5, 0.03],
    [0.7, 0.058],
    [0.82, 0.082],
    [0.86, 0.094],
    [0.875, 0.103],
    [0.872, 0.111],
    [0.86, 0.114],
    [0.84, 0.108],
    [0.74, 0.082],
    [0.56, 0.055],
    [0.44, 0.045],
    [0.41, 0.042],
    [0.39, 0.037],
    [0.2, 0.036],
    [0, 0.036],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  return { points: p, outerEnd: 9, rimEnd: 13 }
}

export const saucerGeometry = () => memo('saucer', () => new THREE.LatheGeometry(saucerProfile().points, 96))

/* ------------------------------------------------------------------ */
/*  Coffee bean: flattened ellipsoid with an S-shaped crease.         */
/*  Vertex colours darken the crease and add roast mottling.          */
/* ------------------------------------------------------------------ */
export const beanGeometry = () =>
  memo('bean', () => {
    const g = new THREE.SphereGeometry(1, 40, 30)
    const p = g.attributes.position as THREE.BufferAttribute
    const col = new Float32Array(p.count * 3)
    const v = new THREE.Vector3()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      let x = v.x * 0.36
      let y = v.y * 0.26
      const z = v.z * 0.5
      let shade = 1
      if (y > 0) {
        y *= 0.62
        const d = x - 0.035 * Math.sin(z * 7)
        const ends = Math.max(0, 1 - Math.pow(z / 0.5, 2))
        const crease = Math.exp((-d * d) / 0.0022) * ends
        y -= 0.075 * crease
        x += 0.01 * Math.sign(d) * Math.exp((-d * d) / 0.004) * ends
        shade -= crease * 0.65
        // silverskin left in the crease
        if (crease > 0.85) shade = 0.75
      }
      // roast mottling
      shade *= 0.88 + 0.12 * Math.sin(v.x * 9.1 + v.z * 7.3) * Math.cos(v.y * 6.2 + v.z * 3.1)
      p.setXYZ(i, x, y, z)
      col[i * 3] = shade
      col[i * 3 + 1] = shade
      col[i * 3 + 2] = shade
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.computeVertexNormals()
    return g
  })

/* ------------------------------------------------------------------ */
/*  Shaders                                                            */
/* ------------------------------------------------------------------ */
const NOISE = /* glsl */ `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
  }
  float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p*=2.03; a*=0.5; } return v; }
`

export function makeSteamMaterial(seed = 0) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 }, uSeed: { value: seed } },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uSeed;
      varying vec2 vUv;
      void main(){
        vUv = uv;
        vec3 p = position;
        float t = uv.y;
        p.x += sin(t*3.5 + uTime*1.1 + uSeed*3.0) * 0.18 * t;
        p.z += cos(t*2.7 + uTime*0.9 + uSeed) * 0.08 * t;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uOpacity; uniform float uSeed;
      varying vec2 vUv;
      ${NOISE}
      void main(){
        vec2 uv = vUv;
        float width = mix(0.16, 0.5, uv.y);
        float shape = smoothstep(0.0, 0.2, uv.y) * smoothstep(1.0, 0.4, uv.y) * smoothstep(width, 0.0, abs(uv.x-0.5));
        // most of the plane is empty: skip the (expensive) noise there
        if (shape * uOpacity < 0.004) discard;
        float n = fbm(vec2(uv.x*2.6 + uSeed*7.0, uv.y*1.6 - uTime*0.42));
        float n2 = fbm(vec2(uv.x*6.0 - uSeed, uv.y*3.0 - uTime*0.6));
        float a = smoothstep(0.45, 0.92, n * 0.75 + n2 * 0.35) * shape * uOpacity * 0.42;
        gl_FragColor = vec4(vec3(0.93, 0.92, 0.9), a);
      }`,
  })
}

export function makeStreamMaterial(color = '#3a1d0e', edge = '#c48f59') {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uEdge: { value: new THREE.Color(edge) }, uOpacity: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv; varying vec3 vN; varying vec3 vView;
      void main(){
        vUv = uv;
        vec3 p = position;
        float w = 1.0 + 0.14*sin(uv.y*60.0 + uTime*24.0) + 0.08*sin(uv.y*23.0 - uTime*13.0);
        p.xz *= w;
        vec4 mv = modelViewMatrix * vec4(p,1.0);
        vView = normalize(-mv.xyz);
        vN = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; uniform vec3 uEdge; uniform float uOpacity;
      varying vec2 vUv; varying vec3 vN; varying vec3 vView;
      void main(){
        float ndv = abs(dot(vN, vView));
        float fres = pow(1.0 - ndv, 3.0);
        float streak = 0.5 + 0.5*sin(vUv.x*25.0 + vUv.y*8.0 + uTime*30.0);
        // translucent amber at the thin edges, dark in the core
        vec3 c = mix(uColor, uEdge, (1.0 - ndv) * 0.6) * (0.9 + 0.25*streak);
        c += vec3(1.0,0.92,0.82) * fres * 0.9;
        gl_FragColor = vec4(c, uOpacity);
      }`,
  })
}

/* ------------------------------------------------------------------ */
/*  Small helpers                                                      */
/* ------------------------------------------------------------------ */
function flipWinding(g: THREE.BufferGeometry) {
  const idx = g.getIndex()
  if (!idx) return
  const a = idx.array as unknown as number[]
  for (let i = 0; i < a.length; i += 3) {
    const t = a[i + 1]
    a[i + 1] = a[i + 2]
    a[i + 2] = t
  }
}

export function mergeSimple(geos: THREE.BufferGeometry[]) {
  const out = new THREE.BufferGeometry()
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = []
  let offset = 0
  for (const g of geos) {
    const p = g.attributes.position.array
    const n = g.attributes.normal?.array
    const u = g.attributes.uv?.array
    for (let i = 0; i < p.length; i++) pos.push(p[i])
    if (n) for (let i = 0; i < n.length; i++) nor.push(n[i])
    if (u) for (let i = 0; i < u.length; i++) uv.push(u[i])
    const ix = g.getIndex()
    if (ix) for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + offset)
    offset += g.attributes.position.count
  }
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  if (nor.length) out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  if (uv.length) out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  out.setIndex(idx)
  out.computeVertexNormals()
  return out
}

export const damp = THREE.MathUtils.damp
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
/** Map v from [a,b] to [0,1] clamped. */
export const range = (v: number, a: number, b: number) => clamp01((v - a) / (b - a))
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
