import { useEffect, useState } from 'react'
import { ShoppingBag } from 'lucide-react'
import { useCoffeeStore } from '../store/useCoffeeStore'
import { scrollToId } from '../lib/scroll'
import { BeanMark } from './Ui'

const LINKS = [
  ['menu', 'Menu'],
  ['build', 'Build'],
  ['machine', 'Machine'],
  ['shop', 'Shop'],
  ['mood', 'Mood'],
] as const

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
  const open = now.getHours() >= 7 && now.getHours() < 22

  return (
    <header className="fixed inset-x-0 top-0 z-50 mix-blend-difference text-cream">
      <nav className="mx-auto flex items-center justify-between px-5 py-5 md:px-10">
        <button onClick={() => scrollToId('top')} className="flex items-center gap-2.5" aria-label="Back to top">
          <BeanMark className="h-6 w-6" />
          <span className="font-display text-xl font-medium tracking-tight">
            Velvet<em className="font-light">Crema</em>
          </span>
        </button>

        <ul className="hidden items-center gap-8 text-[13px] font-medium uppercase tracking-[0.18em] md:flex">
          {LINKS.map(([id, label], i) => (
            <li key={id}>
              <button onClick={() => scrollToId(id)} className="group relative overflow-hidden">
                <span className="mr-1 text-[10px] opacity-50">0{i + 2}</span>
                {label}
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
        </div>
      </nav>
    </header>
  )
}
