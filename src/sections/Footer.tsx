import { useRef } from 'react'
import { ArrowUpRight, MapPin, Clock, Mail, Phone } from 'lucide-react'
import { motion } from '../lib/motion'
import { gsap, scrollToId } from '../lib/scroll'
import { BeanMark, CupMark, Marquee } from '../components/Ui'

/** A row of beans and cups that hop when hovered. */
function HopRow() {
  const items = Array.from({ length: 14 }, (_, i) => (i % 3 === 1 ? 'cup' : 'bean'))
  const hop = (el: HTMLElement) => {
    if (motion.reduced || gsap.isTweening(el)) return
    gsap
      .timeline()
      .to(el, { y: -46, rotation: gsap.utils.random(-40, 40), scaleY: 1.08, duration: 0.28, ease: 'power2.out' })
      .to(el, { y: 0, rotation: 0, scaleY: 1, duration: 0.7, ease: 'bounce.out' })
      .fromTo(el, { scaleX: 1.25, scaleY: 0.8 }, { scaleX: 1, scaleY: 1, duration: 0.3, ease: 'back.out(3)' }, '-=0.52')
  }
  return (
    <div className="flex items-end justify-center gap-3 py-6 md:gap-6">
      {items.map((t, i) => (
        <span
          key={i}
          data-cursor
          onMouseEnter={(e) => hop(e.currentTarget)}
          onTouchStart={(e) => hop(e.currentTarget)}
          className="inline-block origin-bottom text-caramel transition-colors hover:text-ember"
        >
          {t === 'bean' ? <BeanMark className="h-7 w-5 md:h-9 md:w-7" /> : <CupMark className="h-8 w-9 md:h-10 md:w-11" />}
        </span>
      ))}
    </div>
  )
}

export function Footer() {
  const big = useRef<HTMLDivElement>(null)
  const onMove = (e: React.MouseEvent) => {
    const r = big.current?.getBoundingClientRect()
    if (!r) return
    big.current!.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`)
  }

  return (
    <footer className="relative overflow-hidden bg-espresso text-cream">
      <Marquee items={['Open daily 7 – 22', 'Fresh roast every Thursday', 'Free refills before 9', 'Dogs welcome']} fast className="border-y border-white/10 py-4 text-sm uppercase tracking-[0.3em] text-crema/70" />

      <div className="mx-auto max-w-7xl px-5 pt-20 md:px-10">
        <div className="grid gap-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <h3 className="font-display text-4xl font-light leading-tight md:text-5xl">
              Come in, <em className="text-caramel">sit down.</em>
              <br /> We'll get the kettle on.
            </h3>
            <form onSubmit={(e) => e.preventDefault()} className="mt-8 flex max-w-sm items-center rounded-full border border-white/15 p-1.5 focus-within:border-caramel">
              <input type="email" required placeholder="Your email for roast drops" className="min-w-0 flex-1 bg-transparent px-4 text-sm outline-none placeholder:text-crema/40" />
              <button className="grid h-10 w-10 place-items-center rounded-full bg-ember transition-transform hover:rotate-45" aria-label="Subscribe">
                <ArrowUpRight className="h-4 w-4" />
              </button>
            </form>
          </div>
          <FooterCol title="Visit">
            <li className="flex gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-caramel" /> 14 Roaster's Lane, Old Town
            </li>
            <li className="flex gap-2">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-caramel" /> Mon–Sun · 07:00–22:00
            </li>
          </FooterCol>
          <FooterCol title="Explore">
            {[
              ['menu', 'Menu'],
              ['build', 'Build a cup'],
              ['machine', 'Machine room'],
              ['shop', 'Beans'],
              ['mood', 'Weather pour'],
            ].map(([id, l]) => (
              <li key={id}>
                <button onClick={() => scrollToId(id)} className="transition-colors hover:text-caramel">
                  {l}
                </button>
              </li>
            ))}
          </FooterCol>
          <FooterCol title="Say hi">
            <li className="flex gap-2">
              <Mail className="mt-0.5 h-4 w-4 text-caramel" /> hello@velvetcrema.cafe
            </li>
            <li className="flex gap-2">
              <Phone className="mt-0.5 h-4 w-4 text-caramel" /> +1 (555) 014-2019
            </li>
            <li className="flex gap-3 pt-2 text-xs uppercase tracking-widest">
              <a href="#" className="hover:text-caramel">Instagram</a>
              <a href="#" className="hover:text-caramel">TikTok</a>
            </li>
          </FooterCol>
        </div>

        <HopRow />
      </div>

      <div
        ref={big}
        onMouseMove={onMove}
        className="select-none px-2 text-center font-display text-[13.5vw] font-semibold uppercase leading-[0.85] tracking-[-0.05em] whitespace-nowrap [--mx:50%]"
        style={{
          backgroundImage: 'radial-gradient(circle at var(--mx) 50%, #e8622c 0%, #c8894a 18%, #3a2418 42%)',
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          color: 'transparent',
        }}
      >
        Velvet<em className="font-light">crema</em>
      </div>

      <div className="mx-auto flex max-w-7xl flex-col justify-between gap-2 px-5 py-6 text-xs text-crema/40 md:flex-row md:px-10">
        <span>© {new Date().getFullYear()} Velvet Crema Coffee House. Built with three.js.</span>
        <span>Made with beans, love and a lot of milk.</span>
      </div>
    </footer>
  )
}

function FooterCol({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-4 text-[11px] font-semibold uppercase tracking-[0.3em] text-crema/50">{title}</div>
      <ul className="space-y-3 text-sm text-crema/85">{children}</ul>
    </div>
  )
}
