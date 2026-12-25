import { useEffect, useRef, type ReactNode } from 'react'
import clsx from 'clsx'
import { motion } from '../lib/motion'
import { gsap, ScrollTrigger } from '../lib/scroll'

export function BeanMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 32" className={className} fill="currentColor" aria-hidden>
      <ellipse cx="12" cy="16" rx="10.5" ry="14.5" />
      <path d="M12 2.5 C 19 10, 5 21, 12 29.5" stroke="var(--color-espresso)" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </svg>
  )
}

export function CupMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 36" className={className} fill="currentColor" aria-hidden>
      <path d="M4 10 H30 L27.5 30 Q27 33 24 33 H10 Q7 33 6.5 30 Z" />
      <path d="M29 14 C 38 13, 38 25, 28 25" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <path d="M12 7 C 10 4, 14 3, 12 0 M19 7 C 17 4, 21 3, 19 0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

export function SectionLabel({ n, children, className }: { n: string; children: ReactNode; className?: string }) {
  return (
    <div className={clsx('flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.3em]', className)}>
      <span className="grid h-7 w-7 place-items-center rounded-full border border-current text-[10px] tracking-normal">{n}</span>
      <span>{children}</span>
      <span className="h-px w-16 bg-current opacity-40" />
    </div>
  )
}

/** Text with its *starred* words in italics. */
export function Starred({ children, className }: { children: string; className?: string }) {
  return children.split(/\*([^*]+)\*/).map((part, i) =>
    i % 2 ? (
      <em key={i} className={className}>
        {part}
      </em>
    ) : (
      part
    ),
  )
}

/** Words slide up from a mask when scrolled into view. */
export function Reveal({ children, className, as: Tag = 'h2', delay = 0 }: { children: string; className?: string; as?: 'h1' | 'h2' | 'h3' | 'p'; delay?: number }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || motion.reduced) return
    const words = el.querySelectorAll('.rw')
    const ctx = gsap.context(() => {
      gsap.from(words, {
        yPercent: 110,
        rotate: 4,
        duration: 1.1,
        ease: 'expo.out',
        stagger: 0.06,
        delay,
        scrollTrigger: { trigger: el, start: 'top 85%' },
      })
    })
    return () => ctx.revert()
  }, [delay])
  const parts = children.split(/(\*[^*]+\*)/g).filter(Boolean)
  return (
    <Tag ref={ref} className={className}>
      {parts.flatMap((part, pi) => {
        const italic = part.startsWith('*')
        const text = italic ? part.slice(1, -1) : part
        return text
          .split(' ')
          .filter(Boolean)
          .map((w, i) => (
            <span key={`${pi}-${i}`} className="inline-block overflow-hidden pb-[0.08em] align-bottom">
              <span className={clsx('rw inline-block', italic && 'font-light italic')}>{w}&nbsp;</span>
            </span>
          ))
      })}
    </Tag>
  )
}

export function Marquee({ items, className, fast }: { items: string[]; className?: string; fast?: boolean }) {
  const row = [...items, ...items]
  return (
    <div className={clsx('overflow-hidden whitespace-nowrap', className)}>
      <div className={clsx('inline-flex', fast ? 'animate-marquee-fast' : 'animate-marquee')}>
        {[0, 1].map((k) => (
          <div key={k} className="flex shrink-0 items-center">
            {row.map((t, i) => (
              <span key={i} className="flex items-center">
                <span className="px-6">{t}</span>
                <span className="text-[0.5em]">◆</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export function Chip({ active, onClick, children, className }: { active?: boolean; onClick?: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={clsx(
        'chip flex items-center gap-2',
        active ? 'border-caramel bg-caramel text-espresso' : 'border-current/25 hover:border-current/70',
        className,
      )}
    >
      {children}
    </button>
  )
}

/** Refresh ScrollTrigger once canvases have laid out. */
export function useRefreshOnLoad(dep: unknown) {
  useEffect(() => {
    const id = setTimeout(() => ScrollTrigger.refresh(), 300)
    return () => clearTimeout(id)
  }, [dep])
}
