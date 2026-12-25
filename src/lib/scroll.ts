import Lenis from 'lenis'
import { motion } from './motion'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

let lenis: Lenis | null = null

export function initLenis() {
  if (lenis) return lenis
  lenis = new Lenis({ lerp: 0.09, smoothWheel: !motion.reduced, wheelMultiplier: 0.9 })
  lenis.on('scroll', ScrollTrigger.update)
  gsap.ticker.add((time) => lenis?.raf(time * 1000))
  gsap.ticker.lagSmoothing(0)
  return lenis
}

export const getLenis = () => lenis

export function scrollToId(id: string) {
  const el = document.getElementById(id)
  if (!el) return
  // the next Tab continues from the section, not from the link that was pressed
  el.tabIndex = -1
  el.focus({ preventScroll: true })
  if (lenis) lenis.scrollTo(el, { offset: 0, duration: 1.6, immediate: motion.reduced })
  else el.scrollIntoView({ behavior: motion.reduced ? 'auto' : 'smooth' })
}

export { gsap, ScrollTrigger }
