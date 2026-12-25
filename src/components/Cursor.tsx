import { useEffect, useRef } from 'react'
import gsap from 'gsap'

/** A small coffee bean that replaces the cursor and grows over interactive things. */
export function Cursor() {
  const bean = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches) return
    document.body.classList.add('has-bean-cursor')
    const b = bean.current!
    const r = ring.current!
    gsap.set([b, r], { xPercent: -50, yPercent: -50 })
    const bx = gsap.quickTo(b, 'x', { duration: 0.12, ease: 'power3' })
    const by = gsap.quickTo(b, 'y', { duration: 0.12, ease: 'power3' })
    const rx = gsap.quickTo(r, 'x', { duration: 0.45, ease: 'power3' })
    const ry = gsap.quickTo(r, 'y', { duration: 0.45, ease: 'power3' })
    const rot = gsap.quickTo(b, 'rotation', { duration: 0.4, ease: 'power3' })

    let lx = 0
    let ly = 0
    let shown = false
    const move = (e: PointerEvent) => {
      if (!shown) {
        shown = true
        gsap.set(b, { x: e.clientX, y: e.clientY })
        gsap.to(b, { opacity: 1, duration: 0.3 })
      }
      bx(e.clientX)
      by(e.clientY)
      rx(e.clientX)
      ry(e.clientY)
      const dx = e.clientX - lx
      const dy = e.clientY - ly
      if (Math.abs(dx) + Math.abs(dy) > 4) rot((Math.atan2(dy, dx) * 180) / Math.PI + 90)
      lx = e.clientX
      ly = e.clientY
      const t = e.target as HTMLElement
      const interactive = !!t.closest('a, button, input, label, [data-cursor]') || document.body.classList.contains('cursor-hover')
      r.classList.toggle('is-active', interactive)
    }
    const down = () => gsap.to(b, { scale: 0.7, duration: 0.15 })
    const up = () => gsap.to(b, { scale: 1, duration: 0.4, ease: 'back.out(3)' })
    const leave = () => gsap.to([b, r], { opacity: 0, duration: 0.2 })
    const enter = () => gsap.to([b, r], { opacity: 1, duration: 0.2 })

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)
    document.documentElement.addEventListener('pointerleave', leave)
    document.documentElement.addEventListener('pointerenter', enter)
    return () => {
      document.body.classList.remove('has-bean-cursor')
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      document.documentElement.removeEventListener('pointerleave', leave)
      document.documentElement.removeEventListener('pointerenter', enter)
    }
  }, [])

  return (
    <div className="pointer-events-none fixed inset-0 z-[200] hidden [@media(pointer:fine)]:block" aria-hidden>
      <div
        ref={ring}
        className="fixed left-0 top-0 h-10 w-10 rounded-full border border-caramel/70 opacity-0 transition-[width,height,opacity,background-color] duration-300 [&.is-active]:h-16 [&.is-active]:w-16 [&.is-active]:bg-caramel/15 [&.is-active]:opacity-100"
      />
      <div ref={bean} className="fixed left-0 top-0 opacity-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]">
        <svg width="18" height="24" viewBox="0 0 18 24">
          <ellipse cx="9" cy="12" rx="8" ry="11" className="fill-bean" />
          <ellipse cx="7" cy="8" rx="3" ry="4" fill="#8d5330" opacity="0.6" />
          <path d="M9 2 C 14 8, 4 15, 9 22" stroke="#2a140a" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  )
}
