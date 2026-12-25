import { useEffect, useRef, useState } from 'react'
import { PresentationControls, Sparkles } from '@react-three/drei'
import { ArrowLeft, ArrowRight, Hand, ShoppingBag, Star } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import clsx from 'clsx'
import { SceneCanvas } from '../three/SceneCanvas'
import { GroundShadow } from '../three/GroundShadow'
import { EdgeFade } from '../three/EdgeFade'
import { Plinth } from '../three/Surfaces'
import { CoffeeBag } from '../three/CoffeeBag'
import { BAGS } from '../content/bags'
import { SHOP } from '../content/text'
import { useCoffeeStore } from '../store/useCoffeeStore'
import { Reveal, SectionLabel } from '../components/Ui'
import { gsap } from '../lib/scroll'

export function Shop() {
  const { bag, setBag, addToCart } = useCoffeeStore(useShallow((s) => ({ bag: s.bag, setBag: s.setBag, addToCart: s.addToCart })))
  const p = BAGS[bag]
  const info = useRef<HTMLDivElement>(null)
  const [qty, setQty] = useState(1)
  const go = (d: number) => setBag((bag + d + BAGS.length) % BAGS.length)

  useEffect(() => {
    if (!info.current) return
    gsap.fromTo(info.current.querySelectorAll('.si'), { opacity: 0, x: -20 }, { opacity: 1, x: 0, stagger: 0.06, duration: 0.6, ease: 'power3.out' })
  }, [bag])

  return (
    <section id="shop" className="relative overflow-hidden bg-espresso text-cream transition-colors">
      <div className="pointer-events-none absolute inset-0 opacity-40 transition-[background] duration-700" style={{ background: `radial-gradient(50% 60% at 70% 50%, ${p.color}55 0%, transparent 70%)` }} />
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-24 md:px-10 md:py-32 lg:grid-cols-2">
        <div ref={info}>
          <SectionLabel n="05" className="text-caramel">
            {SHOP.label}
          </SectionLabel>
          <Reveal className="mt-6 font-display text-5xl font-light leading-[0.95] tracking-tight md:text-7xl">{SHOP.title}</Reveal>

          <div className="mt-12 rounded-[2rem] border border-white/10 bg-white/[0.03] p-6 backdrop-blur md:p-8">
            <div className="si flex items-center gap-2">
              {bag === 0 && <span className="rounded-full bg-ember px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-espresso">Best seller</span>}
              <span className="flex items-center gap-1 text-xs text-crema/70">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="h-3 w-3 fill-caramel text-caramel" />
                ))}
                <span className="ml-1">{SHOP.rating}</span>
              </span>
            </div>
            <h3 className="si mt-4 font-display text-5xl italic">{p.name}</h3>
            <div className="si mt-1 text-xs uppercase tracking-[0.3em] text-crema/60">
              {p.origin} · {p.roast} roast · {p.process}
            </div>
            <p className="si mt-5 text-sm text-crema/80">{p.notes}</p>
            <div className="si mt-6 flex flex-wrap items-center gap-4">
              <div className="inline-flex items-center rounded-full border border-white/15">
                <button className="px-4 py-2" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Decrease quantity">
                  −
                </button>
                <span className="w-6 text-center tabular-nums">{qty}</span>
                <button className="px-4 py-2" onClick={() => setQty((q) => q + 1)} aria-label="Increase quantity">
                  +
                </button>
              </div>
              <button
                onClick={() => {
                  for (let i = 0; i < qty; i++) addToCart()
                }}
                className="flex items-center gap-2 rounded-full bg-cream px-6 py-3 text-sm font-semibold text-espresso transition-transform hover:scale-105"
              >
                <ShoppingBag className="h-4 w-4" /> Add · ${(p.price * qty).toFixed(2)}
              </button>
            </div>
          </div>

          <div className="mt-6 flex items-center gap-3">
            <button onClick={() => go(-1)} aria-label="Previous coffee" className="grid h-12 w-12 place-items-center rounded-full border border-white/15 hover:bg-white/10">
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button onClick={() => go(1)} aria-label="Next coffee" className="grid h-12 w-12 place-items-center rounded-full border border-white/15 hover:bg-white/10">
              <ArrowRight className="h-4 w-4" />
            </button>
            <div className="ml-3 flex gap-2">
              {BAGS.map((b, i) => (
                <button
                  key={b.name}
                  onClick={() => setBag(i)}
                  aria-label={b.name}
                  aria-pressed={i === bag}
                  className={clsx('h-9 w-9 rounded-full border-2 transition-transform', i === bag ? 'scale-110 border-cream' : 'border-transparent opacity-70 hover:opacity-100')}
                  style={{ background: b.color }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="relative">
          <SceneCanvas className="h-[520px] w-full md:h-[680px]" camera={{ position: [0, 0.3, 5.2], fov: 33 }} tone="warm">
            <PresentationControls global={false} polar={[-0.3, 0.3]} azimuth={[-Infinity, Infinity]} speed={1.6} snap={false}>
              <CoffeeBag product={p} spinKey={bag} />
            </PresentationControls>
            <Sparkles count={40} scale={[4, 3, 2]} size={2} speed={0.3} color="#e9c08a" opacity={0.5} />
            <Plinth kind="marble" y={-1.12} radius={1.0} height={0.5} tint="#e2ddd6" />
            <GroundShadow position={[0, -1.115, 0]} opacity={0.5} scale={2.4} blur={2.4} far={2} />
            <EdgeFade shape="bottom" size={0.2} />
          </SceneCanvas>
          <div className="pointer-events-none absolute top-4 left-1/2 flex -translate-x-1/2 items-center gap-2 text-[11px] uppercase tracking-[0.25em] text-crema/60">
            <Hand className="h-3.5 w-3.5" /> Drag to spin
          </div>
        </div>
      </div>
    </section>
  )
}
