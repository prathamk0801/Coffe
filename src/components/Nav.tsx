import { useEffect, useRef, useState } from 'react'
import { Menu, ShoppingBag, X } from 'lucide-react'
import { CAFE, HOURS, isOpen, LINKS } from '../content/cafe'
import { useCoffeeStore } from '../store/useCoffeeStore'
import { getLenis, scrollToId } from '../lib/scroll'
import { BeanMark } from './Ui'

function useClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return now
}

export function Nav() {
  const cart = useCoffeeStore((s) => s.cart)
  const now = useClock()
  const open = isOpen(now)

  return (
    <header className="fixed inset-x-0 top-0 z-50 mix-blend-difference text-cream">
      <nav className="mx-auto flex items-center justify-between px-5 py-5 md:px-10">
        <button onClick={() => scrollToId('top')} className="flex items-center gap-2.5">
          <BeanMark className="h-6 w-6" />
          <span className="font-display text-xl font-medium tracking-tight">
            Velvet<em className="font-light">Crema</em>
          </span>
          <span className="sr-only">, back to top</span>
        </button>

        <ul className="hidden items-center gap-8 text-[13px] font-medium uppercase tracking-[0.18em] md:flex">
          {LINKS.map(({ id, number, nav }) => (
            <li key={id}>
              <button onClick={() => scrollToId(id)} className="group relative overflow-hidden">
                <span className="mr-1 text-[10px] opacity-50">{number}</span>
                {nav}
                <span className="absolute -bottom-0.5 left-0 h-px w-full origin-right scale-x-0 bg-current transition-transform duration-500 group-hover:origin-left group-hover:scale-x-100" />
              </button>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-5">
          <span className="hidden text-xs tabular-nums tracking-widest lg:inline">
            <span className={`mr-2 inline-block h-1.5 w-1.5 rounded-full ${open ? 'bg-current animate-pulse' : 'bg-current opacity-40'}`} />
            {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · {open ? 'Open' : 'Closed'}
          </span>
          <button onClick={() => scrollToId('build')} className="relative" aria-label={`Cart, ${cart} items`}>
            <ShoppingBag className="h-5 w-5" />
            <span key={cart} className="absolute -right-2 -top-2 grid h-4 min-w-4 place-items-center rounded-full bg-cream px-1 text-[10px] font-bold text-espresso animate-[pop_.5s_ease]">
              {cart}
            </span>
          </button>
          <PhoneMenu />
        </div>
      </nav>
    </header>
  )
}

/** Below the md breakpoint the section links are in a full-screen dialog (Escape and Tab are handled by the browser). */
function PhoneMenu() {
  const dialog = useRef<HTMLDialogElement>(null)
  const show = () => {
    dialog.current?.showModal()
    getLenis()?.stop()
  }
  const go = (id: string) => {
    dialog.current?.close()
    // the dialog's close event comes later and Lenis ignores scrollTo while stopped
    getLenis()?.start()
    scrollToId(id)
  }
  return (
    <>
      <button onClick={show} className="-m-2.5 p-2.5 md:hidden" aria-label="Open the menu" aria-haspopup="dialog">
        <Menu className="h-6 w-6" />
      </button>
      <dialog
        ref={dialog}
        onClose={() => getLenis()?.start()}
        aria-label="Sections"
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none flex-col overflow-y-auto overscroll-contain bg-espresso px-5 pb-8 pt-5 text-cream open:flex open:animate-[appear_.3s_ease]"
      >
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2.5">
            <BeanMark className="h-6 w-6" />
            <span className="font-display text-xl font-medium tracking-tight">
              Velvet<em className="font-light">Crema</em>
            </span>
          </span>
          <button onClick={() => dialog.current?.close()} className="-m-2.5 p-2.5" aria-label="Close the menu">
            <X className="h-6 w-6" />
          </button>
        </div>
        <ul className="my-auto py-8">
          {LINKS.map(({ id, number, nav }) => (
            <li key={id} className="border-b border-white/10">
              <button onClick={() => go(id)} className="flex w-full items-baseline gap-4 py-4 text-left font-display text-4xl font-light">
                <span className="text-sm italic text-caramel">{number}</span>
                {nav}
              </button>
            </li>
          ))}
        </ul>
        <p className="text-xs uppercase tracking-[0.2em] text-crema/70">
          Mon–Sun · {HOURS}
          <br />
          <span className="mt-2 inline-block normal-case tracking-normal">{CAFE.address}</span>
        </p>
      </dialog>
    </>
  )
}
