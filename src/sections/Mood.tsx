import { useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Sparkles, Stars } from '@react-three/drei'
import * as THREE from 'three'
import { CloudRain, Sun, Cloud, Moon, LocateFixed, Loader2 } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import clsx from 'clsx'
import { SceneCanvas } from '../three/SceneCanvas'
import { GroundShadow } from '../three/GroundShadow'
import { EdgeFade } from '../three/EdgeFade'
import { Tabletop } from '../three/Surfaces'
import { Bokeh, RainRipples, RainStreaks } from '../three/Weather'
import { Drink } from '../three/Drink'
import { MENU } from '../lib/drinks'
import { useCoffeeStore, type Weather } from '../store/useCoffeeStore'
import { Reveal, SectionLabel } from '../components/Ui'
import { motion } from '../lib/motion'
import { pointer } from '../lib/pointer'

const MOODS: Record<
  Weather,
  { label: string; Icon: typeof Sun; drink: number; title: string; copy: string; bg: string; dark: boolean }
> = {
  rainy: {
    label: 'Rainy',
    Icon: CloudRain,
    drink: 0,
    title: 'Velvet Latte, extra hot',
    copy: 'Grey skies call for something to wrap your hands around. Silky, warm and slow.',
    bg: 'linear-gradient(180deg,#2b3843 0%,#141c23 100%)',
    dark: true,
  },
  sunny: {
    label: 'Sunny',
    Icon: Sun,
    drink: 2,
    title: '18h Cold Brew on ice',
    copy: 'Crisp, clean and cold. Clear ice and sweet cream for the bright days.',
    bg: 'linear-gradient(180deg,#f7d08a 0%,#ef8a4a 100%)',
    dark: false,
  },
  cloudy: {
    label: 'Cloudy',
    Icon: Cloud,
    drink: 1,
    title: 'Cloud Cappuccino',
    copy: 'A deep cap of foam for a soft, muffled kind of day.',
    bg: 'linear-gradient(180deg,#a7adb3 0%,#5d646b 100%)',
    dark: true,
  },
  night: {
    label: 'Night',
    Icon: Moon,
    drink: 3,
    title: 'Decaf Ember Mocha',
    copy: 'All the chocolate, none of the 3am thoughts. Dusted with cocoa under the stars.',
    bg: 'linear-gradient(180deg,#0e1130 0%,#1f1540 100%)',
    dark: true,
  },
}

let glow: THREE.Texture | null = null
function glowTexture() {
  if (glow) return glow
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128)
  g.addColorStop(0, 'rgba(255,236,190,0.9)')
  g.addColorStop(0.25, 'rgba(255,214,150,0.35)')
  g.addColorStop(1, 'rgba(255,200,120,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 256, 256)
  glow = new THREE.CanvasTexture(c)
  return glow
}

function SunDisc() {
  const ref = useRef<THREE.Mesh>(null)
  useFrame((s) => ref.current && ref.current.scale.setScalar(3.2 + Math.sin(s.clock.elapsedTime * 0.8) * 0.15))
  return (
    <group position={[1.35, 0.85, -3.5]} scale={0.7}>
      <mesh>
        <circleGeometry args={[0.7, 48]} />
        <meshBasicMaterial color="#fff1c4" toneMapped={false} />
      </mesh>
      <mesh ref={ref} scale={3.2}>
        <planeGeometry />
        <meshBasicMaterial map={glowTexture()} transparent depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} />
      </mesh>
    </group>
  )
}

function MoodScene({ weather }: { weather: Weather }) {
  const m = MOODS[weather]
  const recipe = MENU[m.drink].recipe
  const g = useRef<THREE.Group>(null)
  useFrame((state, dt) => {
    if (!g.current) return
    if (!motion.reduced) {
      g.current.rotation.y += dt * 0.2
      g.current.rotation.x = THREE.MathUtils.damp(g.current.rotation.x, -pointer.y * 0.1, 2, dt)
    }
    state.camera.lookAt(0, -0.2, 0)
  })
  const glass = recipe.vessel === 'glass'
  return (
    <>
      <group ref={g}>
        <Drink
          key={weather}
          recipe={recipe}
          fromEmpty
          artKey={0}
          steam={weather !== 'sunny'}
          ware={weather === 'night' ? 'black' : 'white'}
          position={[0, -1.15, 0]}
          scale={glass ? 0.95 : 1.3}
        />
      </group>
      <Tabletop kind="wood" y={-1.15} radius={2.6} wet={weather === 'rainy'} tint={{ rainy: '#7d5a44', sunny: '#c49a72', cloudy: '#a88b74', night: '#3a2c26' }[weather]} />
      <GroundShadow position={[0, -1.145, 0]} opacity={0.5} scale={5} blur={2.4} far={1.35} />
      {weather === 'rainy' && (
        <>
          {/* warm café pendant over the table: cosy against the cold rain behind */}
          <spotLight position={[1.4, 3.6, 1.6]} angle={0.55} penumbra={1} intensity={34} decay={1.6} color="#ffc98f" />
          <Bokeh />
          <RainStreaks />
          <RainRipples />
        </>
      )}
      {weather === 'sunny' && (
        <>
          <SunDisc />
          <Sparkles position={[0, 1.6, -1]} count={60} scale={[6, 2.4, 2]} size={3} speed={0.4} color="#fff2c8" />
        </>
      )}
      {weather === 'cloudy' && <Sparkles position={[0, 1.6, -1.5]} count={90} scale={[7, 2.4, 2]} size={12} speed={0.15} color="#e8edf2" opacity={0.25} />}
      {weather === 'night' && (
        <>
          <Stars radius={30} depth={20} count={1800} factor={3} fade speed={0.6} />
          <mesh position={[-2, 1.6, -4]}>
            <sphereGeometry args={[0.45, 32, 32]} />
            <meshBasicMaterial color="#f4ecd6" toneMapped={false} />
          </mesh>
        </>
      )}
    </>
  )
}

function codeToWeather(code: number, temp: number, isDay: number): Weather {
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) return 'rainy'
  if (!isDay) return 'night'
  if (temp >= 22 && code <= 2) return 'sunny'
  return code <= 1 ? 'sunny' : 'cloudy'
}

export function Mood() {
  const { weather, setWeather } = useCoffeeStore(useShallow((s) => ({ weather: s.weather, setWeather: s.setWeather })))
  const m = MOODS[weather]
  const [locating, setLocating] = useState(false)
  const [local, setLocal] = useState<string | null>(null)

  const detectLocal = () => {
    if (!navigator.geolocation) return setLocal('Location not available')
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.latitude.toFixed(2)}&longitude=${coords.longitude.toFixed(2)}&current=temperature_2m,weather_code,is_day`
          const r = await fetch(url)
          const j = await r.json()
          const w = codeToWeather(j.current.weather_code, j.current.temperature_2m, j.current.is_day)
          setWeather(w)
          setLocal(`${Math.round(j.current.temperature_2m)}°C where you are`)
        } catch {
          setLocal('Could not fetch weather')
        } finally {
          setLocating(false)
        }
      },
      () => {
        setLocating(false)
        setLocal('Location permission denied')
      },
      { timeout: 8000 },
    )
  }

  return (
    <section id="mood" className={clsx('relative overflow-hidden transition-colors duration-700', m.dark ? 'text-cream' : 'text-espresso')}>
      {(Object.keys(MOODS) as Weather[]).map((w) => (
        <div key={w} className="absolute inset-0 transition-opacity duration-1000" style={{ background: MOODS[w].bg, opacity: w === weather ? 1 : 0 }} />
      ))}
      <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-5 py-24 md:px-10 md:py-32 lg:grid-cols-2">
        <div>
          <SectionLabel n="06">Weather &amp; mood</SectionLabel>
          <Reveal className="mt-6 font-display text-5xl font-light leading-[0.95] tracking-tight md:text-7xl">{"What's it like *outside?*"}</Reveal>
          <p className="mt-6 max-w-md text-sm leading-relaxed opacity-75">Tell us the weather, or let us check, and we'll pour the right cup.</p>

          <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(Object.keys(MOODS) as Weather[]).map((w) => {
              const { Icon, label } = MOODS[w]
              const active = w === weather
              return (
                <button
                  key={w}
                  onClick={() => setWeather(w)}
                  className={clsx(
                    'flex flex-col items-center gap-2 rounded-2xl border py-5 transition-all',
                    active ? 'border-current bg-current/10 scale-105' : 'border-current/20 hover:border-current/60',
                  )}
                >
                  <Icon className="h-6 w-6" />
                  <span className="text-sm font-semibold">{label}</span>
                </button>
              )
            })}
          </div>
          <button onClick={detectLocal} className="mt-4 flex items-center gap-2 text-sm font-medium underline-offset-4 opacity-80 hover:underline hover:opacity-100">
            {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />}
            Use my local weather
            {local && <span className="opacity-60">· {local}</span>}
          </button>

          <div key={weather} className="mt-10 animate-[rise_.8s_cubic-bezier(.16,1,.3,1)] border-t border-current/20 pt-6">
            <div className="text-[11px] uppercase tracking-[0.3em] opacity-60">We'd pour you</div>
            <div className="mt-2 font-display text-4xl italic">{m.title}</div>
            <p className="mt-2 max-w-md text-sm opacity-75">{m.copy}</p>
          </div>
        </div>

        <SceneCanvas className="h-[500px] w-full md:h-[640px]" camera={{ position: [0, 2.4, 5.8], fov: 34 }} tone={weather === 'rainy' || weather === 'cloudy' ? 'cool' : weather === 'night' ? 'night' : 'warm'}>
          <MoodScene weather={weather} />
          <EdgeFade shape="radial" rx={0.5} ry={0.52} inner={0.62} />
        </SceneCanvas>
      </div>
    </section>
  )
}
