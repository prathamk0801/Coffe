import { useMemo } from 'react'
import * as THREE from 'three'
import { beanGeometry } from './shared'
import { M } from './materials'

/*
 * Saucer dressing for the porcelain cups: a teaspoon and a few roasted beans.
 * Coordinates are the Drink's saucer space: saucer centred on the origin, its
 * well at y ≈ 0.036 rising to the rim (r 0.86, y 0.114); the cup handle is on +x.
 */

/** Saucer top surface height at radius r (follows saucerProfile's upper side). */
function saucerY(r: number) {
  const pts: [number, number][] = [
    [0, 0.036],
    [0.39, 0.037],
    [0.44, 0.045],
    [0.56, 0.055],
    [0.74, 0.082],
    [0.84, 0.108],
    [0.86, 0.114],
  ]
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i]
    const [x0, y0] = pts[i - 1]
    if (r <= x1) return y0 + ((r - x0) / (x1 - x0)) * (y1 - y0)
  }
  return 0.114
}

/**
 * Sweep a cross-section along a path with a fixed "up" (y), so a flat handle
 * stays flat: width runs sideways, thickness vertically.
 */
function flatSweep(path: THREE.Vector3[], segs: number, radial: number, size: (t: number) => [number, number]) {
  const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal')
  const pos: number[] = []
  const idx: number[] = []
  const P = new THREE.Vector3()
  const T = new THREE.Vector3()
  const side = new THREE.Vector3()
  const up = new THREE.Vector3()
  const Y = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    curve.getPointAt(t, P)
    curve.getTangentAt(t, T)
    side.crossVectors(T, Y).normalize()
    up.crossVectors(side, T).normalize()
    const [w, h] = size(t)
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2
      // superellipse: flat top and bottom with rounded edges, like stamped steel
      const c = Math.cos(a)
      const s = Math.sin(a)
      const sx = Math.sign(c) * Math.pow(Math.abs(c), 0.5) * w
      const sy = Math.sign(s) * Math.pow(Math.abs(s), 0.5) * h
      pos.push(P.x + side.x * sx + up.x * sy, P.y + side.y * sx + up.y * sy, P.z + side.z * sx + up.z * sy)
    }
  }
  for (let i = 0; i < segs; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j
      const b = a + radial + 1
      idx.push(a, a + 1, b, b, a + 1, b + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

const BOWL_L = 0.16 // half length
const BOWL_W = 0.1 // half width
const BOWL_D = 0.034 // depth

/** Teaspoon in local space: bowl bottom at the origin, handle running along +x. */
function spoonGeometry() {
  // bowl: lower half of an egg, a little pointier towards the tip (-x)
  const bowl = new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)
  const p = bowl.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const taper = x < 0 ? 1 - 0.28 * x * x : 1
    p.setXYZ(i, x * BOWL_L, BOWL_D + y * BOWL_D, z * BOWL_W * taper)
  }
  bowl.computeVertexNormals()

  // handle: thin neck out of the bowl, gentle S, wide flat end that turns up a touch
  const handle = flatSweep(
    [
      new THREE.Vector3(BOWL_L * 0.86, BOWL_D * 0.92, 0),
      new THREE.Vector3(BOWL_L + 0.06, BOWL_D + 0.006, 0),
      new THREE.Vector3(BOWL_L + 0.22, BOWL_D + 0.02, 0),
      new THREE.Vector3(BOWL_L + 0.44, BOWL_D + 0.03, 0),
      new THREE.Vector3(BOWL_L + 0.62, BOWL_D + 0.05, 0),
      new THREE.Vector3(BOWL_L + 0.7, BOWL_D + 0.062, 0),
    ],
    90,
    16,
    (t) => {
      const neck = 0.014 + 0.004 * Math.exp(-Math.pow(t / 0.06, 2) * 3) // flares into the bowl
      const blade = THREE.MathUtils.smoothstep(t, 0.35, 0.92) * 0.032
      const tip = t > 0.95 ? Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.95) / 0.05, 2))) : 1
      return [(neck + blade) * (0.35 + 0.65 * tip), 0.0055]
    },
  )
  return { bowl, handle }
}

export function Spoon() {
  const geo = useMemo(spoonGeometry, [])
  const steel = useMemo(() => {
    const m = (M.chrome() as THREE.MeshPhysicalMaterial).clone()
    m.color.set('#e4e6e8')
    m.roughness = 0.1
    m.side = THREE.DoubleSide
    return m
  }, [])

  // teaspoon size against the cup (a 9 cm cup is ~1.12 units here)
  const K = 1.3
  // bowl beside the cup on the handle side, handle crossing the rim towards the front-left
  const bowl = new THREE.Vector2(0.42, 0.5)
  const dir = new THREE.Vector2(-0.55, 0.835).normalize()
  const y0 = saucerY(bowl.length())
  // where the handle crosses the rim, and how much it must rise to clear it
  const b = bowl.dot(dir)
  const s = -b + Math.sqrt(b * b - bowl.lengthSq() + 0.86 * 0.86)
  const handleAtS = K * (BOWL_D + 0.006 + ((s / K - BOWL_L) / 0.44) * 0.024 - 0.0055)
  const tilt = Math.atan2(0.114 + 0.002 - y0 - handleAtS, s)

  return (
    <group position={[bowl.x, y0, bowl.y]} rotation={[0, Math.atan2(-dir.y, dir.x), tilt]} scale={K}>
      <mesh geometry={geo.bowl} material={steel} castShadow receiveShadow />
      <mesh geometry={geo.handle} material={steel} castShadow receiveShadow />
    </group>
  )
}

const BEAN_SPOTS: [number, number, number, number][] = [
  // x, z, yaw, crease-up (1) or rounded back up (0)
  [-0.47, 0.42, 0.4, 0],
  [-0.56, 0.3, 1.9, 1],
  [-0.4, 0.55, 2.6, 0],
  [-0.6, 0.47, 0.9, 1],
  [-0.5, 0.6, -0.5, 0],
]

export function SaucerBeans({ scale = 0.14 }: { scale?: number }) {
  const geo = beanGeometry()
  return (
    <group>
      {BEAN_SPOTS.map(([x, z, yaw, up], i) => {
        const r = Math.hypot(x, z)
        // bean half-height: flat side ~0.16, rounded back 0.26 (see beanGeometry)
        const lift = (up ? 0.26 : 0.16) * scale
        return (
          <mesh
            key={i}
            geometry={geo}
            material={M.beanSolid()}
            position={[x, saucerY(r) + lift - 0.004, z]}
            rotation={[up ? 0 : Math.PI, yaw, 0.05 * (i - 2)]}
            scale={scale}
            castShadow
            receiveShadow
          />
        )
      })}
    </group>
  )
}
