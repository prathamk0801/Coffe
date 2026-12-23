import { useEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeElements } from '@react-three/fiber'
import { Html, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three-stdlib'
import type { Recipe } from '../lib/drinks'
import {
  CUP,
  DEMI,
  GLASS,
  handleGeometry,
  innerR,
  liquidCutGeometry,
  liquidGeometry,
  saucerGeometry,
  saucerProfile,
  topGeometry,
  vesselCutGeometry,
  vesselGeometry,
  vesselProfile,
  type VesselSpec,
} from './shared'
import { drawTop, TOP_SIZE } from './latteArt'
import { Steam } from './Steam'
import { M, clayFor, glazeMaps, glazeSolid, noiseNormal } from './materials'
import { useSurface } from './Surfaces'
import { SaucerBeans, Spoon } from './Tableware'

const SLOTS = 4
const SPECS: Record<Recipe['vessel'], VesselSpec> = { cup: CUP, glass: GLASS, demi: DEMI }

type DrinkProps = Omit<ThreeElements['group'], 'ref'> & {
  recipe: Recipe
  /** overall fill 0..1, or a getter read every frame */
  fill?: number | (() => number)
  cutaway?: boolean
  artKey?: number
  artDelay?: number
  artDuration?: number
  steam?: boolean | (() => number)
  saucer?: boolean
  labels?: boolean
  /** start empty and fill up on mount */
  fromEmpty?: boolean
  /** glaze colour of the (stoneware) ceramic; ignored when `ware` is set */
  cupColor?: string
  /** glossy porcelain set: black outside with a white inside and lip, or all white */
  ware?: Ware
  /** a teaspoon resting on the saucer */
  spoon?: boolean
  /** a few roasted beans on the saucer */
  beans?: boolean
}

export type Ware = 'black' | 'white'
const WARE: Record<Ware, { glaze: string; inner: string }> = {
  black: { glaze: '#0b0a0a', inner: '#f5f2ec' },
  white: { glaze: '#f6f4f0', inner: '#f6f4f0' },
}
const BISQUE = '#e6e0d6'

interface Glaze {
  glaze: string
  inner?: string
  porcelain?: boolean
}

/**
 * Ceramic material for a lathe vessel. Stoneware: glossy dipped glaze over a bare clay foot.
 * Porcelain: glazed all over except the foot ring, optionally a different colour inside.
 */
function useStoneware(key: string, profile: ReturnType<typeof vesselProfile>, g: Glaze, dip: number, cut: THREE.Plane | null, isSaucer = false) {
  const { glaze, inner, porcelain } = g
  return useMemo(() => {
    const { map, rough } = glazeMaps({
      key,
      profile: profile.points,
      glaze,
      inner,
      porcelain,
      speckle: porcelain ? 0 : 1,
      clay: porcelain ? BISQUE : clayFor(glaze),
      dip,
      zone: (i, p, u, dipAt) => {
        if (isSaucer) {
          if (p.y < 0.006 && p.x > 0.26 && p.x < 0.36) return 'clay'
          if (i > profile.outerEnd && i <= profile.rimEnd) return porcelain ? 'glaze' : 'rim'
          return 'glaze'
        }
        if (i <= profile.outerEnd + 0.5) {
          if (porcelain) return p.y < 0.004 ? 'clay' : 'glaze'
          return p.y < dipAt(u) ? 'clay' : 'glaze'
        }
        if (i <= profile.rimEnd) return 'rim'
        return 'inner'
      },
    })
    const n = noiseNormal('peel')
    return new THREE.MeshPhysicalMaterial({
      map,
      roughnessMap: rough,
      roughness: 1,
      clearcoat: 1,
      clearcoatMap: rough,
      clearcoatRoughness: 0.05,
      normalMap: n,
      normalScale: new THREE.Vector2(0.035, 0.035),
      side: THREE.DoubleSide,
      clippingPlanes: cut ? [cut] : [],
    })
  }, [key, profile, glaze, inner, porcelain, dip, cut, isSaucer])
}

export function Drink({
  recipe,
  fill,
  cutaway = false,
  artKey = 0,
  artDelay = 0.4,
  artDuration = 3.2,
  steam = false,
  saucer = true,
  labels = false,
  fromEmpty = false,
  cupColor = '#f2ece2',
  ware,
  spoon = false,
  beans = false,
  ...group
}: DrinkProps) {
  const spec = SPECS[recipe.vessel]
  const isGlass = recipe.vessel === 'glass'
  const glaze: Glaze = useMemo(() => (ware ? { ...WARE[ware], porcelain: true } : { glaze: cupColor }), [ware, cupColor])
  const root = useRef<THREE.Group>(null)
  const topRef = useRef<THREE.Mesh>(null)
  const cutFaces = useRef<THREE.Group>(null)

  /* --------------------------- targets --------------------------- */
  const target = useMemo(() => {
    const ls = recipe.layers.slice(0, SLOTS)
    const sum = ls.reduce((a, l) => a + l.h, 0) || 1
    const h = Array.from({ length: SLOTS }, (_, i) => (ls[i] ? ls[i].h / sum : 0))
    const last = ls[ls.length - 1]
    const colors = Array.from({ length: SLOTS }, (_, i) => new THREE.Color((ls[i] ?? last).color))
    const rough = Array.from({ length: SLOTS }, (_, i) => (ls[i] ?? last).rough ?? 0.08)
    return { h, colors, rough }
  }, [recipe])

  const getFill = useMemo(() => (typeof fill === 'function' ? fill : () => (fill ?? recipe.fill)), [fill, recipe.fill])

  /* --------------------------- clipping -------------------------- */
  const planes = useMemo(() => {
    const local = {
      lo: Array.from({ length: SLOTS }, () => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)),
      hi: Array.from({ length: SLOTS }, () => new THREE.Plane(new THREE.Vector3(0, -1, 0), 0)),
      cut: new THREE.Plane(new THREE.Vector3(0, 0, -1), 3),
    }
    const world = { lo: local.lo.map((p) => p.clone()), hi: local.hi.map((p) => p.clone()), cut: local.cut.clone() }
    return { local, world }
  }, [])

  /* --------------------------- materials ------------------------- */
  const layerMats = useMemo(
    () =>
      Array.from(
        { length: SLOTS },
        (_, i) =>
          new THREE.MeshPhysicalMaterial({
            color: target.colors[i],
            roughness: 0.1,
            clearcoat: 0.8,
            clearcoatRoughness: 0.1,
            ior: 1.34,
            sheenColor: new THREE.Color('#ffffff'),
            side: THREE.DoubleSide,
            clippingPlanes: [planes.world.lo[i], planes.world.hi[i], planes.world.cut],
          }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const profile = useMemo(() => vesselProfile(spec), [spec])
  const stone = useStoneware(`vessel-${recipe.vessel}`, profile, glaze, spec.H * 0.3, planes.world.cut)
  const glassMat = useMemo(() => {
    const m = M.glass().clone()
    m.clippingPlanes = [planes.world.cut]
    return m
  }, [planes])
  const vesselMat = isGlass ? glassMat : stone
  const sProfile = useMemo(() => saucerProfile(), [])
  const saucerMat = useStoneware('saucer', sProfile, glaze, 0, null, true)

  const sectionMat = useMemo(
    () =>
      isGlass
        ? new THREE.MeshPhysicalMaterial({ color: '#d9efe9', roughness: 0.15, transmission: 0.6, thickness: 0.1, side: THREE.DoubleSide })
        : new THREE.MeshStandardMaterial({ color: ware ? BISQUE : clayFor(cupColor), roughness: 0.9, side: THREE.DoubleSide, normalMap: noiseNormal('grain'), normalScale: new THREE.Vector2(0.5, 0.5) }),
    [isGlass, cupColor, ware],
  )

  /* --------------------------- top / art ------------------------- */
  const { ctx, texture } = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = TOP_SIZE
    const ctx = canvas.getContext('2d')!
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 8
    return { ctx, texture }
  }, [])

  const topMat = useMemo(() => {
    // the art canvas doubles as roughness: dark coffee is glossy, milk foam is satin
    const rough = new THREE.CanvasTexture(ctx.canvas)
    return {
      rough,
      mat: new THREE.MeshPhysicalMaterial({
        map: texture,
        roughnessMap: rough,
        roughness: 0.85,
        clearcoat: 0.6,
        clearcoatRoughness: 0.15,
        normalMap: noiseNormal('grain'),
        normalScale: new THREE.Vector2(0.12, 0.12),
        clippingPlanes: [planes.world.cut],
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    }
  }, [texture, ctx, planes])

  /* --------------------------- animation state ------------------- */
  const cur = useRef({
    h: [...target.h],
    fill: fromEmpty ? 0 : getFill(),
    cut: cutaway ? 0 : 3,
    artStart: -1,
    lastDraw: '',
  })
  const artClock = useRef(0)

  useEffect(() => {
    cur.current.artStart = -1
  }, [artKey, recipe.art])

  /* ice physics */
  const iceRefs = useRef<(THREE.Mesh | null)[]>([])
  const ice = useRef<{ y: number; vy: number; rx: number; ry: number; rz: number; x: number; z: number; off: number }[]>([])
  useEffect(() => {
    ice.current = Array.from({ length: recipe.ice }, (_, i) => {
      const a = (i / Math.max(1, recipe.ice)) * Math.PI * 2 + i * 0.7
      const r = i === 0 ? 0 : 0.17 + (i % 2) * 0.05
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, y: 3 + i * 0.55, vy: 0, rx: Math.random() * 3, ry: Math.random() * 3, rz: Math.random() * 0.6, off: (i % 3) * 0.07 }
    })
  }, [recipe.ice, artKey])

  useFrame((state, dt) => {
    const g = root.current
    if (!g) return
    const c = cur.current
    artClock.current += dt
    const t = artClock.current

    for (let i = 0; i < SLOTS; i++) {
      c.h[i] = THREE.MathUtils.damp(c.h[i], target.h[i], 5, dt)
      layerMats[i].color.lerp(target.colors[i], 1 - Math.exp(-6 * dt))
      layerMats[i].roughness = THREE.MathUtils.damp(layerMats[i].roughness, target.rough[i], 5, dt)
      layerMats[i].sheen = target.rough[i] > 0.5 ? 0.5 : 0
    }
    c.fill = THREE.MathUtils.damp(c.fill, getFill(), 4, dt)
    c.cut = THREE.MathUtils.damp(c.cut, cutaway ? 0 : 3, cutaway ? 3.5 : 2.5, dt)

    const span = spec.maxFill - spec.floor
    const topY = spec.floor + Math.max(0.0001, c.fill) * span
    let y = spec.floor
    for (let i = 0; i < SLOTS; i++) {
      const y1 = y + c.h[i] * (topY - spec.floor)
      planes.local.lo[i].constant = -y + (i === 0 ? 0.01 : 0)
      planes.local.hi[i].constant = i === SLOTS - 1 ? topY : y1 + 0.0005
      y = y1
    }
    planes.local.cut.constant = c.cut < 0.004 ? 0 : c.cut

    g.updateWorldMatrix(true, false)
    const m = g.matrixWorld
    for (let i = 0; i < SLOTS; i++) {
      planes.world.lo[i].copy(planes.local.lo[i]).applyMatrix4(m)
      planes.world.hi[i].copy(planes.local.hi[i]).applyMatrix4(m)
    }
    planes.world.cut.copy(planes.local.cut).applyMatrix4(m)

    const top = topRef.current
    if (top) {
      const r = innerR(spec, topY) - 0.004
      top.position.y = topY - 0.012
      top.scale.set(r, 1, r)
      top.visible = c.fill > 0.02
    }
    if (cutFaces.current) cutFaces.current.visible = c.cut < 0.02

    // latte art
    if (c.artStart < 0) c.artStart = t + artDelay
    const p = recipe.art === 'none' ? 1 : Math.min(1, Math.max(0, (t - c.artStart) / artDuration))
    const topLayer = recipe.layers[recipe.layers.length - 1]
    const key = `${recipe.art}|${p.toFixed(3)}|${topLayer?.color}|${recipe.dust}|${recipe.drizzle}|${recipe.foam}`
    if (key !== c.lastDraw) {
      drawTop(ctx, { art: recipe.art, progress: p, base: topLayer?.color ?? '#2b140a', foam: recipe.foam, dust: recipe.dust, drizzle: recipe.drizzle })
      texture.needsUpdate = true
      topMat.rough.needsUpdate = true
      c.lastDraw = key
    }

    // ice
    ice.current.forEach((cube, i) => {
      const mesh = iceRefs.current[i]
      if (!mesh) return
      const rest = topY - 0.025 - cube.off * 0.5 + Math.sin(state.clock.elapsedTime * 1.3 + i) * 0.008
      cube.vy -= 9.8 * dt
      cube.y += cube.vy * dt
      if (cube.y < rest) {
        cube.y = rest
        cube.vy = Math.abs(cube.vy) > 0.4 ? -cube.vy * 0.32 : 0
      }
      if (cube.y > rest + 0.01) {
        cube.rx += dt * 3
        cube.ry += dt * 2
      }
      mesh.position.set(cube.x, cube.y, cube.z)
      mesh.rotation.set(cube.rx, cube.ry, cube.rz)
      mesh.visible = !(cutaway && cube.z > -0.05)
    })
  })

  /* --------------------------- geometry -------------------------- */
  const key = recipe.vessel
  const vGeo = vesselGeometry(spec, key)
  const vCut = vesselCutGeometry(spec, key)
  const lGeo = liquidGeometry(spec, key)
  const lCut = liquidCutGeometry(spec, key)
  const hGeo = isGlass ? null : handleGeometry(spec, key)

  const labelYs = useMemo(() => {
    const topY = spec.floor + recipe.fill * (spec.maxFill - spec.floor)
    let y = spec.floor
    return recipe.layers.slice(0, SLOTS).map((_, i) => {
      const y1 = y + target.h[i] * (topY - spec.floor)
      const mid = (y + y1) / 2
      y = y1
      return mid
    })
  }, [recipe, spec, target])

  const sugarSlots = Array.from({ length: Math.min(recipe.sugar, 4) })
  const iceGeo = useMemo(() => iceCubeGeometry(), [])

  return (
    <group {...group}>
      <group ref={root} position={[0, saucer ? (isGlass ? 0.05 : 0.036) : 0, 0]}>
        {/* liquid first so the glass can refract it */}
        {layerMats.map((m, i) => (
          <mesh key={i} geometry={lGeo} material={m} />
        ))}
        <mesh ref={topRef} geometry={topGeometry()} material={topMat.mat} />

        <mesh geometry={vGeo} material={vesselMat} castShadow receiveShadow />
        {hGeo && <mesh geometry={hGeo} material={glazeSolid(glaze.glaze)} castShadow receiveShadow />}

        <group ref={cutFaces} visible={false}>
          <mesh geometry={vCut} material={sectionMat} />
          {layerMats.map((m, i) => (
            <mesh key={i} geometry={lCut} material={m} />
          ))}
        </group>

        {Array.from({ length: recipe.ice }).map((_, i) => (
          <mesh
            key={`${artKey}-${i}`}
            ref={(el: THREE.Mesh | null) => {
              iceRefs.current[i] = el
            }}
            geometry={iceGeo}
            material={M.ice()}
            position={[0, 4, 0]}
            castShadow
          />
        ))}

        {labels &&
          cutaway &&
          recipe.layers.slice(0, SLOTS).map((l, i) => (
            <Html key={l.label + i} position={[-innerR(spec, labelYs[i]) - 0.08, labelYs[i], 0.02]} center={false} zIndexRange={[20, 0]}>
              <div className="pointer-events-none flex -translate-x-full -translate-y-1/2 items-center gap-2 whitespace-nowrap pr-1 animate-[fadeIn_.6s_ease]">
                <span className="rounded-full bg-espresso/85 px-2.5 py-1 text-[11px] font-medium tracking-wide text-cream backdrop-blur">{l.label}</span>
                <span className="h-px w-8 bg-espresso/60" />
              </div>
            </Html>
          ))}
      </group>

      {saucer &&
        (isGlass ? (
          <Coaster />
        ) : (
          <group scale={recipe.vessel === 'demi' ? 0.62 : 1}>
            <mesh geometry={saucerGeometry()} material={saucerMat} receiveShadow castShadow />
            {spoon && <Spoon />}
            {beans && <SaucerBeans />}
          </group>
        ))}

      {sugarSlots.map((_, i) => (
        <SugarCube key={i} index={i} radius={isGlass ? 0.5 : 0.66} y={isGlass ? 0.05 : 0.07} />
      ))}

      {steam && <Steam position={[0, spec.H + 0.05, 0]} scale={spec.H < 0.8 ? 0.6 : 1} intensity={typeof steam === 'function' ? steam : 1} />}
    </group>
  )
}

/** Bevelled ice cube with a little melt wobble. */
function iceCubeGeometry() {
  const g = new RoundedBoxGeometry(0.2, 0.19, 0.21, 4, 0.035)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const w = 1 + Math.sin(x * 37 + y * 23) * 0.02 + Math.cos(z * 29 - x * 11) * 0.015
    p.setXYZ(i, x * w, y * w, z * w)
  }
  g.computeVertexNormals()
  return g
}

function Coaster() {
  const tex = useSurface('wood', 0.6)
  return (
    <group>
      <mesh position={[0, 0.025, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.62, 0.63, 0.05, 72]} />
        <meshPhysicalMaterial {...tex} roughness={1} clearcoat={0.3} clearcoatRoughness={0.3} />
      </mesh>
    </group>
  )
}

function SugarCube({ index, radius, y }: { index: number; radius: number; y: number }) {
  const ref = useRef<THREE.Mesh>(null)
  const st = useRef({ y: 2.2, vy: 0 })
  const a = 0.55 + index * 0.36
  useFrame((_, dt) => {
    const m = ref.current
    if (!m) return
    const s = st.current
    s.vy -= 9.8 * dt
    s.y += s.vy * dt
    const rest = y + 0.055
    if (s.y < rest) {
      s.y = rest
      s.vy = Math.abs(s.vy) > 0.5 ? -s.vy * 0.35 : 0
    }
    m.position.y = s.y
  })
  return (
    <RoundedBox
      ref={ref}
      args={[0.11, 0.11, 0.11]}
      radius={0.01}
      smoothness={2}
      position={[Math.cos(a) * radius, 2, Math.sin(a) * radius]}
      rotation={[0, a * 1.7, 0]}
      material={M.sugar()}
      castShadow
      receiveShadow
    />
  )
}
