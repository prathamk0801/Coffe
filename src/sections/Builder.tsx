import { useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { PresentationControls } from '@react-three/drei'
import * as THREE from 'three'
import { Minus, Plus, Snowflake, Flame, ShoppingBag, Check, Layers } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import clsx from 'clsx'
import { SceneCanvas } from '../three/SceneCanvas'
import { GroundShadow } from '../three/GroundShadow'
import { Plinth } from '../three/Surfaces'
import { Drink } from '../three/Drink'
import { MILKS, SIZES, SYRUPS } from '../content/menu'
import { BUILD } from '../content/text'
import { kcalOf, priceOf, recipeFromBuild } from '../lib/drinks'
import { useCoffeeStore, type Milk, type Size, type Syrup } from '../store/useCoffeeStore'
import { Chip, Reveal, SectionLabel } from '../components/Ui'
import { motion } from '../lib/motion'
import { gsap } from '../lib/scroll'

function BuilderScene({ cut }: { cut: boolean }) {
  const build = useCoffeeStore((s) => s.build)
  const recipe = useMemo(() => recipeFromBuild(build), [build])
  const g = useRef<THREE.Group>(null)
  const target = SIZES[build.size].scale

  useFrame((state, dt) => {
    if (!g.current) return
    const s = THREE.MathUtils.damp(g.current.scale.x, target, 6, dt)
    g.current.scale.setScalar(s)
    if (!cut) g.current.rotation.y += motion.reduced ? 0 : dt * 0.25
    else g.current.rotation.y = THREE.MathUtils.damp(g.current.rotation.y, Math.round(g.current.rotation.y / (Math.PI * 2)) * Math.PI * 2, 4, dt)
    void state
  })

  return (
    <>
      <PresentationControls global={false} polar={[-0.2, 0.3]} azimuth={[-0.6, 0.6]} snap>
        <group ref={g} position={[0, -0.95, 0]}>
          <Drink
            key={recipe.vessel}
            recipe={recipe}
            fromEmpty
            cutaway={cut}
            labels
            ware="white"
            steam={!build.ice}
            artKey={build.milk.length + (build.ice ? 10 : 0)}
            scale={recipe.vessel === "glass" ? 0.92 : 1.25}
          />
        </group>
      </PresentationControls>
      <Plinth kind="wood" y={-0.95} radius={1.25} height={0.45} tint="#a07656" />
      <GroundShadow position={[0, -0.945, 0]} opacity={0.55} scale={2.5} blur={2} far={2} />
    </>
  )
}

export function Builder() {
  const { build, setBuild, addToCart } = useCoffeeStore(useShallow((s) => ({ build: s.build, setBuild: s.setBuild, addToCart: s.addToCart })))
  const [cut, setCut] = useState(false)
  const [added, setAdded] = useState(false)
  const price = priceOf(build)
  const btn = useRef<HTMLButtonElement>(null)

  const add = () => {
    addToCart()
    setAdded(true)
    setTimeout(() => setAdded(false), 1600)
    if (btn.current && !motion.reduced) {
      // a bean flies to the cart icon
      const r = btn.current.getBoundingClientRect()
      const bean = document.createElement('div')
      bean.className = 'fixed z-[90] h-5 w-4 rounded-[50%] bg-bean pointer-events-none'
      bean.style.left = r.left + r.width / 2 + 'px'
      bean.style.top = r.top + 'px'
      document.body.appendChild(bean)
      gsap.to(bean, {
        x: window.innerWidth - (r.left + r.width / 2) - 40,
        y: -r.top + 20,
        rotation: 540,
        scale: 0.6,
        duration: 0.9,
        ease: 'power2.in',
        onComplete: () => bean.remove(),
      })
    }
  }

  return (
    <section id="build" className="relative overflow-hidden bg-espresso text-cream">
      <div className="pointer-events-none absolute -left-40 top-20 h-[40rem] w-[40rem] rounded-full bg-caramel/10 blur-3xl" />
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-24 md:px-10 md:py-32 lg:grid-cols-2">
        <div className="relative order-1 max-lg:sticky max-lg:top-16 max-lg:z-10">
          <div className="lg:sticky lg:top-24">
            <div className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-[radial-gradient(70%_60%_at_50%_45%,#3a2214_0%,var(--color-espresso)_100%)]">
              <SceneCanvas className="h-[300px] w-full sm:h-[480px] md:h-[620px]" camera={{ position: [0, 2.4, 5.4], fov: 32 }}>
                <BuilderScene cut={cut} />
              </SceneCanvas>
              <div className="absolute left-5 top-5 rounded-full border border-white/15 px-3 py-1 text-[11px] uppercase tracking-[0.25em] text-crema/70">
                Live preview
              </div>
              <button
                onClick={() => setCut((c) => !c)}
                className={clsx(
                  'absolute right-5 top-5 flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
                  cut ? 'bg-caramel text-espresso' : 'bg-white/10 hover:bg-white/20',
                )}
              >
                <Layers className="h-3.5 w-3.5" /> Layers
              </button>
              <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between">
                <div>
                  <div className="text-[11px] uppercase tracking-[0.25em] text-crema/60">Your cup</div>
                  <div className="font-display text-2xl italic">
                    {SIZES[build.size].label} {build.ice ? 'iced ' : ''}
                    {build.milk === 'none' ? 'americano' : `${MILKS[build.milk].label.toLowerCase()} latte`}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-crema/60">{kcalOf(build)} kcal</div>
                  <div className="font-display text-4xl tabular-nums">${price.toFixed(2)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="order-2">
          <SectionLabel n="03" className="text-caramel">
            {BUILD.label}
          </SectionLabel>
          <Reveal className="mt-6 font-display text-5xl font-light leading-[0.95] tracking-tight md:text-7xl">{BUILD.title}</Reveal>
          <p className="mt-6 max-w-md text-sm leading-relaxed text-crema/70">{BUILD.intro}</p>

          <div className="mt-10 space-y-8">
            <Group label="Size">
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(SIZES) as Size[]).map((k) => (
                  <button
                    key={k}
                    onClick={() => setBuild('size', k)}
                    aria-pressed={build.size === k}
                    className={clsx(
                      'flex flex-col items-center gap-1 rounded-2xl border py-4 transition-all',
                      build.size === k ? 'border-caramel bg-caramel/15' : 'border-white/10 hover:border-white/30',
                    )}
                  >
                    <svg viewBox="0 0 24 24" className="text-crema" style={{ width: 16 + SIZES[k].scale * 12, height: 16 + SIZES[k].scale * 12 }}>
                      <path d="M4 6h14l-1.6 13a2 2 0 0 1-2 1.8H7.6a2 2 0 0 1-2-1.8z" fill="currentColor" opacity="0.85" />
                    </svg>
                    <span className="text-sm font-semibold">{SIZES[k].label}</span>
                    <span className="text-[11px] text-crema/60">{SIZES[k].oz}</span>
                  </button>
                ))}
              </div>
            </Group>

            <Group label="Milk">
              <div className="flex flex-wrap gap-2">
                {(Object.keys(MILKS) as Milk[]).map((k) => (
                  <Chip key={k} active={build.milk === k} onClick={() => setBuild('milk', k)}>
                    <span className="h-3 w-3 rounded-full ring-1 ring-white/30" style={{ background: MILKS[k].color }} />
                    {MILKS[k].label}
                    {MILKS[k].price > 0 && <span className="opacity-80">+{MILKS[k].price.toFixed(1)}</span>}
                  </Chip>
                ))}
              </div>
            </Group>

            <Group label="Syrup">
              <div className="flex flex-wrap gap-2">
                {(Object.keys(SYRUPS) as Syrup[]).map((k) => (
                  <Chip key={k} active={build.syrup === k} onClick={() => setBuild('syrup', k)}>
                    {k !== 'none' && <span className="h-3 w-3 rounded-full" style={{ background: SYRUPS[k].color }} />}
                    {SYRUPS[k].label}
                  </Chip>
                ))}
              </div>
            </Group>

            <div className="grid gap-8 sm:grid-cols-2">
              <Group label="Sugar">
                <div className="flex items-center gap-4">
                  <button
                    aria-label="Less sugar"
                    onClick={() => setBuild('sugar', Math.max(0, build.sugar - 1))}
                    className="grid h-11 w-11 place-items-center rounded-full border border-white/15 hover:bg-white/10"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <div className="flex gap-1.5" role="img" aria-label={`${build.sugar} of 4 sugar cubes`}>
                    {Array.from({ length: 4 }).map((_, i) => (
                      <span
                        key={i}
                        className={clsx('h-5 w-5 rounded-[5px] border transition-all duration-300', i < build.sugar ? 'scale-100 border-cream bg-cream' : 'scale-75 border-white/20')}
                      />
                    ))}
                  </div>
                  <button
                    aria-label="More sugar"
                    onClick={() => setBuild('sugar', Math.min(4, build.sugar + 1))}
                    className="grid h-11 w-11 place-items-center rounded-full border border-white/15 hover:bg-white/10"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </Group>

              <Group label="Temperature">
                <div className="inline-flex rounded-full border border-white/15 p-1">
                  {[false, true].map((iced) => (
                    <button
                      key={String(iced)}
                      onClick={() => setBuild('ice', iced)}
                      aria-pressed={build.ice === iced}
                      className={clsx(
                        'flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-all',
                        build.ice === iced ? (iced ? 'bg-sky-200 text-espresso' : 'bg-ember text-espresso') : 'text-crema/70',
                      )}
                    >
                      {iced ? <Snowflake className="h-4 w-4" /> : <Flame className="h-4 w-4" />}
                      {iced ? 'Iced' : 'Hot'}
                    </button>
                  ))}
                </div>
              </Group>
            </div>

            <button
              ref={btn}
              onClick={add}
              className="group flex w-full items-center justify-between rounded-full bg-cream px-7 py-5 text-espresso transition-transform hover:scale-[1.02]"
            >
              <span className="flex items-center gap-3 text-base font-semibold">
                {added ? <Check className="h-5 w-5 text-green-700" /> : <ShoppingBag className="h-5 w-5" />}
                {added ? 'Added to your order' : 'Add to order'}
              </span>
              <span className="font-display text-2xl italic tabular-nums">${price.toFixed(2)}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.3em] text-crema/60">{label}</div>
      {children}
    </div>
  )
}
