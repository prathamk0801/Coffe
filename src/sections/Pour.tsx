import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { SceneCanvas } from '../three/SceneCanvas'
import { GroundShadow } from '../three/GroundShadow'
import { Tabletop } from '../three/Surfaces'
import { Drink } from '../three/Drink'
import { Kettle } from '../three/Kettle'
import { CUP, easeInOut, makeStreamMaterial, range } from '../three/shared'
import { C, type Recipe } from '../lib/drinks'
import { gsap } from '../lib/scroll'
import { scrollState } from '../store/useCoffeeStore'
import { SectionLabel } from '../components/Ui'
import { pointer } from '../lib/pointer'

const pourOver: Recipe = {
  vessel: 'cup',
  layers: [{ label: 'Pour-over', color: C.water, h: 1 }],
  art: 'none',
  ice: 0,
  sugar: 0,
  fill: 0,
}

const CUP_SCALE = 1.15
const CUP_Y = -1.1
const fillAt = (p: number) => easeInOut(range(p, 0.3, 0.88)) * 0.92

function PourScene() {
  const kettle = useRef<THREE.Group>(null)
  const tip = useRef<THREE.Object3D>(null)
  const stream = useRef<THREE.Mesh>(null)
  const ripple = useRef<THREE.Mesh>(null)
  const scene = useRef<THREE.Group>(null)
  const streamMat = useMemo(() => makeStreamMaterial('#3d1d0c'), [])
  const streamGeo = useMemo(() => new THREE.CylinderGeometry(0.028, 0.036, 1, 16, 40, true).translate(0, -0.5, 0), [])
  const tipW = useMemo(() => new THREE.Vector3(), [])
  const rippleMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#d9a878', transparent: true, opacity: 0, depthWrite: false }), [])

  useFrame((state, dt) => {
    const p = scrollState.pour
    const k = kettle.current
    if (!k) return
    // kettle enters, tilts, pours, returns
    const enter = easeInOut(range(p, 0.02, 0.22))
    const tiltIn = easeInOut(range(p, 0.18, 0.3))
    const tiltOut = easeInOut(range(p, 0.88, 0.98))
    k.position.set(THREE.MathUtils.lerp(4.2, 1.42, enter) + tiltOut * 1.5, THREE.MathUtils.lerp(3.4, 1.0, enter) + tiltOut * 0.8, 0)
    k.rotation.z = 0.62 * tiltIn * (1 - tiltOut) + Math.sin(state.clock.elapsedTime * 2) * 0.01 * tiltIn
    k.rotation.y = -0.25 * (1 - enter)

    // stream from spout tip to liquid surface
    tip.current?.getWorldPosition(tipW)
    const fill = fillAt(p)
    const surfaceY = CUP_Y + (0.036 + CUP.floor + fill * (CUP.maxFill - CUP.floor)) * CUP_SCALE
    const pouring = range(p, 0.27, 0.31) * (1 - range(p, 0.86, 0.9))
    const s = stream.current
    if (s) {
      const len = Math.max(0.01, tipW.y - surfaceY)
      s.position.set(tipW.x, tipW.y, tipW.z)
      s.scale.set(pouring, len, pouring)
      s.visible = pouring > 0.02
    }
    streamMat.uniforms.uTime.value = state.clock.elapsedTime

    const r = ripple.current
    if (r) {
      const t = (state.clock.elapsedTime * 1.6) % 1
      r.position.set(tipW.x, surfaceY + 0.004, tipW.z)
      r.scale.setScalar(0.05 + t * 0.35)
      rippleMat.opacity = (1 - t) * 0.6 * pouring
    }

    if (scene.current) scene.current.rotation.y = THREE.MathUtils.damp(scene.current.rotation.y, pointer.x * 0.25, 2, dt)
    state.camera.lookAt(0.35, 0.45, 0)
  })

  return (
    <group ref={scene}>
      <Kettle ref={kettle} tipRef={tip} scale={0.9} position={[4, 3, 0]} />
      <mesh ref={stream} geometry={streamGeo} material={streamMat} />
      <mesh ref={ripple} material={rippleMat} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.8, 1, 48]} />
      </mesh>
      <Drink
        recipe={pourOver}
        fill={() => fillAt(scrollState.pour)}
        position={[0, CUP_Y, 0]}
        scale={CUP_SCALE}
        ware="black"
        steam={() => range(scrollState.pour, 0.45, 0.9)}
      />
      <Tabletop kind="wood" y={CUP_Y} radius={3.4} tint="#6a4630" />
      <GroundShadow position={[0, CUP_Y + 0.004, 0]} opacity={0.55} scale={5} blur={2.4} far={3} color="#1a0d06" />
    </group>
  )
}

const STEPS = [
  { t: 'Bloom', d: 'A splash of 94° water wakes the grounds. Thirty seconds to breathe out CO₂.', m: '0:00 – 0:30' },
  { t: 'Spiral pour', d: 'Slow, steady circles from the centre out. The gooseneck keeps the flow thin as thread.', m: '0:30 – 2:15' },
  { t: 'Serve', d: 'Swirl, rest a moment, and drink while the aromatics are still loud.', m: '2:15 – 3:00' },
]

export function Pour() {
  const section = useRef<HTMLElement>(null)
  const [step, setStep] = useState(0)
  const bar = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.to({}, {
        scrollTrigger: {
          trigger: section.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: true,
          onUpdate: (self) => {
            scrollState.pour = self.progress
            const i = self.progress < 0.3 ? 0 : self.progress < 0.85 ? 1 : 2
            setStep((s) => (s === i ? s : i))
            if (bar.current) bar.current.style.transform = `scaleY(${self.progress})`
          },
        },
      })
    }, section)
    return () => ctx.revert()
  }, [])

  return (
    <section id="pour" ref={section} className="relative h-[320vh] bg-roast">
      <div className="sticky top-0 flex h-screen w-full overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_60%_at_60%_60%,#4a2715_0%,transparent_70%)]" />
        <SceneCanvas className="absolute inset-0 md:left-[30%]" camera={{ position: [0.5, 0.9, 6.4], fov: 34 }}>
          <PourScene />
        </SceneCanvas>

        <div className="relative z-10 flex w-full flex-col justify-center px-5 md:w-[42%] md:px-10">
          <SectionLabel n="01" className="text-caramel">
            The ritual
          </SectionLabel>
          <h2 className="mt-6 font-display text-5xl font-light leading-[0.95] tracking-tight text-cream md:text-7xl">
            Poured, <em className="text-caramel">not</em> rushed.
          </h2>

          <div className="mt-10 flex gap-6">
            <div className="relative w-px bg-crema/15">
              <div ref={bar} className="absolute inset-x-0 top-0 h-full origin-top bg-caramel" style={{ transform: 'scaleY(0)' }} />
            </div>
            <ol className="space-y-6">
              {STEPS.map((s, i) => (
                <li key={s.t} className={`transition-all duration-700 ${i === step ? 'opacity-100' : 'opacity-30'}`}>
                  <div className="flex items-baseline gap-3">
                    <span className="font-display text-sm italic text-caramel">0{i + 1}</span>
                    <h3 className="text-xl font-semibold text-cream md:text-2xl">{s.t}</h3>
                    <span className="text-xs tabular-nums text-crema/50">{s.m}</span>
                  </div>
                  <p
                    className={`max-w-sm overflow-hidden text-sm leading-relaxed text-crema/70 transition-all duration-700 ${i === step ? 'mt-2 max-h-24' : 'max-h-0'}`}
                  >
                    {s.d}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  )
}
