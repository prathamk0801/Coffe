import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { Bloom, DepthOfField, EffectComposer, N8AO } from '@react-three/postprocessing'
import { MaskFunction, type DepthOfFieldEffect } from 'postprocessing'
import * as THREE from 'three'
import { useQuality } from '../lib/quality'
import { warmState } from '../lib/warmup'
import { PremultipliedToneMappingEffect } from './PremultipliedToneMapping'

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

const HDRI = {
  warm: '/assets/brown_photostudio_02_1k.hdr',
  cool: '/assets/studio_small_09_1k.hdr',
  night: '/assets/studio_small_09_1k.hdr',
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
 * Photographic finish, high tier only:
 * - N8AO: contact darkening in creases (cup/saucer joint, handle, machine seams).
 *   Full resolution on purpose: halfRes upsampling left a dark ring round every silhouette,
 *   which shows on the transparent canvas wherever an object passes over the HTML text.
 * - depth of field (optional): product-shot focus falloff
 * - bloom: only true HDR highlights (glaze/chrome speculars) bleed a little
 * - tone mapping: the composer turns the renderer's own tone mapping off, so this effect has
 *   to be the last one. Neutral, like the renderer (AgX was tried and greyed out the browns),
 *   and alpha-correct for the transparent canvas: see PremultipliedToneMapping.
 */
function Effects({ focus }: { focus?: [number, number, number] }) {
  const toneMapping = useMemo(() => new PremultipliedToneMappingEffect(), [])
  useEffect(() => () => toneMapping.dispose(), [toneMapping])
  return (
    <>
      <KeepRendererSize />
      <EffectComposer multisampling={4}>
        <N8AO quality="medium" aoRadius={0.35} distanceFalloff={0.6} intensity={2.2} color="#1a0d06" />
        {focus ? <DepthOfField ref={keepAlpha} target={focus} worldFocusRange={2.6} bokehScale={2.5} /> : <></>}
        <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.25} intensity={0.35} />
        <primitive object={toneMapping} />
      </EffectComposer>
    </>
  )
}

/**
 * The wrapper's DoF writes its blur mask into the alpha channel, which turns the empty
 * (transparent) parts of the canvas opaque black and hides the HTML behind it.
 * MULTIPLY_RGB keeps the mask in its own texture, so the canvas alpha survives.
 */
const keepAlpha = (dof: DepthOfFieldEffect | null) => {
  if (dof) dof.maskFunction = MaskFunction.MULTIPLY_RGB
}

/**
 * Undoes two side effects of @react-three/postprocessing's composer, every frame before
 * anything else renders (priority -1: ahead of ContactShadows at 0 and the composer at 1).
 *
 * - Size: it keeps the canvas size in one module-level vector shared by every composer, so
 *   with several canvases on the page a new composer can resize its renderer (and the canvas
 *   element's CSS) to another canvas's size. Snap the renderer back to this canvas's size.
 * - autoClear: it leaves the renderer's autoClear off between frames. ContactShadows relies
 *   on it to clear its depth target, so without it every frame's shadow piled onto the last
 *   and a spinning cup smeared a grey square over the whole shadow plane. The composer
 *   switches autoClear on for its own render anyway, so turning it back on costs nothing.
 */
const _size = new THREE.Vector2()
function KeepRendererSize() {
  useFrame(({ gl, size }) => {
    gl.autoClear = true
    gl.getSize(_size)
    if (_size.x !== size.width || _size.y !== size.height) gl.setSize(size.width, size.height)
  }, -1)
  return null
}

/**
 * Mounted after the scene's assets have loaded: compiles every shader (in parallel where the
 * browser supports it), then renders one frame so lighting maps, shadow maps and textures are
 * built now, behind the loading screen, instead of freezing the page on first scroll-in.
 */
function Warmup({ onDone }: { onDone: () => void }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const advance = useThree((s) => s.advance)
  useEffect(() => {
    let alive = true
    gl.compileAsync(scene, camera)
      .catch(() => undefined)
      .then(() => {
        if (!alive) return
        advance(performance.now())
        onDone()
      })
    return () => {
      alive = false
    }
  }, [gl, scene, camera, advance, onDone])
  return null
}

/**
 * Canvas that only renders while on screen (IntersectionObserver),
 * lit by a real studio HDRI plus soft-box Lightformers for crisp highlights.
 */
export function SceneCanvas({ children, className, camera, shadows = true, tone = 'warm', envIntensity = 1, effects = true, focus }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const low = useQuality((s) => s.tier) === 'low'
  const downgrade = useQuality((s) => s.downgrade)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    // render only while actually on screen, so at most one or two canvases are ever busy
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '0px' })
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
  const onWarm = useCallback(() => {
    if (warmed.current) return
    warmed.current = true
    warmState.done++
  }, [])

  const L = LIGHTS[tone]
  const key = L.key

  return (
    <div ref={ref} className={className}>
      <Canvas
        frameloop={visible ? 'always' : 'never'}
        dpr={low ? 1 : [1, 1.75]}
        shadows={shadows ? 'soft' : false}
        camera={{ position: camera?.position ?? [0, 1.6, 4.2], fov: camera?.fov ?? 35 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.localClippingEnabled = true
          // used when the composer is off (low tier); with effects on, the ToneMapping pass does this
          gl.toneMapping = THREE.NeutralToneMapping
          gl.toneMappingExposure = 1
        }}
      >
        <QualitySync low={low} />
        {/* switch to the light mode for good if this device can't hold ~50 fps */}
        {!low && visible && <PerformanceMonitor onDecline={downgrade} />}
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
          <Environment files={HDRI[tone]} resolution={256} environmentIntensity={envIntensity * L.env}>
            <Lightformer form="rect" intensity={L.top} color="#fff6ea" position={[0, 5, 1]} rotation-x={Math.PI / 2} scale={[5, 3, 1]} />
            <Lightformer form="rect" intensity={1.4} color={key} position={[-5, 1.5, 1]} rotation-y={Math.PI / 2} scale={[3, 5, 1]} />
            <Lightformer form="rect" intensity={0.8} color="#ffcfa8" position={[5, 1, -2]} rotation-y={-Math.PI / 2} scale={[3, 5, 1]} />
            {/* thin back-light strips: a clean rim highlight down the edges of cups and bottles */}
            <Lightformer form="rect" intensity={3} color="#fff1e0" position={[3.2, 1.2, -4]} scale={[0.35, 6, 1]} />
            <Lightformer form="rect" intensity={1.6} color="#ffd9b8" position={[-3.2, 1.2, -4]} scale={[0.25, 6, 1]} />
          </Environment>
          {children}
          {effects && !low && <Effects focus={focus} />}
          <Warmup onDone={onWarm} />
        </Suspense>
      </Canvas>
    </div>
  )
}
