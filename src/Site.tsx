import { useEffect } from 'react'
import { Cursor } from './components/Cursor'
import { Nav } from './components/Nav'
import { Hero } from './sections/Hero'
import { Pour } from './sections/Pour'
import { Menu } from './sections/Menu'
import { Builder } from './sections/Builder'
import { Machine } from './sections/Machine'
import { Shop } from './sections/Shop'
import { Mood } from './sections/Mood'
import { Footer } from './sections/Footer'
import { initLenis, ScrollTrigger } from './lib/scroll'
import { useCoffeeStore } from './store/useCoffeeStore'

/** The page itself, with everything that needs three.js. Loaded behind the loading screen (see App). */
export default function Site() {
  const loaded = useCoffeeStore((s) => s.loaded)

  useEffect(() => {
    const lenis = initLenis()
    lenis.stop()
    window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    if (!loaded) return
    const lenis = initLenis()
    lenis.start()
    const id = setTimeout(() => ScrollTrigger.refresh(), 400)
    return () => clearTimeout(id)
  }, [loaded])

  return (
    <>
      <a href="#content" className="sr-only z-[70] rounded-full bg-cream px-5 py-3 text-sm font-semibold text-espresso focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:px-5 focus:py-3">
        Skip to the page
      </a>
      <Cursor />
      <Nav />
      <main id="content" tabIndex={-1}>
        <Hero />
        <Pour />
        <Menu />
        <Builder />
        <Machine />
        <Shop />
        <Mood />
      </main>
      <Footer />
    </>
  )
}
