import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Float } from '@react-three/drei'
import * as THREE from 'three'
import { ArrowDown, ArrowUpRight } from 'lucide-react'
import { SceneCanvas } from '../three/SceneCanvas'
import { GroundShadow } from '../three/GroundShadow'
import { Tabletop } from '../three/Surfaces'
import { Drink } from '../three/Drink'
import { FallingBeans } from '../three/Beans'
import { MENU } from '../lib/drinks'
import { motion } from '../lib/motion'
import { pointer } from '../lib/pointer'
import { gsap, scrollToId } from '../lib/scroll'
import { scrollState, useCoffeeStore } from '../store/useCoffeeStore'
import { range } from '../three/shared'
import { calibration } from '../lib/warmup'

const latte = MENU[0].recipe

function HeroScene() {
  const loaded = useCoffeeStore((s) => s.loaded)
  const tilt = useRef<THREE.Group>(null)
  const spin = useRef<THREE.Group>(null)
  const intro = useRef<THREE.Group>(null)
  const s = useRef({ scale: 0 })
  const mobile = useThree((st) => st.size.width < 768)

  useFrame((state, dt) => {
    const still = motion.reduced
    s.current.scale = still ? Number(loaded) : THREE.MathUtils.damp(s.current.scale, loaded ? 1 : 0, 3, dt)
    if (intro.current) {
      const shown = calibration.running ? 1 : s.current.scale
      intro.current.scale.setScalar(Math.max(0.0001, shown * (mobile ? 0.62 : 1)))
      intro.current.rotation.y = (1 - s.current.scale) * -2.2
    }
    // slow, product-turntable pace: realism reads as restraint
    if (spin.current && !still) spin.current.rotation.y += dt * 0.12
    if (tilt.current && !still) {
      tilt.current.rotation.x = THREE.MathUtils.damp(tilt.current.rotation.x, -pointer.y * 0.22, 3, dt)
      tilt.current.rotation.z = THREE.MathUtils.damp(tilt.current.rotation.z, -pointer.x * 0.18, 3, dt)
      tilt.current.position.x = THREE.MathUtils.damp(tilt.current.position.x, pointer.x * 0.15, 2, dt)
    }
    // telephoto framing (fov 22 from 1.475x further back than the old fov 32): same cup size and
    // angle, but flatter perspective, like a long product lens. 1.475 = tan(16°) / tan(11°)
    state.camera.position.y = THREE.MathUtils.damp(state.camera.position.y, 3.76 - scrollState.hero * 1.03, 3, dt)
    state.camera.lookAt(0, -0.15, 0)
  })

  return (
    <>
      <group ref={intro}>
        <group ref={tilt}>
          <Float speed={motion.reduced ? 0 : 1.2} rotationIntensity={0.08} floatIntensity={0.18} floatingRange={[-0.05, 0.05]}>
            <group ref={spin}>
              <Drink recipe={latte} ware="white" spoon beans position={[0, -0.9, 0]} scale={1.22} steam artKey={loaded ? 1 : 0} artDelay={0.9} artDuration={3.6} />
            </group>
          </Float>
        </group>
      </group>
      <FallingBeans progress={() => range(scrollState.hero, 0.02, 0.85)} target={[0, 0.25, 0]} />
      <Tabletop kind="wood" y={-1.32} radius={3.6} tint="#5a3c2a" />
      {/* the cup hovers ~0.42 above the table (plus the float), so the contact layer reaches further */}
      <GroundShadow position={[0, -1.31, 0]} opacity={0.5} scale={5} blur={3} far={2.6} contactFar={0.6} color="#1a0d06" />
    </>
  )
}

export function Hero() {
  const section = useRef<HTMLElement>(null)
  const loaded = useCoffeeStore((s) => s.loaded)

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.to({}, {
        scrollTrigger: {
          trigger: section.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: true,
          onUpdate: (self) => (scrollState.hero = self.progress),
        },
      })
      gsap.to('.hero-title', {
        yPercent: -25,
        letterSpacing: '0.02em',
        ease: 'none',
        scrollTrigger: { trigger: section.current, start: 'top top', end: 'bottom bottom', scrub: true },
      })
      gsap.to('.hero-hint', {
        opacity: 0,
        y: 20,
        scrollTrigger: { trigger: section.current, start: 'top top', end: '15% top', scrub: true },
      })
      gsap.fromTo(
        '.hero-drop',
        { opacity: 0, y: 30 },
        { opacity: 1, y: 0, scrollTrigger: { trigger: section.current, start: '35% top', end: '60% top', scrub: true } },
      )
    }, section)
    return () => ctx.revert()
  }, [])

  useEffect(() => {
    if (!loaded || motion.reduced) return
    const ctx = gsap.context(() => {
      gsap.from('.hero-char', { yPercent: 115, rotate: 6, duration: 1.4, ease: 'expo.out', stagger: 0.035, delay: 0.15 })
      gsap.from('.hero-fade', { opacity: 0, y: 24, duration: 1, ease: 'power3.out', stagger: 0.1, delay: 0.7 })
    }, section)
    return () => ctx.revert()
  }, [loaded])

  const split = (w: string, italic?: boolean) =>
    w.split('').map((c, i) => (
      <span key={i} className="inline-block overflow-hidden align-bottom">
        <span className={`hero-char inline-block ${italic ? 'font-light italic' : ''}`}>{c}</span>
      </span>
    ))

  return (
    <section id="top" ref={section} className="relative h-[190vh] bg-espresso">
      <div className="sticky top-0 h-screen w-full overflow-hidden">
        {/* warm glow */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_55%_at_50%_58%,#5a2d16_0%,#2a160c_45%,#140c07_80%)]" />

        {/* giant type behind the cup */}
        <h1 className="hero-title pointer-events-none absolute inset-x-0 top-[17vh] z-0 select-none text-center font-display font-semibold uppercase leading-[0.82] tracking-[-0.04em] text-crema">
          <span className="block text-[19vw] md:text-[15.5vw]">{split('Brewed')}</span>
          <span className="block text-[19vw] text-caramel md:text-[15.5vw]">{split('in depth', true)}</span>
        </h1>

        <SceneCanvas className="absolute inset-0 z-10" camera={{ position: [0, 3.76, 8.26], fov: 22 }} focus={[0, -0.4, 0]}>
          <HeroScene />
        </SceneCanvas>

        {/* UI */}
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between px-5 pb-8 pt-24 md:px-10">
          <div className="hero-fade flex justify-between text-[11px] font-medium uppercase tracking-[0.3em] text-crema/70">
            <span>Specialty coffee house</span>
            <span className="hidden md:inline">Roasted weekly · Est. 2019</span>
          </div>

          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-sm">
              <p className="hero-fade text-sm leading-relaxed text-crema/80 md:text-base">
                Single-origin beans, roasted in small batches and poured with obsessive care. Move your mouse to tilt the cup, then scroll to drop the beans in.
              </p>
              <div className="hero-fade pointer-events-auto mt-6 flex flex-wrap gap-3">
                <button
                  onClick={() => scrollToId('menu')}
                  className="group flex items-center gap-2 rounded-full bg-ember px-6 py-3 text-sm font-semibold text-cream transition-transform hover:scale-105"
                >
                  Explore the menu <ArrowUpRight className="h-4 w-4 transition-transform group-hover:rotate-45" />
                </button>
                <button
                  onClick={() => scrollToId('build')}
                  className="rounded-full border border-crema/30 px-6 py-3 text-sm font-semibold text-crema transition-colors hover:bg-crema hover:text-espresso"
                >
                  Build your cup
                </button>
              </div>
            </div>

            <div className="hero-fade hidden gap-10 text-crema md:flex">
              {[
                ['18h', 'Cold brew steep'],
                ['94°', 'Pour temperature'],
                ['04', 'Origins on bar'],
              ].map(([v, l]) => (
                <div key={l}>
                  <div className="font-display text-4xl font-light italic">{v}</div>
                  <div className="mt-1 text-[11px] uppercase tracking-[0.2em] text-crema/60">{l}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="hero-hint pointer-events-none absolute bottom-8 left-1/2 z-20 hidden md:flex -translate-x-1/2 flex-col items-center gap-2 text-[10px] uppercase tracking-[0.4em] text-crema/70">
          <span className="hero-fade">Scroll</span>
          <ArrowDown className="hero-fade h-4 w-4 animate-bounce" />
        </div>
        <div className="hero-drop pointer-events-none absolute right-6 top-1/2 z-20 hidden max-w-[14rem] -translate-y-1/2 text-right md:block md:right-10">
          <div className="font-display text-3xl italic text-caramel">Plop.</div>
          <p className="mt-2 text-sm text-crema/70">Every cup starts with a bean that's been looked after for 18 months.</p>
        </div>
      </div>
    </section>
  )
}
