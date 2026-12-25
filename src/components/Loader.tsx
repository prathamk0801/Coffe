import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { useCoffeeStore } from '../store/useCoffeeStore'
import { useQuality, webgl } from '../lib/quality'
import { calibration, scenesWarm } from '../lib/warmup'

/** The faces the page uses. Asked for here, so they arrive before the text that needs them is mounted. */
const FONTS = ['600 16px "Fraunces"', 'italic 300 16px "Fraunces"', '400 16px "Inter Tight"']

/** A slow font or window load must not hold the page back for longer than this. */
const atMost = (ms: number, work: Promise<unknown>) => Promise.race([work.catch(() => undefined), new Promise<void>((r) => setTimeout(r, ms))])

/**
 * Loading screen: an SVG cup fills with coffee as the progress bar.
 * Waits for fonts, window load and the 3D scenes, then pours the last few percent and lifts away.
 */
export function Loader() {
  const setLoaded = useCoffeeStore((s) => s.setLoaded)
  const [pct, setPct] = useState(0)
  const [gone, setGone] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const liquid = useRef<SVGGElement>(null)
  const wave = useRef<SVGPathElement>(null)

  useEffect(() => {
    const state = { p: 0 }
    const render = () => {
      setPct(Math.round(state.p))
      // cup inner area spans y 58 -> 150 in the SVG
      const y = 150 - (state.p / 100) * 88
      liquid.current?.setAttribute('transform', `translate(0 ${y})`)
    }
    const first = gsap.to(state, { p: 82, duration: 2.1, ease: 'power2.inOut', onUpdate: render })

    const ready = Promise.all([
      atMost(4000, Promise.all(FONTS.map((f) => document.fonts?.load(f)))),
      atMost(4000, new Promise<void>((r) => (document.readyState === 'complete' ? r() : window.addEventListener('load', () => r(), { once: true })))),
      new Promise<void>((r) => setTimeout(r, 1000)),
      // then give the 3D scenes up to 3 s to pre-compile (the rest finish in the background)
      Promise.all([import('../lib/assets'), import('../Site')])
        .then(([{ assetsReady }]) => (webgl ? assetsReady() : undefined))
        .then(() => webgl && scenesWarm(3000))
        .then(async (warm) => {
          // Pick the sharpness this GPU can hold before anything is visible. Not while shaders
          // are still compiling: that would make any GPU look slow.
          if (!warm || !calibration.run) return
          await calibration.run()
          // too slow for the effects: the light mode's own shaders have to be ready too
          if (useQuality.getState().tier === 'low') await scenesWarm(3000)
        })
        .catch(() => undefined),
    ])

    let tl: gsap.core.Timeline | undefined
    ready.then(() => {
      first.kill()
      tl = gsap.timeline()
      tl.to(state, { p: 100, duration: 0.6, ease: 'power2.out', onUpdate: render })
        .to('.loader-cup', { scale: 0.85, y: -20, duration: 0.4, ease: 'power3.in' }, '+=0.1')
        .to('.loader-text', { y: -40, opacity: 0, duration: 0.4, stagger: 0.05 }, '<')
        .add(() => setLoaded(true))
        .to(root.current, { clipPath: 'inset(0 0 100% 0)', duration: 0.9, ease: 'expo.inOut' }, '<')
        .add(() => setGone(true))
    })

    // surface wave
    const w = { t: 0 }
    const wt = gsap.to(w, {
      t: Math.PI * 2,
      duration: 1.6,
      repeat: -1,
      ease: 'none',
      onUpdate: () => {
        let d = 'M 20 0'
        for (let x = 20; x <= 140; x += 6) d += ` L ${x} ${Math.sin(x / 14 + w.t) * 3}`
        d += ' L 140 120 L 20 120 Z'
        wave.current?.setAttribute('d', d)
      },
    })

    return () => {
      first.kill()
      tl?.kill()
      wt.kill()
    }
  }, [setLoaded])

  if (gone) return null

  return (
    <div
      ref={root}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-espresso text-cream"
      style={{ clipPath: 'inset(0 0 0% 0)' }}
    >
      <div className="loader-cup relative">
        <svg width="190" height="190" viewBox="0 0 180 180" aria-hidden>
          <defs>
            <clipPath id="cupInner">
              <path d="M34 58 L126 58 L118 140 Q116 150 104 150 L56 150 Q44 150 42 140 Z" />
            </clipPath>
            <linearGradient id="coffeeG" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#b8733d" />
              <stop offset="0.12" stopColor="#6b3518" />
              <stop offset="1" stopColor="#2a130a" />
            </linearGradient>
          </defs>
          {/* steam */}
          <g className="stroke-crema opacity-60" strokeWidth="3" fill="none" strokeLinecap="round">
            <path d="M66 44 C 58 34, 74 26, 66 12">
              <animate attributeName="opacity" values="0;1;0" dur="2.4s" repeatCount="indefinite" />
            </path>
            <path d="M84 44 C 76 32, 94 24, 86 8">
              <animate attributeName="opacity" values="0;1;0" dur="2.4s" begin="0.6s" repeatCount="indefinite" />
            </path>
            <path d="M102 44 C 94 34, 110 26, 102 14">
              <animate attributeName="opacity" values="0;1;0" dur="2.4s" begin="1.2s" repeatCount="indefinite" />
            </path>
          </g>
          <g clipPath="url(#cupInner)">
            <rect x="0" y="0" width="180" height="180" fill="#2a1a12" />
            <g ref={liquid} transform="translate(0 150)">
              <path ref={wave} d="M 20 0 L 140 0 L 140 120 L 20 120 Z" fill="url(#coffeeG)" />
            </g>
          </g>
          {/* cup outline */}
          <path d="M30 54 L130 54 L121 141 Q118 156 104 156 L56 156 Q42 156 39 141 Z" fill="none" className="stroke-crema" strokeWidth="4" strokeLinejoin="round" />
          <path d="M127 74 C 156 70, 160 112, 122 118" fill="none" className="stroke-crema" strokeWidth="4" strokeLinecap="round" />
          <path d="M22 162 L 150 162" className="stroke-crema" strokeWidth="4" strokeLinecap="round" />
        </svg>
      </div>
      <div className="loader-text mt-8 font-display text-6xl font-light italic tabular-nums md:text-7xl">{pct}%</div>
      <p className="loader-text mt-3 text-xs uppercase tracking-[0.4em] text-crema/60">Dialing in your brew</p>
    </div>
  )
}
