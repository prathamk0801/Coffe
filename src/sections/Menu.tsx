import { useEffect, useRef } from 'react'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitImpl } from 'three-stdlib'
import { Layers, RotateCcw, Move3d, Sparkles, ArrowRight } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import clsx from 'clsx'
import { SceneCanvas } from '../three/SceneCanvas'
import { GroundShadow } from '../three/GroundShadow'
import { Plinth } from '../three/Surfaces'
import { Drink } from '../three/Drink'
import { MENU } from '../lib/drinks'
import { useCoffeeStore } from '../store/useCoffeeStore'
import { Marquee, Reveal, SectionLabel } from '../components/Ui'
import { motion } from '../lib/motion'
import { gsap } from '../lib/scroll'

function Viewer() {
  const drink = useCoffeeStore((s) => s.drink)
  const cutaway = useCoffeeStore((s) => s.cutaway)
  const artKey = useCoffeeStore((s) => s.artKey)
  const controls = useRef<OrbitImpl>(null)
  const item = MENU.find((m) => m.id === drink)!
  const isGlass = item.recipe.vessel === 'glass'

  useEffect(() => {
    if (cutaway) controls.current?.reset()
  }, [cutaway, drink])

  return (
    <>
      <Drink
        recipe={item.recipe}
        cutaway={cutaway}
        labels
        artKey={artKey}
        steam={!cutaway && !isGlass}
        ware="black"
        position={[0, -0.96, 0]}
        scale={isGlass ? 0.95 : 1.25}
      />
      <Plinth kind="marble" y={-0.96} radius={1.3} height={0.5} />
      <GroundShadow position={[0, -0.955, 0]} opacity={0.45} scale={2.6} blur={2} far={2} />
      <OrbitControls
        ref={controls}
        enablePan={false}
        enableZoom={false}
        autoRotate={!cutaway && !motion.reduced}
        autoRotateSpeed={1.6}
        minPolarAngle={0.35}
        maxPolarAngle={Math.PI / 1.9}
        target={[0, -0.25, 0]}
      />
    </>
  )
}

export function Menu() {
  const { drink, setDrink, cutaway, toggleCutaway, replayArt } = useCoffeeStore(useShallow((s) => ({ drink: s.drink, setDrink: s.setDrink, cutaway: s.cutaway, toggleCutaway: s.toggleCutaway, replayArt: s.replayArt })))
  const item = MENU.find((m) => m.id === drink)!
  const info = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!info.current) return
    gsap.fromTo(info.current.children, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.6, stagger: 0.05, ease: 'power3.out' })
  }, [drink])

  return (
    <section id="menu" className="relative bg-cream text-espresso">
      <Marquee
        items={MENU.map((m) => m.name).concat(['Flat White', 'Cortado', 'Affogato'])}
        className="-rotate-1 bg-ember py-4 font-display text-3xl italic text-cream md:text-5xl"
      />

      <div className="mx-auto max-w-7xl px-5 py-24 md:px-10 md:py-32">
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-end">
          <div>
            <SectionLabel n="02">The menu</SectionLabel>
            <Reveal className="mt-6 max-w-2xl font-display text-5xl font-light leading-[0.95] tracking-tight md:text-7xl">
              {'Spin it. *Slice it.* Sip it.'}
            </Reveal>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-espresso/70">
            Every drink on the bar, modelled in 3D. Drag to turn it all the way round, open the cross-section to see what's inside, and watch the latte art pour.
          </p>
        </div>

        <div className="mt-14 grid gap-8 lg:grid-cols-[1.25fr_1fr]">
          {/* viewer */}
          <div className="relative overflow-hidden rounded-[2rem] bg-[radial-gradient(80%_70%_at_50%_40%,#fff8ee_0%,#e9dcc6_100%)]">
            <SceneCanvas className="h-[460px] w-full md:h-[600px]" camera={{ position: [0, 2.5, 5.0], fov: 32 }}>
              <Viewer />
            </SceneCanvas>
            <div className="pointer-events-none absolute left-5 top-5 flex items-center gap-2 rounded-full bg-espresso/90 px-3 py-1.5 text-[11px] font-medium uppercase tracking-widest text-cream">
              <Move3d className="h-3.5 w-3.5" /> Drag · 360°
            </div>
            <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 gap-2 rounded-full bg-espresso p-1.5 text-cream shadow-xl">
              <button
                onClick={toggleCutaway}
                className={clsx('flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors', cutaway ? 'bg-caramel text-espresso' : 'hover:bg-white/10')}
              >
                <Layers className="h-4 w-4" /> {cutaway ? 'Close section' : 'Cross-section'}
              </button>
              <button
                onClick={replayArt}
                disabled={item.recipe.art === 'none'}
                className="flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors hover:bg-white/10 disabled:opacity-30"
              >
                <RotateCcw className="h-4 w-4" /> Replay art
              </button>
            </div>
          </div>

          {/* list */}
          <div className="flex flex-col gap-3">
            {MENU.map((m, i) => {
              const active = m.id === drink
              return (
                <button
                  key={m.id}
                  onClick={() => setDrink(m.id)}
                  className={clsx(
                    'group relative overflow-hidden rounded-3xl border p-5 text-left transition-all duration-500',
                    active ? 'border-espresso bg-espresso text-cream' : 'border-espresso/15 hover:border-espresso/50',
                  )}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-baseline gap-3">
                      <span className="font-display text-sm italic opacity-50">0{i + 1}</span>
                      <span className="font-display text-2xl md:text-3xl">{m.name}</span>
                    </div>
                    <span className="font-display text-2xl italic">${m.price.toFixed(2)}</span>
                  </div>
                  <div className="mt-1 pl-7 text-[11px] uppercase tracking-[0.25em] opacity-60">{m.kicker}</div>
                  {active && (
                    <div ref={info} className="pl-7">
                      <p className="mt-4 text-sm leading-relaxed text-crema/80">{m.description}</p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {m.notes.map((n) => (
                          <span key={n} className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs">
                            <Sparkles className="h-3 w-3 text-caramel" /> {n}
                          </span>
                        ))}
                      </div>
                      <div className="mt-5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-crema/60">
                        {m.recipe.layers.map((l) => (
                          <span key={l.label} className="flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-full ring-1 ring-white/30" style={{ background: l.color }} />
                            {l.label} {Math.round(l.h * 100)}%
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {!active && (
                    <span className="mt-3 flex items-center gap-1 pl-7 text-xs font-semibold opacity-0 transition-opacity group-hover:opacity-70">
                      View in 3D <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
