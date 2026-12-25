import {
  lazy,
  memo,
  startTransition,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import clsx from 'clsx'
import * as THREE from 'three'
import { Boundary } from '../components/Boundary'
import { CupMark } from '../components/Ui'
import { HDRI } from '../lib/files'
import { DPR_STEPS, forced, nextStep, effectiveDpr, stepFor, TARGET_MS, TOO_SLOW_MS, useQuality, webgl } from '../lib/quality'
import { reportError } from '../lib/report'
import { calibration, warmState } from '../lib/warmup'
import { useCoffeeStore } from '../store/useCoffeeStore'

// Its own chunk: the light mode never needs it. If it can't be downloaded, use the light mode.
const Effects = lazy<ComponentType<{ focus?: [number, number, number] }>>(() =>
  import('./Effects').catch((error) => {
    reportError('effects', error)
    useQuality.getState().downgrade()
    return { default: () => null }
  }),
)

interface Props {
  children: ReactNode
  className?: string
  camera?: { position: [number, number, number]; fov?: number }
  shadows?: boolean
  /** lighting mood */
  tone?: 'warm' | 'cool' | 'night'
  envIntensity?: number
  /** post-processing (AO, bloom, filmic tone mapping); only ever runs on the high tier */
  effects?: boolean
  /** world point to keep in focus; turns on depth of field (high tier only) */
  focus?: [number, number, number]
}

/**
 * Per-mood light rig. warm: the house look. cool (rain, clouds): overcast, so a dimmer key
 * and softer top light that leave shading on white porcelain, and a cold window light from
 * behind instead of the warm lamp. night: moonlit key, warm lamp behind.
 */
const LIGHTS = {
  warm: { key: '#ffe2c2', keyI: 2.4, back: '#ffb98a', backI: 18, env: 0.9, top: 2.2 },
  cool: { key: '#d4e0f2', keyI: 1.25, back: '#a9c6ff', backI: 26, env: 0.55, top: 1.1 },
  night: { key: '#9aa4ff', keyI: 2.4, back: '#ffb98a', backI: 18, env: 0.55, top: 2.2 },
}

/**
 * The page opens with the warm HDRI only. Another one (1.6 MB, just for the mood section at the
 * bottom) is fetched a moment after the page is revealed, and the warm one stands in until then.
 */
function useHdri(tone: keyof typeof HDRI) {
  const wanted = HDRI[tone]
  const loaded = useCoffeeStore((s) => s.loaded)
  const [ready, setReady] = useState([HDRI.warm])
  const missing = !ready.includes(wanted)
  useEffect(() => {
    if (!missing || !loaded) return
    // in a transition the scene stays on screen while the file loads; not during the hero's entrance
    const id = setTimeout(() => startTransition(() => setReady((r) => [...r, wanted])), 3000)
    return () => clearTimeout(id)
  }, [missing, loaded, wanted])
  return missing ? HDRI.warm : wanted
}

/**
 * The studio: HDRI plus soft-box Lightformers. Memoised on purpose: drei re-renders the
 * environment cube (and three re-filters it) whenever this element's children change identity,
 * so inline Lightformers rebuilt the reflections on every re-render of the canvas, e.g. each
 * time it scrolled into view.
 */
const Studio = memo(function Studio(props: StudioProps) {
  const files = useHdri(props.tone)
  // if an HDRI can't be loaded: the warm one, and without that just the soft boxes
  return (
    <Boundary
      name="lighting"
      fallback={
        <Boundary name="lighting" fallback={<Rig {...props} />}>
          <Rig {...props} files={HDRI.warm} />
        </Boundary>
      }
    >
      <Rig {...props} files={files} />
    </Boundary>
  )
})

interface StudioProps {
  tone: keyof typeof LIGHTS
  intensity: number
}

function Rig({ tone, intensity, files }: StudioProps & { files?: string }) {
  const { key, top, env } = LIGHTS[tone]
  const gl = useThree((s) => s.gl)
  // a restored WebGL context has lost the cube; re-rendering gives Environment new children, which redraws it
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const canvas = gl.domElement
    canvas.addEventListener('webglcontextrestored', redraw)
    return () => canvas.removeEventListener('webglcontextrestored', redraw)
  }, [gl])
  return (
    <Environment files={files} resolution={256} environmentIntensity={intensity * env}>
      {/* without an HDRI: a plain grey room, or everything between the soft boxes would be black */}
      {!files && <color attach="background" args={['#9c9895']} />}
      <Lightformer form="rect" intensity={top} color="#fff6ea" position={[0, 5, 1]} rotation-x={Math.PI / 2} scale={[5, 3, 1]} />
      <Lightformer form="rect" intensity={1.4} color={key} position={[-5, 1.5, 1]} rotation-y={Math.PI / 2} scale={[3, 5, 1]} />
      <Lightformer form="rect" intensity={0.8} color="#ffcfa8" position={[5, 1, -2]} rotation-y={-Math.PI / 2} scale={[3, 5, 1]} />
      {/* thin back-light strips: a clean rim highlight down the edges of cups and bottles */}
      <Lightformer form="rect" intensity={3} color="#fff1e0" position={[3.2, 1.2, -4]} scale={[0.35, 6, 1]} />
      <Lightformer form="rect" intensity={1.6} color="#ffd9b8" position={[-3.2, 1.2, -4]} scale={[0.25, 6, 1]} />
    </Environment>
  )
}

/**
 * The browser may take the GPU away (memory pressure, a driver reset, a phone's tab coming back).
 * Usually it hands it back and three.js carries on; if it doesn't, start the canvas over.
 */
function ContextGuard({ onDead }: { onDead: () => void }) {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    const canvas = gl.domElement
    let timer: ReturnType<typeof setTimeout>
    const lost = () => {
      clearTimeout(timer)
      timer = setTimeout(onDead, 3000)
    }
    const restored = () => clearTimeout(timer)
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', restored)
    return () => {
      clearTimeout(timer)
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
    }
  }, [gl, onDead])
  return null
}

/** Stands in for a scene that can't be shown. The page around it keeps working. */
function NoScene() {
  return (
    <div className="pointer-events-none grid h-full w-full place-items-center" data-no-scene>
      <CupMark className="h-40 w-44 text-caramel opacity-60" />
    </div>
  )
}

/** Glass/ice refraction renders into a smaller buffer (it is blurry anyway). */
function QualitySync({ low }: { low: boolean }) {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    gl.transmissionResolutionScale = low ? 0.5 : 0.75
  }, [gl, low])
  return null
}

/**
 * Mounted after the scene's assets have loaded: compiles every shader (in parallel where the
 * browser supports it), then renders one frame so lighting maps, shadow maps and textures are
 * built now, behind the loading screen, instead of freezing the page on first scroll-in.
 */
function Warmup({ composed, inView, rewarm, onDone }: { composed: boolean; inView: { current: boolean }; rewarm: { current: boolean }; onDone: () => void }) {
  // read once on mount: the shader variants depend on it, a later change must not re-run this
  const toBuffer = useRef(composed)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const advance = useThree((s) => s.advance)
  const get = useThree((s) => s.get)
  useEffect(() => {
    let alive = true
    // The composer draws the scene into a buffer, which needs different (linear output) shaders
    // than drawing to the canvas. Bind one while compiling, or the wrong set gets built.
    const target = toBuffer.current ? new THREE.WebGLRenderTarget(1, 1) : null
    if (target) gl.setRenderTarget(target)
    const compiled = gl.compileAsync(scene, camera) // picks the shaders synchronously
    if (target) gl.setRenderTarget(null)
    compiled
      .catch(() => undefined)
      .finally(() => target?.dispose())
      .then(() => {
        if (!alive) return
        if (rewarm.current) {
          // quality changed while the page is in use: draw one frame without moving time on
          const { clock, frameloop } = get()
          if (frameloop === 'never') advance(clock.elapsedTime)
          return
        }
        // Off-screen scenes take one huge step so their cups are already full when first seen.
        // The one in view (the hero) starts its turntable from the beginning instead.
        advance(inView.current ? 1 / 60 : performance.now())
        onDone()
      })
    return () => {
      alive = false
    }
  }, [gl, scene, camera, advance, get, inView, rewarm, onDone])
  return null
}

/**
 * Times the canvas in view behind the loading screen and settles on the sharpest density step
 * that runs smoothly, so visitors don't see the quality change. Other canvases derive their
 * step from the same measurement.
 */
function Calibrate({ inView, onStep }: { inView: { current: boolean }; onStep: (step: number) => void }) {
  const get = useThree((s) => s.get)
  useEffect(() => {
    if (!inView.current) return
    const run = async () => {
      calibration.run = null // once only
      const { gl, size, clock, advance, setDpr } = get()
      const ctx = gl.getContext()
      const pixel = new Uint8Array(4)
      const frame = () => {
        const start = performance.now()
        advance(clock.elapsedTime) // same moment again: nothing in the scene moves
        ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, pixel) // waits for the GPU
        return performance.now() - start
      }
      calibration.running = true
      try {
        let step = 0
        for (;;) {
          setDpr(effectiveDpr(step))
          frame() // re-creates the buffers, so it doesn't count
          const ms = Math.min(frame(), frame(), frame())
          const dpr = effectiveDpr(step)
          // even at the lowest density, going by pixel count: don't keep a slow GPU busy finding out
          if (ms * (effectiveDpr(DPR_STEPS.length - 1) / dpr) ** 2 > TOO_SLOW_MS) {
            useQuality.getState().downgrade()
            return
          }
          const area = size.width * size.height
          const cost = ms / ((area * dpr ** 2) / 1e6)
          const next = nextStep(step)
          if (ms <= TARGET_MS || next === null) {
            onStep(step)
            useQuality.getState().setCost(cost)
            return
          }
          step = Math.max(next, stepFor(area, cost))
          await new Promise(requestAnimationFrame) // keep the loading animation going
        }
      } finally {
        calibration.running = false
      }
    }
    calibration.run = run
    return () => {
      if (calibration.run === run) calibration.run = null
    }
  }, [get, inView, onStep])
  return null
}

/** Rough cost per pixel without depth of field, relative to with it (hero vs pour on an M1). */
const NO_DOF_COST = 0.7

/**
 * Canvas that only renders while on screen (IntersectionObserver),
 * lit by a real studio HDRI plus soft-box Lightformers for crisp highlights.
 */
export function SceneCanvas({ children, className, camera, shadows = true, tone = 'warm', envIntensity = 1, effects = true, focus }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const low = useQuality((s) => s.tier) === 'low'
  const downgrade = useQuality((s) => s.downgrade)
  // nothing can be seen behind the loading screen, so don't spend the GPU on it while shaders compile
  const loaded = useCoffeeStore((s) => s.loaded)
  const inView = useRef(false)

  // sharpness: measured for the canvas in view at load, estimated from that for the others, and
  // lowered one step at a time if the frame rate still drops
  const cost = useQuality((s) => s.msPerMegapixel)
  const [step, setStep] = useState(0)
  const measured = useRef(false)
  const onMeasured = useCallback((s: number) => {
    measured.current = true
    setStep(s)
  }, [])
  useEffect(() => {
    const el = ref.current
    if (cost === null || measured.current || !el) return
    setStep(stepFor(el.clientWidth * el.clientHeight, cost * (focus ? 1 : NO_DOF_COST)))
    // only when the measurement arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cost])
  const slower = useCallback(() => {
    if (forced) return
    const next = nextStep(step)
    if (next === null) downgrade()
    else setStep(next)
  }, [step, downgrade])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    // render only while actually on screen, so at most one or two canvases are ever busy
    const io = new IntersectionObserver(
      ([e]) => {
        inView.current = e.isIntersecting
        setVisible(e.isIntersecting)
      },
      { rootMargin: '0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // count this canvas in the loading screen's "scenes ready" check
  const warmed = useRef(false)
  useEffect(() => {
    warmState.total++
    return () => {
      warmState.total--
      if (warmed.current) warmState.done--
      warmed.current = false
    }
  }, [])
  // switched to the light mode behind the loading screen: its shaders count as not ready yet
  const tierSeen = useRef(low)
  useLayoutEffect(() => {
    if (tierSeen.current === low) return
    tierSeen.current = low
    if (useCoffeeStore.getState().loaded || !warmed.current) return
    warmed.current = false
    warmState.done--
  }, [low])
  const onWarm = useCallback(() => {
    if (warmed.current) return
    warmed.current = true
    warmState.done++
  }, [])

  // a new key gives a new <Canvas>, with a new WebGL context
  const [attempt, setAttempt] = useState(0)
  const restart = useCallback(() => setAttempt((n) => n + 1), [])

  const L = LIGHTS[tone]
  const key = L.key

  return (
    <div ref={ref} className={clsx('scene', className)}>
      {!webgl || attempt > 2 ? (
        <NoScene />
      ) : (
        <Boundary name="scene" fallback={<NoScene />} onError={onWarm}>
          <Canvas
            key={attempt}
            frameloop={visible && loaded ? 'always' : 'never'}
            dpr={low ? 1 : [1, DPR_STEPS[step]]}
            shadows={shadows ? 'percentage' : false}
            camera={{ position: camera?.position ?? [0, 1.6, 4.2], fov: camera?.fov ?? 35 }}
            gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
            onCreated={({ gl }) => {
              gl.localClippingEnabled = true
              // asking for each shader's log blocks the page until it has compiled; only useful in development
              gl.debug.checkShaderErrors = import.meta.env.DEV
              // used when the composer is off (low tier); with effects on, the ToneMapping pass does this
              gl.toneMapping = THREE.NeutralToneMapping
              gl.toneMappingExposure = 1
            }}
          >
            <QualitySync low={low} />
            <ContextGuard onDead={restart} />
            {/* below 40 fps: one step less sharp, and only after the last step the light mode */}
            {!low && visible && loaded && <PerformanceMonitor key={step} onDecline={slower} />}
            <Suspense fallback={null}>
              {/* no ambient light: the HDRI is the fill, so creases and the shadow side stay dark */}
              <directionalLight
                position={[2.5, 5, 3]}
                intensity={L.keyI}
                color={key}
                castShadow={shadows && !low}
                shadow-mapSize={[2048, 2048]}
                shadow-bias={-0.0006}
                shadow-normalBias={0.045}
                shadow-radius={6}
                shadow-camera-left={-4}
                shadow-camera-right={4}
                shadow-camera-top={4}
                shadow-camera-bottom={-4}
              />
              <spotLight position={[-4, 3, -3]} angle={0.5} penumbra={1} intensity={L.backI} color={L.back} />
              <Studio tone={tone} intensity={envIntensity} />
              {children}
              {effects && !low && <Effects focus={focus} />}
              {/* the light mode needs its own shaders, so a switch warms every canvas up again */}
              <Warmup key={low ? 'low' : 'high'} composed={effects && !low} inView={inView} rewarm={warmed} onDone={onWarm} />
              {effects && !low && !forced && <Calibrate inView={inView} onStep={onMeasured} />}
            </Suspense>
          </Canvas>
        </Boundary>
      )}
    </div>
  )
}
