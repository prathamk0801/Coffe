import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { machineProgress, useCoffeeStore } from '../store/useCoffeeStore'
import { Drink } from './Drink'
import { Steam } from './Steam'
import { beanGeometry, DEMI, makeStreamMaterial } from './shared'
import { C } from '../content/menu'
import type { Recipe } from '../lib/drinks'
import { glazeSolid, M, noiseNormal } from './materials'
import { useSurface } from './Surfaces'

/* ------------------------------------------------------------------ */
/*  Timeline of the steam step (fractions of its duration)             */
/* ------------------------------------------------------------------ */
export const STEAM_END = 0.5 // wand off
const MOVE_START = 0.5 // pitcher lifts towards the cup
const TILT_START = 0.57
const POUR_START = 0.6
const POUR_END = 0.9
const RETURN_AT = 0.93

/*
 * Commercial two-group layout (machine-local units, y up, +z towards the viewer):
 * black hammertone side panels, a stainless slanted control panel with the cup warmer on top,
 * a black fascia with fluted knobs and a square gauge, two group heads, steam wands at both
 * ends, a hot-water spout, and a deep drip tray on tall chrome legs.
 *
 * The right group (x = GROUP_X) is the one that brews. For the milk pour the cup slides
 * forward out from under it (there is no free space beside it on a two-group), and the
 * pitcher pours from its right, clear of the group head.
 */
const BODY = '#1c1a19'
const W_IN = 2.2 // width between the side panels
const TRAY_Y = 0.43 // top of the drip-tray grate
const TRAY_FRONT = 0.86
const FASCIA_BOT = 1.0
const FASCIA_TOP = 1.34
const SLANT_FRONT_Z = 0.62
const SLANT_LOW = 1.38
const SLANT_BACK_Z = 0.2
const TOP_Y = 1.68
const GROUP_X = 0.45 // brewing group; the other one sits at -GROUP_X
const WAND_X = 0.86
const WAND_Z = 0.72

const CUP_HOME = new THREE.Vector3(GROUP_X, TRAY_Y, 0.3)
const CUP_SIDE = new THREE.Vector3(GROUP_X, TRAY_Y, 0.68)
const PITCHER_REST = new THREE.Vector3(WAND_X, TRAY_Y, WAND_Z)
const PITCHER_POUR = new THREE.Vector3(GROUP_X + 0.31, 0.74, 0.68)

/** A point on the slanted control panel: t = 0 at its front lip, 1 where it meets the cup warmer. */
const SLANT_RISE = TOP_Y - SLANT_LOW
const SLANT_RUN = SLANT_FRONT_Z - SLANT_BACK_Z
const SLANT_TILT = -(Math.PI / 2 - Math.atan2(SLANT_RISE, SLANT_RUN)) // turns a +z-facing part to face out of the slant
function onSlant(x: number, t: number, lift = 0.006): [number, number, number] {
  const n = Math.hypot(SLANT_RISE, SLANT_RUN)
  return [x, SLANT_LOW + SLANT_RISE * t + (SLANT_RUN / n) * lift, SLANT_FRONT_Z - SLANT_RUN * t + (SLANT_RISE / n) * lift]
}

const espressoRecipe: Recipe = {
  vessel: 'demi',
  layers: [
    { label: 'Espresso', color: C.espresso, h: 0.8 },
    { label: 'Crema', color: '#b06a35', h: 0.2, rough: 0.5 },
  ],
  art: 'none',
  ice: 0,
  sugar: 0,
  fill: 0,
}

const cortadoRecipe: Recipe = {
  vessel: 'demi',
  layers: [
    { label: 'Espresso', color: C.espresso, h: 0.42 },
    { label: 'Milk', color: C.milk, h: 0.34, rough: 0.6 },
    { label: 'Micro-foam', color: C.foam, h: 0.24, rough: 0.9 },
  ],
  art: 'heart',
  foam: '#94562b',
  ice: 0,
  sugar: 0,
  fill: 0,
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const smooth = (v: number) => v * v * (3 - 2 * v)

/* ------------------------------------------------------------------ */
/*  Canvas textures                                                    */
/* ------------------------------------------------------------------ */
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

function gaugeTexture(max: number, label: string, sweet: [number, number]) {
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

function badgeTexture() {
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
function knobLabel(lines: string[]) {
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
function keypadTexture() {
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
function grateAlpha() {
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

/* ------------------------------------------------------------------ */
/*  Geometry                                                           */
/* ------------------------------------------------------------------ */
/** Black knob with twelve rounded flutes round its rim, facing +z. */
function flutedKnobGeometry() {
  const g = new THREE.CylinderGeometry(0.066, 0.078, 0.085, 72, 1)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    if (Math.hypot(x, z) < 1e-5) continue
    const k = 1 + 0.08 * Math.pow(Math.abs(Math.cos(Math.atan2(z, x) * 6)), 0.6)
    p.setX(i, x * k)
    p.setZ(i, z * k)
  }
  g.computeVertexNormals()
  g.rotateX(Math.PI / 2)
  return g
}

/** Side profile of the fascia top: front lip, slanted control panel, flat cup warmer. Extruded across the width. */
function slantGeometry() {
  const s = new THREE.Shape()
  s.moveTo(-0.62, FASCIA_TOP)
  s.lineTo(SLANT_FRONT_Z, FASCIA_TOP)
  s.lineTo(SLANT_FRONT_Z, SLANT_LOW)
  s.lineTo(SLANT_BACK_Z, TOP_Y)
  s.lineTo(-0.62, TOP_Y)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: W_IN, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 })
  g.translate(0, 0, -W_IN / 2)
  g.rotateY(-Math.PI / 2) // shape x -> world z, extrusion -> world x
  return g
}

/** An upside-down espresso cup for the cup warmer (rim down, foot up). */
function warmerCupGeometry() {
  const pts = [
    [0.106, 0],
    [0.109, 0.008],
    [0.104, 0.04],
    [0.092, 0.085],
    [0.076, 0.118],
    [0.064, 0.128],
    [0.058, 0.136],
    [0, 0.136],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  return new THREE.LatheGeometry(pts, 40)
}

interface Placement {
  position: [number, number, number]
  rotation: [number, number, number]
  scale?: number
}

/** Many copies of one mesh in a single draw call; their placement never changes. */
function Instances({ geometry, material, at }: { geometry: THREE.BufferGeometry; material: THREE.Material; at: Placement[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const o = new THREE.Object3D()
    at.forEach(({ position, rotation, scale = 1 }, i) => {
      o.position.set(...position)
      o.rotation.set(...rotation)
      o.scale.setScalar(scale)
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [at])
  return <instancedMesh ref={ref} args={[geometry, material, at.length]} />
}

/** The knurled ribs round the grinder's burr collar. */
const RIBS: Placement[] = Array.from({ length: 24 }, (_, i) => {
  const a = (i / 24) * Math.PI * 2
  return { position: [Math.cos(a) * 0.212, 0, Math.sin(a) * 0.212], rotation: [0, -a, 0] }
})

export function EspressoMachine() {
  const mode = useCoffeeStore((s) => s.machine)
  const step = useCoffeeStore((s) => s.machineStep)
  const live = useRef({ mode, step })
  live.current = { mode, step }

  const st = useRef({ fill: 0, pressure: 0.2, burr: 0, grounds: 0, stream: 0, steam: 0, milkStream: 0, cupSteam: 0, led: 0 })
  const [pouring, setPouring] = useState(false)
  const [artKey, setArtKey] = useState(0)

  const brewNeedle = useRef<THREE.Group>(null)
  const knob = useRef<THREE.Group>(null)
  const dial = useRef<THREE.Group>(null)
  const burr = useRef<THREE.Group>(null)
  const hopperBeans = useRef<THREE.Group>(null)
  const streamL = useRef<THREE.Mesh>(null)
  const streamR = useRef<THREE.Mesh>(null)
  const milkStream = useRef<THREE.Mesh>(null)
  const cup = useRef<THREE.Group>(null)
  const pitcher = useRef<THREE.Group>(null)
  const milkTop = useRef<THREE.Mesh>(null)
  const groundsPile = useRef<THREE.Mesh>(null)
  const grounds = useRef<THREE.Points>(null)
  const brewLed = useRef<THREE.MeshStandardMaterial>(null)
  const heatLed = useRef<THREE.MeshStandardMaterial>(null)

  const streamMat = useMemo(() => makeStreamMaterial('#4a240f'), [])
  const milkMat = useMemo(() => makeStreamMaterial('#f3ebdd', '#d9c9ae'), [])
  const wood = useSurface('wood', 0.35)
  const walnut = useMemo(
    () => new THREE.MeshPhysicalMaterial({ ...wood, color: '#7a4a2c', roughness: 1, clearcoat: 0.6, clearcoatRoughness: 0.22 }),
    [wood],
  )
  const steelDS = useMemo(() => {
    const m = M.steel().clone()
    m.side = THREE.DoubleSide
    return m
  }, [])
  /** Hammertone powder coat for the side panels and base: the same black, with a coarser dimple. */
  const hammer = useMemo(() => {
    const m = M.powder(BODY).clone()
    const n = noiseNormal('peel').clone()
    n.repeat.set(6, 6)
    n.needsUpdate = true
    m.normalMap = n
    m.normalScale = new THREE.Vector2(0.2, 0.2)
    m.roughness = 0.6
    return m
  }, [])
  const grate = useMemo(() => {
    const m = M.steel().clone()
    m.alphaMap = grateAlpha()
    m.alphaTest = 0.5
    return m
  }, [])
  const streamGeo = useMemo(() => new THREE.CylinderGeometry(0.012, 0.016, 1, 12, 24, true).translate(0, -0.5, 0), [])
  const milkGeo = useMemo(() => new THREE.CylinderGeometry(0.016, 0.022, 1, 12, 24, true).translate(0, -0.5, 0), [])
  const brewGauge = useMemo(() => gaugeTexture(16, 'PUMP', [8, 10]), [])
  const badge = useMemo(() => badgeTexture(), [])
  const keypad = useMemo(() => keypadTexture(), [])
  const steamLabel = useMemo(() => knobLabel(['STEAM']), [])
  const waterLabel = useMemo(() => knobLabel(['HOT', 'WATER']), [])
  const knobGeo = useMemo(() => flutedKnobGeometry(), [])
  const slantGeo = useMemo(() => slantGeometry(), [])
  const warmerCup = useMemo(() => warmerCupGeometry(), [])
  const ribGeo = useMemo(() => new THREE.BoxGeometry(0.012, 0.09, 0.02), [])
  // own copy: instanced and plain meshes need different shaders, and sharing one material
  // between them makes three switch it back and forth every frame
  const ribMat = useMemo(() => M.chrome().clone(), [])

  const groundsGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const n = 90
    const pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 0.08
      pos[i * 3 + 1] = Math.random()
      pos[i * 3 + 2] = (Math.random() - 0.5) * 0.08
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return g
  }, [])

  const hopperBeans3d = useMemo(
    () =>
      Array.from({ length: 30 }, () => {
        const a = Math.random() * Math.PI * 2
        const r = Math.random() * 0.2
        const y = Math.random() * 0.34
        const flare = 0.6 + y * 1.6 // the hopper widens towards the top
        return {
          position: [Math.cos(a) * r * flare, 0.06 + y, Math.sin(a) * r * flare],
          rotation: [Math.random() * 6, Math.random() * 6, Math.random() * 6],
          scale: 0.16,
        } satisfies Placement
      }),
    [],
  )

  const tmp = useMemo(() => new THREE.Vector3(), [])

  useFrame((state, dt) => {
    const s = st.current
    const { mode: m, step: k } = live.current
    const p = m === 'idle' ? 0 : machineProgress()
    const t = state.clock.elapsedTime
    const steaming = m === 'steaming' && p < STEAM_END
    const k1 = 1 - Math.exp(-6 * dt)

    /* ---------------- gauge, knob & lights ---------------- */
    const brewP = m === 'brewing' ? (p < 0.1 ? 3 + p * 60 : p > 0.92 ? 1 : 9 + Math.sin(t * 9) * 0.2) : 0.15
    s.pressure = THREE.MathUtils.damp(s.pressure, brewP, 3, dt)
    if (brewNeedle.current) brewNeedle.current.rotation.z = -(Math.PI * 0.75 + (s.pressure / 16) * Math.PI * 1.5)
    if (knob.current) knob.current.rotation.z = THREE.MathUtils.damp(knob.current.rotation.z, steaming ? -2.2 : 0, 6, dt)
    // the keypad LED over the working group blinks while the shot runs, like a volumetric doser
    s.led = THREE.MathUtils.damp(s.led, m === 'brewing' && p < 0.92 ? 1 : 0, 10, dt)
    if (brewLed.current) brewLed.current.emissiveIntensity = 0.25 + s.led * (1.6 + Math.sin(t * 8) * 0.8)
    if (heatLed.current) heatLed.current.emissiveIntensity = steaming ? 1.6 + Math.sin(t * 6) * 0.6 : 0.7

    /* ---------------- grinder ---------------- */
    const grinding = m === 'grinding' && p < 0.95
    s.burr = THREE.MathUtils.damp(s.burr, grinding ? 26 : 0, 4, dt)
    if (burr.current) burr.current.rotation.y += s.burr * dt
    if (dial.current) dial.current.rotation.z = THREE.MathUtils.damp(dial.current.rotation.z, k >= 1 || m === 'grinding' ? -0.9 : 0, 5, dt)
    if (hopperBeans.current) {
      const j = grinding ? 0.01 : 0
      hopperBeans.current.position.set((Math.random() - 0.5) * j, -(m === 'grinding' ? p : k >= 1 ? 1 : 0) * 0.04 + (Math.random() - 0.5) * j, (Math.random() - 0.5) * j)
      hopperBeans.current.rotation.y += s.burr * dt * 0.04
    }
    if (grounds.current) {
      const pos = grounds.current.geometry.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - dt * 2.4
        if (y < 0) y += 1
        pos.setY(i, y)
      }
      pos.needsUpdate = true
      grounds.current.visible = grinding
    }
    if (groundsPile.current) {
      const target = m === 'grinding' ? Math.max(0.01, p) : k === 1 ? 1 : 0.01
      groundsPile.current.scale.y = THREE.MathUtils.damp(groundsPile.current.scale.y, target, 3, dt)
    }

    /* ---------------- brew ---------------- */
    let fill = 0
    if (k >= 3) fill = 0.9
    else if (m === 'steaming') fill = 0.48 + 0.42 * smooth(clamp01((p - POUR_START) / (POUR_END - POUR_START)))
    else if (k >= 2) fill = 0.48
    else if (m === 'brewing') fill = 0.48 * smooth(clamp01((p - 0.1) / 0.8))
    s.fill = fill
    s.stream = THREE.MathUtils.damp(s.stream, m === 'brewing' && p > 0.08 && p < 0.9 ? 1 : 0, 8, dt)
    const liquidY = (f: number) => CUP_HOME.y + (DEMI.floor + f * (DEMI.maxFill - DEMI.floor)) * 0.44
    const cupTop = liquidY(fill)
    for (const r of [streamL, streamR]) {
      if (!r.current) continue
      r.current.visible = s.stream > 0.05
      r.current.scale.set(s.stream, Math.max(0.01, 0.73 - cupTop), s.stream)
    }
    streamMat.uniforms.uTime.value = t
    milkMat.uniforms.uTime.value = t

    // cup slides forward out from under the group head for the milk pour
    if (cup.current) cup.current.position.lerp(m === 'steaming' || k >= 3 ? CUP_SIDE : CUP_HOME, 1 - Math.exp(-3 * dt))

    /* ---------------- steam & pour ---------------- */
    s.steam = THREE.MathUtils.damp(s.steam, steaming ? 1 : 0, 3, dt)
    const lifting = m === 'steaming' && p > MOVE_START && p < RETURN_AT
    const tilting = m === 'steaming' && p > TILT_START && p < POUR_END
    if (pitcher.current) {
      pitcher.current.position.lerp(lifting ? PITCHER_POUR : PITCHER_REST, k1)
      pitcher.current.rotation.z = THREE.MathUtils.damp(pitcher.current.rotation.z, tilting ? 0.95 : 0, 6, dt) + (steaming ? Math.sin(t * 30) * 0.012 : 0)
    }
    if (milkTop.current) {
      milkTop.current.position.y = THREE.MathUtils.damp(milkTop.current.position.y, steaming ? 0.25 : m === 'steaming' || k >= 3 ? 0.06 : 0.2, 2, dt)
      milkTop.current.visible = (pitcher.current?.rotation.z ?? 0) < 0.25 && milkTop.current.position.y > 0.08
    }
    s.milkStream = THREE.MathUtils.damp(s.milkStream, m === 'steaming' && p > POUR_START && p < POUR_END ? 1 : 0, 10, dt)
    if (milkStream.current) {
      milkStream.current.visible = s.milkStream > 0.05
      tmp.copy(cup.current?.position ?? CUP_SIDE)
      milkStream.current.position.set(tmp.x - 0.01, 0.83, tmp.z)
      milkStream.current.scale.set(s.milkStream, Math.max(0.01, 0.83 - cupTop), s.milkStream)
    }
    s.cupSteam = THREE.MathUtils.damp(s.cupSteam, fill > 0.05 ? 0.35 + (k >= 3 ? 0.35 : 0) : 0, 1.5, dt)

    const want = k >= 3 || (m === 'steaming' && p > TILT_START)
    if (want !== pouring) {
      setPouring(want)
      if (want) setArtKey(Date.now())
    }
  })

  return (
    <group>
      {/* ================= MACHINE ================= */}
      <group position={[0.1, 0, 0]}>
        {/* tall chrome legs with rubber feet */}
        {[-1.0, 1.0].flatMap((x) =>
          [-0.45, 0.62].map((z) => (
            <group key={`${x}${z}`} position={[x, 0, z]}>
              <mesh position={[0, 0.11, 0]} castShadow>
                <cylinderGeometry args={[0.062, 0.062, 0.18, 32]} />
                <primitive object={M.chrome()} attach="material" />
              </mesh>
              <mesh position={[0, 0.01, 0]}>
                <cylinderGeometry args={[0.058, 0.06, 0.02, 32]} />
                <primitive object={M.rubber()} attach="material" />
              </mesh>
            </group>
          )),
        )}

        {/* base: deep, so the cup can slide forward from under the group */}
        <RoundedBox args={[2.4, 0.22, 1.46]} radius={0.03} smoothness={4} position={[0, 0.31, 0.13]} castShadow receiveShadow>
          <primitive object={hammer} attach="material" />
        </RoundedBox>
        {/* badge: chrome frame, black plate */}
        <RoundedBox args={[0.66, 0.135, 0.01]} radius={0.02} position={[0, 0.31, TRAY_FRONT + 0.002]}>
          <primitive object={M.chrome()} attach="material" />
        </RoundedBox>
        <RoundedBox args={[0.62, 0.11, 0.01]} radius={0.016} position={[0, 0.31, TRAY_FRONT + 0.006]}>
          <primitive object={M.darkPlastic()} attach="material" />
        </RoundedBox>
        <mesh position={[0, 0.31, TRAY_FRONT + 0.012]}>
          <planeGeometry args={[0.5, 0.094]} />
          <meshStandardMaterial map={badge} transparent roughness={0.5} />
        </mesh>

        {/* drip tray: dark pan, punched steel grate, rounded chrome lip */}
        <mesh position={[0, TRAY_Y - 0.008, 0.38]} receiveShadow>
          <boxGeometry args={[W_IN, 0.012, 0.94]} />
          <meshStandardMaterial color="#0d0b0a" roughness={0.9} />
        </mesh>
        <mesh position={[0, TRAY_Y, 0.38]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[W_IN, 0.94]} />
          <primitive object={grate} attach="material" />
        </mesh>
        <RoundedBox args={[2.34, 0.06, 0.07]} radius={0.028} smoothness={5} position={[0, TRAY_Y + 0.005, TRAY_FRONT - 0.02]} castShadow>
          <primitive object={M.chrome()} attach="material" />
        </RoundedBox>

        {/* hammertone side panels */}
        {[-1, 1].map((sx) => (
          <RoundedBox key={sx} args={[0.1, 1.28, 1.24]} radius={0.02} smoothness={4} position={[sx * 1.15, 1.06, 0]} castShadow receiveShadow>
            <primitive object={hammer} attach="material" />
          </RoundedBox>
        ))}

        {/* work area: back wall with a stainless splash, group columns */}
        <mesh position={[0, 0.715, -0.35]} castShadow>
          <boxGeometry args={[W_IN, 0.57, 0.5]} />
          <primitive object={M.powder(BODY)} attach="material" />
        </mesh>
        <mesh position={[0, 0.715, -0.099]}>
          <planeGeometry args={[W_IN, 0.57]} />
          <primitive object={M.steel()} attach="material" />
        </mesh>
        {[-GROUP_X, GROUP_X].map((gx) => (
          <mesh key={gx} position={[gx, 0.79, 0.0]} castShadow>
            <boxGeometry args={[0.3, 0.42, 0.2]} />
            <primitive object={M.steel()} attach="material" />
          </mesh>
        ))}

        {/* fascia band: knobs + square gauge */}
        <RoundedBox args={[W_IN, FASCIA_TOP - FASCIA_BOT, 0.72]} radius={0.02} smoothness={4} position={[0, (FASCIA_BOT + FASCIA_TOP) / 2, 0.26]} castShadow>
          <primitive object={M.powder(BODY)} attach="material" />
        </RoundedBox>
        <SquareGauge position={[0, 1.17, SLANT_FRONT_Z]} tex={brewGauge} needle={brewNeedle} />
        {(
          [
            [-0.9, steamLabel],
            [-0.62, steamLabel],
            [0.62, waterLabel],
          ] as const
        ).map(([x, label]) => (
          <Knob key={x} position={[x, 1.17, SLANT_FRONT_Z]} geo={knobGeo} label={label} />
        ))}
        {/* the steam knob over the working wand turns while it steams */}
        <Knob position={[0.9, 1.17, SLANT_FRONT_Z]} geo={knobGeo} label={steamLabel} spin={knob} />

        {/* stainless slanted control panel + cup warmer */}
        <mesh geometry={slantGeo} castShadow receiveShadow>
          <primitive object={M.steel()} attach="material" />
        </mesh>
        <mesh position={[0, FASCIA_TOP + 0.004, SLANT_FRONT_Z + 0.012]}>
          <boxGeometry args={[W_IN, 0.012, 0.01]} />
          <meshStandardMaterial color="#141110" roughness={0.6} />
        </mesh>
        <group position={onSlant(0, 0.5)} rotation={[SLANT_TILT, 0, 0]}>
          {/* keypads over each group, a status LED beside each */}
          {[-GROUP_X, GROUP_X].map((gx) => (
            <group key={gx} position={[gx, 0, 0]}>
              <RoundedBox args={[0.4, 0.13, 0.014]} radius={0.01}>
                <meshStandardMaterial color="#0f0d0c" roughness={0.5} />
              </RoundedBox>
              <mesh position={[0, 0, 0.0075]}>
                <planeGeometry args={[0.37, 0.093]} />
                <meshStandardMaterial map={keypad} roughness={0.55} />
              </mesh>
              <mesh position={[0.235, 0, 0.004]}>
                <circleGeometry args={[0.012, 20]} />
                {gx === GROUP_X ? (
                  <meshStandardMaterial ref={brewLed} color="#3a1406" emissive="#ff6a2a" emissiveIntensity={0.25} toneMapped={false} />
                ) : (
                  <meshStandardMaterial color="#3a1406" emissive="#ff6a2a" emissiveIntensity={0.25} toneMapped={false} />
                )}
              </mesh>
            </group>
          ))}
          {/* red rocker power switch */}
          <group position={[-0.88, 0.01, 0]}>
            <RoundedBox args={[0.1, 0.075, 0.016]} radius={0.006}>
              <meshStandardMaterial color="#121010" roughness={0.5} />
            </RoundedBox>
            <RoundedBox args={[0.075, 0.05, 0.026]} radius={0.008} position={[0, 0, 0.012]} rotation={[0.12, 0, 0]}>
              <meshPhysicalMaterial color="#c42319" emissive="#ff2a1a" emissiveIntensity={0.25} roughness={0.3} clearcoat={1} />
            </RoundedBox>
          </group>
          {/* ready (green) and heating (orange) lamps */}
          <mesh position={[0.72, 0.01, 0.006]} scale={[1, 1, 0.5]}>
            <sphereGeometry args={[0.019, 20, 12]} />
            <meshStandardMaterial color="#1e5a2a" emissive="#4cff7a" emissiveIntensity={0.9} toneMapped={false} />
          </mesh>
          <mesh position={[0.84, 0.01, 0.006]} scale={[1, 1, 0.5]}>
            <sphereGeometry args={[0.019, 20, 12]} />
            <meshStandardMaterial ref={heatLed} color="#6a2a06" emissive="#ff8a2a" emissiveIntensity={0.7} toneMapped={false} />
          </mesh>
        </group>
        {/* cup warmer: chrome rails and a row of upturned cups */}
        {[SLANT_BACK_Z - 0.03, -0.58].map((z) => (
          <mesh key={z} position={[0, TOP_Y + 0.025, z]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.012, 0.012, W_IN - 0.04, 12]} />
            <primitive object={M.chrome()} attach="material" />
          </mesh>
        ))}
        {Array.from({ length: 6 }, (_, i) => (
          <group key={i} position={[-0.85 + i * 0.34, TOP_Y + 0.004, -0.2]} rotation={[0, 0.4 + i * 0.7, 0]}>
            <mesh geometry={warmerCup} castShadow>
              <primitive object={glazeSolid('#f3f0ea')} attach="material" />
            </mesh>
            <mesh position={[0.1, 0.07, 0]} rotation={[0, 0, Math.PI / 2]}>
              <torusGeometry args={[0.032, 0.009, 10, 20, Math.PI]} />
              <primitive object={glazeSolid('#f3f0ea')} attach="material" />
            </mesh>
          </group>
        ))}

        {/* group heads (the right one brews) */}
        {[-GROUP_X, GROUP_X].map((gx) => (
          <group key={gx}>
            <mesh position={[gx, 1.0, 0.3]}>
              <cylinderGeometry args={[0.18, 0.21, 0.14, 48]} />
              <primitive object={M.chrome()} attach="material" />
            </mesh>
            <mesh position={[gx, 0.89, 0.3]}>
              <cylinderGeometry args={[0.215, 0.215, 0.06, 48]} />
              <primitive object={M.chrome()} attach="material" />
            </mesh>
            {[-0.06, 0.06].map((x) => (
              <mesh key={x} position={[gx + x, 0.76, 0.3]}>
                <cylinderGeometry args={[0.022, 0.014, 0.06, 12]} />
                <primitive object={M.steel()} attach="material" />
              </mesh>
            ))}
            <Portafilter position={[gx, 0, 0.3]} />
          </group>
        ))}
        <mesh ref={streamL} geometry={streamGeo} material={streamMat} position={[GROUP_X - 0.06, 0.73, 0.3]} />
        <mesh ref={streamR} geometry={streamGeo} material={streamMat} position={[GROUP_X + 0.06, 0.73, 0.3]} />

        {/* hot-water spout */}
        <mesh position={[0.68, 0.93, 0.22]}>
          <cylinderGeometry args={[0.018, 0.018, 0.14, 14]} />
          <primitive object={M.chrome()} attach="material" />
        </mesh>
        <mesh position={[0.68, 0.85, 0.22]}>
          <cylinderGeometry args={[0.026, 0.02, 0.04, 16]} />
          <primitive object={M.steel()} attach="material" />
        </mesh>

        {/* espresso cup */}
        <group ref={cup} position={CUP_HOME.toArray()}>
          <Drink
            recipe={pouring ? cortadoRecipe : espressoRecipe}
            fill={() => st.current.fill}
            artKey={artKey}
            artDelay={0.9}
            artDuration={2.2}
            saucer={false}
            scale={0.44}
            ware="white"
          />
          <Steam position={[0, 0.3, 0]} scale={0.32} intensity={() => st.current.cupSteam} count={2} />
        </group>
        <mesh ref={milkStream} geometry={milkGeo} material={milkMat} visible={false} />

        {/* steam wands at both ends; the right one steams + its pitcher */}
        <SteamWand x={-WAND_X} />
        <SteamWand x={WAND_X} />
        <group ref={pitcher} position={PITCHER_REST.toArray()}>
          <mesh position={[0, 0.16, 0]} castShadow>
            <cylinderGeometry args={[0.12, 0.15, 0.32, 40, 1, true]} />
            <primitive object={steelDS} attach="material" />
          </mesh>
          <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.15, 40]} />
            <primitive object={M.steel()} attach="material" />
          </mesh>
          <mesh position={[0, 0.32, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.12, 0.006, 8, 48]} />
            <primitive object={M.steel()} attach="material" />
          </mesh>
          <mesh position={[0.14, 0.17, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <torusGeometry args={[0.075, 0.016, 10, 24, Math.PI]} />
            <primitive object={M.steel()} attach="material" />
          </mesh>
          <mesh ref={milkTop} position={[0, 0.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.122, 40]} />
            <meshPhysicalMaterial color="#f4ede1" roughness={0.85} sheen={0.6} sheenColor="#ffffff" />
          </mesh>
        </group>
        <Steam position={[WAND_X, 0.78, WAND_Z]} scale={0.55} intensity={() => st.current.steam} count={3} />
      </group>

      {/* ================= GRINDER ================= */}
      <group position={[-1.75, 0, 0.1]}>
        <RoundedBox args={[0.75, 0.16, 0.75]} radius={0.05} smoothness={5} position={[0, 0.08, 0]} castShadow receiveShadow>
          <primitive object={M.powder(BODY)} attach="material" />
        </RoundedBox>
        <RoundedBox args={[0.56, 1.2, 0.56]} radius={0.08} smoothness={6} position={[0, 0.96, -0.08]} castShadow>
          <primitive object={M.powder(BODY)} attach="material" />
        </RoundedBox>
        <RoundedBox args={[0.58, 0.07, 0.58]} radius={0.02} position={[0, 0.39, -0.08]}>
          <primitive object={walnut} attach="material" />
        </RoundedBox>
        {/* grind-size dial */}
        <group position={[0, 1.22, 0.2]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.1, 0.1, 0.012, 40]} />
            <primitive object={M.chrome()} attach="material" />
          </mesh>
          <group ref={dial}>
            <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.03]} castShadow>
              <cylinderGeometry args={[0.075, 0.08, 0.05, 32]} />
              <primitive object={walnut} attach="material" />
            </mesh>
            <mesh position={[0, 0.05, 0.056]}>
              <boxGeometry args={[0.008, 0.03, 0.002]} />
              <meshStandardMaterial color="#e9dcc6" />
            </mesh>
          </group>
        </group>
        {/* spout */}
        <mesh position={[0, 0.8, 0.24]} rotation={[0.45, 0, 0]}>
          <cylinderGeometry args={[0.035, 0.045, 0.16, 20]} />
          <primitive object={M.chrome()} attach="material" />
        </mesh>
        <points ref={grounds} geometry={groundsGeo} position={[0, 0.48, 0.3]} scale={[1, 0.26, 1]}>
          <pointsMaterial color="#4f2914" size={0.02} sizeAttenuation />
        </points>
        {/* dosing cup on its fork */}
        <mesh position={[0, 0.3, 0.3]} castShadow>
          <cylinderGeometry args={[0.13, 0.115, 0.24, 40, 1, true]} />
          <primitive object={steelDS} attach="material" />
        </mesh>
        <mesh position={[0, 0.181, 0.3]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.115, 40]} />
          <primitive object={M.steel()} attach="material" />
        </mesh>
        <mesh ref={groundsPile} position={[0, 0.19, 0.3]} scale={[1, 0.01, 1]}>
          <sphereGeometry args={[0.118, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#45220f" roughness={1} />
        </mesh>
        {/* burr collar */}
        <group ref={burr} position={[0, 1.6, -0.08]}>
          <mesh>
            <cylinderGeometry args={[0.2, 0.22, 0.1, 48]} />
            <primitive object={M.steel()} attach="material" />
          </mesh>
          <Instances geometry={ribGeo} material={ribMat} at={RIBS} />
        </group>
        {/* hopper */}
        <group position={[0, 1.65, -0.08]}>
          <mesh position={[0, 0.3, 0]} renderOrder={3}>
            <cylinderGeometry args={[0.32, 0.15, 0.6, 48, 1, true]} />
            <primitive object={M.thinGlass()} attach="material" />
          </mesh>
          <mesh position={[0, 0.62, 0]} castShadow>
            <cylinderGeometry args={[0.335, 0.335, 0.05, 48]} />
            <primitive object={M.powder(BODY)} attach="material" />
          </mesh>
          <mesh position={[0, 0.67, 0]}>
            <sphereGeometry args={[0.04, 20, 12]} />
            <primitive object={walnut} attach="material" />
          </mesh>
          <group ref={hopperBeans}>
            <Instances geometry={beanGeometry()} material={M.beanSolid()} at={hopperBeans3d} />
          </group>
        </group>
      </group>

      {/* ================= HOTSPOT ANCHORS ================= */}
      <HotspotAnchors />
    </group>
  )
}

/** Square chrome-bezel pressure gauge set into the fascia. */
function SquareGauge({ position, tex, needle }: { position: [number, number, number]; tex: THREE.Texture; needle: RefObject<THREE.Group | null> }) {
  return (
    <group position={position}>
      <RoundedBox args={[0.22, 0.22, 0.03]} radius={0.012} smoothness={4}>
        <primitive object={M.chrome()} attach="material" />
      </RoundedBox>
      <mesh position={[0, 0, 0.0155]}>
        <planeGeometry args={[0.185, 0.185]} />
        <meshStandardMaterial color="#efe9df" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.016]}>
        <circleGeometry args={[0.088, 64]} />
        <meshStandardMaterial map={tex} roughness={0.45} />
      </mesh>
      <group ref={needle} position={[0, 0, 0.02]}>
        <mesh position={[0.03, 0, 0]}>
          <boxGeometry args={[0.07, 0.005, 0.003]} />
          <meshStandardMaterial color="#c4532a" />
        </mesh>
      </group>
      <mesh position={[0, 0, 0.022]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 0.006, 16]} />
        <meshStandardMaterial color="#1a1412" />
      </mesh>
      <mesh position={[0, 0, 0.025]}>
        <planeGeometry args={[0.185, 0.185]} />
        <meshPhysicalMaterial transparent opacity={0.1} roughness={0.02} clearcoat={1} color="#ffffff" depthWrite={false} />
      </mesh>
    </group>
  )
}

/** Fluted black knob with a printed white cap; `spin` (optional) is the group the animation turns. */
function Knob({ position, geo, label, spin }: { position: [number, number, number]; geo: THREE.BufferGeometry; label: THREE.Texture; spin?: RefObject<THREE.Group | null> }) {
  return (
    <group position={position} scale={1.25}>
      <mesh position={[0, 0, 0.006]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.07, 0.07, 0.012, 32]} />
        <primitive object={M.chrome()} attach="material" />
      </mesh>
      <group ref={spin}>
        <mesh geometry={geo} position={[0, 0, 0.055]} castShadow>
          <primitive object={M.darkPlastic()} attach="material" />
        </mesh>
        <mesh position={[0, 0, 0.0985]}>
          <circleGeometry args={[0.045, 40]} />
          <meshStandardMaterial map={label} roughness={0.35} />
        </mesh>
      </group>
    </group>
  )
}

/** Portafilter: basket under the group, black handle angled out to the front-left, chrome end cap. */
function Portafilter({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[0, -0.5, 0]}>
      <mesh position={[0, 0.83, 0]}>
        <cylinderGeometry args={[0.2, 0.16, 0.08, 48]} />
        <primitive object={M.steel()} attach="material" />
      </mesh>
      <mesh position={[0, 0.84, 0.26]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.03, 0.03, 0.14, 16]} />
        <primitive object={M.steel()} attach="material" />
      </mesh>
      <mesh position={[0, 0.85, 0.52]} rotation={[Math.PI / 2 - 0.08, 0, 0]} castShadow>
        <capsuleGeometry args={[0.045, 0.36, 8, 20]} />
        <primitive object={M.darkPlastic()} attach="material" />
      </mesh>
      <mesh position={[0, 0.87, 0.77]} castShadow>
        <sphereGeometry args={[0.052, 24, 16]} />
        <primitive object={M.chrome()} attach="material" />
      </mesh>
    </group>
  )
}

/** Screen-space positions of the three step markers, written every frame for the DOM overlay. */
export const hotspotScreen = [0, 1, 2].map(() => ({ x: 0, y: 0, on: false }))
const ANCHORS: [number, number, number][] = [
  [-1.75, 0.62, 0.62], // grinder dosing cup
  [0.1 + GROUP_X, 0.98, 0.8], // brewing group head
  [0.1 + 0.9, 1.17, 0.74], // steam knob over the working wand
]

function HotspotAnchors() {
  const refs = useRef<(THREE.Object3D | null)[]>([])
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld()
    refs.current.forEach((o, i) => {
      if (!o) return
      o.getWorldPosition(v).project(camera)
      const h = hotspotScreen[i]
      h.x = (v.x * 0.5 + 0.5) * size.width
      h.y = (-v.y * 0.5 + 0.5) * size.height
      h.on = v.z < 1
    })
  })
  return (
    <>
      {ANCHORS.map((p, i) => (
        <object3D key={i} position={p} ref={(o) => void (refs.current[i] = o)} />
      ))}
    </>
  )
}

/** Steam wand out from under the fascia: chrome arm, black rubber grip, thin tip down into the pitcher. */
function SteamWand({ x }: { x: number }) {
  const geo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, 1.0, 0.48),
      new THREE.Vector3(x, 0.96, 0.62),
      new THREE.Vector3(x, 0.88, WAND_Z),
      new THREE.Vector3(x, 0.62, WAND_Z),
    ])
    return new THREE.TubeGeometry(curve, 48, 0.017, 14, false)
  }, [x])
  return (
    <group>
      <mesh geometry={geo} castShadow>
        <primitive object={M.chrome()} attach="material" />
      </mesh>
      <mesh position={[x, 1.0, 0.48]}>
        <sphereGeometry args={[0.032, 20, 12]} />
        <primitive object={M.chrome()} attach="material" />
      </mesh>
      <mesh position={[x, 0.82, WAND_Z]} castShadow>
        <cylinderGeometry args={[0.028, 0.026, 0.1, 20]} />
        <primitive object={M.rubber()} attach="material" />
      </mesh>
      <mesh position={[x, 0.615, WAND_Z]}>
        <sphereGeometry args={[0.02, 16, 10]} />
        <primitive object={M.chrome()} attach="material" />
      </mesh>
    </group>
  )
}
