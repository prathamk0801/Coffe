import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { ArrowRight, Check, RotateCcw } from 'lucide-react'
import clsx from 'clsx'
import { SceneCanvas } from '../three/SceneCanvas'
import { GroundShadow } from '../three/GroundShadow'
import { Tabletop } from '../three/Surfaces'
import { EspressoMachine, hotspotScreen, STEAM_END } from '../three/EspressoMachine'
import { machineProgress, useCoffeeStore, type MachineMode } from '../store/useCoffeeStore'
import { motion } from '../lib/motion'
import { pointer } from '../lib/pointer'
import { Reveal, SectionLabel } from '../components/Ui'

const STEPS = [
  {
    mode: 'grinding',
    title: 'Grind',
    spec: '18 g · fine',
    desc: 'Burrs crush the beans to the texture of fine sand, seconds before brewing so nothing goes stale.',
    cta: 'Grind the beans',
    running: 'Grinding the beans',
  },
  {
    mode: 'brewing',
    title: 'Brew',
    spec: '9 bar · 28 s',
    desc: 'Water at 93 °C is pressed through the coffee, pulling 36 g of syrupy espresso with a hazel crema.',
    cta: 'Pull the shot',
    running: 'Pulling the shot',
  },
  {
    mode: 'steaming',
    title: 'Steam & pour',
    spec: 'Milk to 65 °C',
    desc: 'The wand spins cold milk into glossy micro-foam, then it’s poured over the shot with a heart on top.',
    cta: 'Steam & pour the milk',
    running: 'Steaming the milk',
  },
] satisfies { mode: Exclude<MachineMode, 'idle'>; title: string; spec: string; desc: string; cta: string; running: string }[]

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const smooth = (v: number) => v * v * (3 - 2 * v)

/** Progress 0..1 of the running step, updated every animation frame. */
function useRunProgress() {
  const mode = useCoffeeStore((s) => s.machine)
  const [p, setP] = useState(0)
  useEffect(() => {
    if (mode === 'idle') {
      setP(0)
      return
    }
    let raf = 0
    const tick = () => {
      setP(machineProgress())
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [mode])
  return p
}

function readings(step: number, mode: MachineMode, p: number) {
  return {
    dose: step >= 1 ? 18 : mode === 'grinding' ? 18 * smooth(clamp01(p / 0.95)) : 0,
    time: step >= 2 ? 28 : mode === 'brewing' ? 28 * clamp01((p - 0.08) / 0.84) : 0,
    yield: step >= 2 ? 36 : mode === 'brewing' ? 36 * smooth(clamp01((p - 0.1) / 0.8)) : 0,
    milk: step >= 3 ? 65 : mode === 'steaming' ? 4 + 61 * smooth(clamp01(p / STEAM_END)) : 4,
  }
}

export function Machine() {
  return (
    <section id="machine" className="relative overflow-hidden bg-crema text-espresso">
      <div className="mx-auto max-w-7xl px-5 py-24 md:px-10 md:py-32">
        <div className="grid items-end gap-6 lg:grid-cols-2">
          <div>
            <SectionLabel n="04">The machine room</SectionLabel>
            <Reveal className="mt-6 font-display text-5xl font-light leading-[0.95] tracking-tight md:text-7xl">{'Pull your own *shot.*'}</Reveal>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-espresso/70 lg:justify-self-end">
            Three steps from whole bean to a finished cortado, the way our baristas do it. Press the button, or tap the numbered markers on the machine.
          </p>
        </div>

        <div className="mt-12 grid gap-5 lg:grid-cols-[1.65fr_1fr]">
          <Stage />
          <Panel />
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/*  3D stage                                                           */
/* ------------------------------------------------------------------ */
function Stage() {
  return (
    <div className="relative min-h-[400px] overflow-hidden rounded-[2rem] md:min-h-[580px] bg-[radial-gradient(85%_70%_at_55%_30%,#3d2819_0%,#1c120c_58%,#110a06_100%)]">
      <SceneCanvas className="absolute inset-0" camera={{ position: [0.5, 1.25, 6.2], fov: 34 }} envIntensity={0.85}>
        <group position={[0.15, -1.0, 0]}>
          <EspressoMachine />
        </group>
        <Tabletop kind="wood" y={-1.0} radius={4.6} tint="#9a6f4f" repeat={2} />
        <GroundShadow position={[0, -0.995, 0]} opacity={0.6} scale={9} blur={2.2} far={3} />
        <CameraRig />
      </SceneCanvas>
      <Hotspots />
      <StageHud />
    </div>
  )
}

type Focus = { pos: [number, number, number]; target: [number, number, number] }
// two-group machine: the brewing group is at x 0.7, the working steam wand at x 1.11 (z 0.72),
// and for the pour the cup slides forward to z 0.68 instead of sideways
const FOCUS: Record<'overview' | 'grinding' | 'brewing' | 'steaming' | 'pour' | 'done', Focus> = {
  overview: { pos: [0.35, 1.3, 6.4], target: [-0.3, -0.05, 0.1] },
  grinding: { pos: [-0.85, 0.75, 3.8], target: [-1.55, -0.05, 0.3] },
  brewing: { pos: [1.3, 0.45, 3.5], target: [0.7, -0.18, 0.3] },
  steaming: { pos: [1.95, 0.4, 3.6], target: [0.9, -0.3, 0.6] },
  pour: { pos: [1.65, 0.45, 3.25], target: [0.78, -0.42, 0.68] },
  done: { pos: [1.15, 1.2, 2.95], target: [0.72, -0.42, 0.68] },
}

/** Eases the camera to whichever part of the machine is working. */
function CameraRig() {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const look = useMemo(() => new THREE.Vector3(...FOCUS.overview.target), [])
  const pos = useMemo(() => new THREE.Vector3(), [])
  const tgt = useMemo(() => new THREE.Vector3(), [])

  useFrame((_, dt) => {
    const { machine: m, machineStep: k } = useCoffeeStore.getState()
    const p = m === 'idle' ? 0 : machineProgress()
    const f =
      m === 'grinding' ? FOCUS.grinding : m === 'brewing' ? FOCUS.brewing : m === 'steaming' ? (p < STEAM_END ? FOCUS.steaming : FOCUS.pour) : k >= 3 ? FOCUS.done : FOCUS.overview
    const aspect = size.width / Math.max(1, size.height)
    const zoom = aspect < 1.25 ? Math.pow(1.25 / aspect, 0.8) : 1
    tgt.set(...f.target)
    pos.set(...f.pos).sub(tgt).multiplyScalar(zoom).add(tgt)
    if (!motion.reduced) {
      pos.x += pointer.x * 0.3
      pos.y += pointer.y * 0.15
    }
    const a = motion.reduced ? 1 : 1 - Math.exp(-2.4 * dt) // cut to the part instead of flying there
    camera.position.lerp(pos, a)
    look.lerp(tgt, a)
    camera.lookAt(look)
  }, -1) // before the hotspot projection
  return null
}

/** Numbered markers pinned to the grinder, group head and steam wand (positions projected from the 3D scene). */
function Hotspots() {
  const step = useCoffeeStore((s) => s.machineStep)
  const mode = useCoffeeStore((s) => s.machine)
  const next = useCoffeeStore((s) => s.nextMachineStep)
  const refs = useRef<(HTMLDivElement | null)[]>([])

  useEffect(() => {
    let raf = 0
    const tick = () => {
      refs.current.forEach((el, i) => {
        if (!el) return
        const h = hotspotScreen[i]
        // only touch the DOM when the marker actually moved (no style work while off screen)
        const t = `translate3d(${h.x.toFixed(1)}px, ${h.y.toFixed(1)}px, 0)`
        if (el.style.transform !== t) el.style.transform = t
        const v = h.on ? 'visible' : 'hidden'
        if (el.style.visibility !== v) el.style.visibility = v
      })
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {STEPS.map((s, i) => {
        const isDone = step > i
        const isNext = step === i && mode === 'idle'
        const hidden = step >= 3 || mode !== 'idle'
        const left = i === STEPS.length - 1
        return (
          <div key={s.mode} ref={(el) => void (refs.current[i] = el)} className="invisible absolute left-0 top-0">
            <div className={clsx('relative -translate-x-1/2 -translate-y-1/2 transition-all duration-500', hidden ? 'scale-75 opacity-0' : 'scale-100 opacity-100', !isNext && !isDone && 'max-md:hidden')}>
              <button
                type="button"
                onClick={() => isNext && next()}
                disabled={!isNext}
                aria-label={`Step ${i + 1}: ${s.title}${isDone ? ' (done)' : ''}`}
                className={clsx(
                  'relative grid h-9 w-9 place-items-center rounded-full text-xs font-semibold shadow-[0_6px_20px_rgba(0,0,0,0.4)] transition-colors',
                  !hidden && 'pointer-events-auto',
                  isNext ? 'bg-ember text-cream' : isDone ? 'bg-cream text-espresso' : 'bg-espresso/70 text-cream/70 ring-1 ring-cream/30 backdrop-blur',
                )}
              >
                {isNext && <span className="absolute inset-0 animate-ping rounded-full bg-ember/50" />}
                <span className="relative">{isDone ? <Check className="h-4 w-4" strokeWidth={2.6} /> : i + 1}</span>
              </button>
              {isNext && (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => isNext && next()}
                  className={clsx(
                    'absolute top-1/2 -translate-y-1/2 whitespace-nowrap',
                    left ? 'right-full mr-2.5' : 'left-full ml-2.5',
                    'rounded-full bg-cream px-3 py-1.5 text-xs font-semibold text-espresso shadow-lg',
                    'pointer-events-auto',
                  )}
                >
                  {`Tap to ${s.title.toLowerCase()}`}
                </button>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function StageHud() {
  const step = useCoffeeStore((s) => s.machineStep)
  const mode = useCoffeeStore((s) => s.machine)
  const p = useRunProgress()
  const done = step >= 3
  const pouring = mode === 'steaming' && p >= STEAM_END
  return (
    <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2 rounded-full bg-cream/10 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-cream ring-1 ring-cream/15 backdrop-blur-md md:left-6 md:top-6">
      <span className={clsx('h-1.5 w-1.5 rounded-full', mode === 'idle' ? (done ? 'bg-green-400' : 'bg-crema') : 'animate-pulse bg-ember')} />
      {done ? 'Cortado ready' : `Step ${step + 1} of 3 · ${pouring ? 'Pour' : STEPS[step].title}`}
    </div>
  )
}

/** Live numbers, like the read-out on a real machine. */
function Readouts() {
  const step = useCoffeeStore((s) => s.machineStep)
  const mode = useCoffeeStore((s) => s.machine)
  const p = useRunProgress()
  const r = readings(step, mode, p)
  const pouring = mode === 'steaming' && p >= STEAM_END
  const cells = [
    { label: 'Dose', value: r.dose.toFixed(1), unit: 'g', live: mode === 'grinding' },
    { label: 'Time', value: Math.round(r.time).toString(), unit: 's', live: mode === 'brewing' },
    { label: 'Yield', value: Math.round(r.yield).toString(), unit: 'g', live: mode === 'brewing' },
    { label: 'Milk', value: Math.round(r.milk).toString(), unit: '°C', live: mode === 'steaming' && !pouring },
  ]
  return (
    <div className="mt-6 grid grid-cols-4 divide-x divide-espresso/10 rounded-2xl bg-espresso/[0.04] py-3 ring-1 ring-espresso/10">
      {cells.map((c) => (
        <div key={c.label} className="px-3 md:px-4">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-espresso/45">
            {c.label}
            {c.live && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ember" />}
          </div>
          <div className={clsx('mt-1 font-display text-2xl tabular-nums transition-colors', c.live ? 'text-ember' : 'text-espresso')}>
            {c.value}
            <span className="ml-0.5 font-sans text-[11px] text-espresso/45">{c.unit}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Step panel                                                         */
/* ------------------------------------------------------------------ */
function Panel() {
  const step = useCoffeeStore((s) => s.machineStep)
  const mode = useCoffeeStore((s) => s.machine)
  const shots = useCoffeeStore((s) => s.shots)
  const next = useCoffeeStore((s) => s.nextMachineStep)
  const reset = useCoffeeStore((s) => s.resetMachine)
  const p = useRunProgress()
  const running = mode !== 'idle'
  const done = step >= 3
  const pouring = mode === 'steaming' && p >= STEAM_END

  const label = running ? `${pouring ? 'Pouring the milk' : STEPS[step].running}…` : done ? 'Make another' : STEPS[step].cta

  return (
    <div className="flex flex-col rounded-[2rem] bg-cream/70 p-6 ring-1 ring-espresso/10 md:p-8">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="font-display text-2xl font-light">
          Today’s <em>cortado</em>
        </h3>
        <span className="text-xs tabular-nums text-espresso/50">18 g → 36 g · 1:2</span>
      </div>

      <ol className="mt-7 flex-1">
        {STEPS.map((s, i) => {
          const isDone = step > i
          const isCurrent = step === i && !done
          const isRunning = isCurrent && running
          const fill = isDone ? 1 : isRunning ? p : 0
          return (
            <li key={s.mode} className="relative flex gap-4 pb-6 last:pb-0">
              {i < STEPS.length - 1 && (
                <span className="absolute left-[19px] top-11 bottom-1 w-px bg-espresso/15">
                  <span className="block w-full bg-espresso transition-[height] duration-700" style={{ height: isDone ? '100%' : '0%' }} />
                </span>
              )}
              <span
                className={clsx(
                  'relative grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-semibold transition-colors duration-500',
                  isDone ? 'bg-espresso text-cream' : isCurrent ? 'bg-ember text-cream' : 'bg-transparent text-espresso/40 ring-1 ring-espresso/20',
                )}
              >
                {isDone ? <Check className="h-4 w-4" strokeWidth={2.6} /> : i + 1}
                {isCurrent && !running && <span className="absolute inset-0 animate-ping rounded-full bg-ember/40" />}
              </span>
              <div className={clsx('min-w-0 flex-1 pt-1.5 transition-opacity duration-500', !isDone && !isCurrent && 'opacity-45')}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-lg font-semibold leading-none">{s.title}</span>
                  <span className="text-xs tabular-nums text-espresso/55">{s.spec}</span>
                </div>
                <div className={clsx('grid transition-[grid-template-rows] duration-500', isCurrent ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
                  <p className="overflow-hidden text-sm leading-relaxed text-espresso/65">
                    <span className="block pt-2">{s.desc}</span>
                  </p>
                </div>
                <div className={clsx('mt-3 h-1 overflow-hidden rounded-full bg-espresso/10 transition-opacity', isRunning || isDone ? 'opacity-100' : 'opacity-0')}>
                  <div className={clsx('h-full rounded-full', isDone ? 'bg-espresso/60' : 'bg-ember')} style={{ width: `${fill * 100}%` }} />
                </div>
              </div>
            </li>
          )
        })}
      </ol>

      <Readouts />

      <div className={clsx('grid transition-[grid-template-rows] duration-700', done ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
        <div className="overflow-hidden">
          <div className="mt-6 rounded-2xl bg-espresso px-5 py-4 text-cream">
            <p className="font-display text-xl">
              Your cortado is <em>ready.</em>
            </p>
            <p className="mt-1 text-xs text-crema/70">18 g in · 36 g out · 28 s · milk at 65 °C</p>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => (done ? reset() : next())}
        disabled={running}
        className={clsx(
          'group relative mt-6 flex w-full items-center justify-between overflow-hidden rounded-full py-4 pl-6 pr-2 text-left font-semibold transition-colors',
          done ? 'bg-transparent text-espresso ring-1 ring-espresso/30 hover:bg-espresso hover:text-cream' : 'bg-espresso text-cream',
        )}
      >
        {running && <span className="absolute inset-y-0 left-0 bg-ember" style={{ width: `${p * 100}%` }} />}
        <span className="relative">{label}</span>
        <span
          className={clsx(
            'relative grid h-10 w-10 place-items-center rounded-full transition-transform',
            done ? 'bg-espresso text-cream group-hover:bg-cream group-hover:text-espresso' : 'bg-cream text-espresso',
            !running && !done && 'group-hover:translate-x-0.5',
          )}
        >
          {done ? <RotateCcw className="h-4 w-4" /> : running ? <span className="text-[11px] tabular-nums">{Math.round(p * 100)}%</span> : <ArrowRight className="h-4 w-4" />}
        </span>
      </button>

      <p className="mt-4 text-center text-xs text-espresso/50">
        Cups made this visit: <b className="font-display text-sm italic text-espresso">{shots}</b>
      </p>
    </div>
  )
}
