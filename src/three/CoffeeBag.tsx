import { useEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeElements } from '@react-three/fiber'
import * as THREE from 'three'
import { motion } from '../lib/motion'
import type { BagProduct } from '../content/bags'
import { drawBack, drawSide, FONTS, FRONT, H, PALETTE, SIDE_W, surface, W } from './bag/print'
import { noiseNormal } from './materials'

/**
 * Specialty-coffee box pouches: matte stock, colour blocking, geometric patterns and metallic
 * foil. Four styles, one per coffee:
 * - zenith:  white top, emerald lower block with a diamond lattice
 * - harbor:  bright blue, big bold name, copper foil band
 * - cocoa:   matte black, copper foil chevron mark and a hatched copper panel
 * - crimson: burgundy with a tribal triangle pattern and a gold foil sunburst
 */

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
