import { create } from 'zustand'

export type Tier = 'high' | 'low'

/** Name of the GPU, or null if this browser can't do WebGL 2 at all. */
function probeGpu(): string | null {
  if (typeof window === 'undefined') return ''
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    if (!gl) return null
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return name
  } catch {
    return null
  }
}
const gpu = probeGpu()

/** false: the page shows a drawing in place of every 3D scene */
export const webgl = gpu !== null

/**
 * Rough first guess at what the GPU can handle, before anything renders.
 * Integrated / older / software GPUs, phones and low core counts start on 'low'.
 * Override for testing with ?quality=low or ?quality=high.
 */
function detectTier(): Tier {
  if (typeof window === 'undefined') return 'high'
  if (gpu === null) return 'low'
  const forced = new URLSearchParams(window.location.search).get('quality')
  if (forced === 'low' || forced === 'high') return forced
  if (window.matchMedia('(max-width: 767px)').matches) return 'low'
  if ((navigator.hardwareConcurrency ?? 8) <= 4) return 'low'
  if (/swiftshader|llvmpipe|software|microsoft basic|intel.*(hd|uhd)|mali|adreno|powervr|apple gpu/i.test(gpu)) return 'low'
  return 'high'
}

/**
 * Pixel-density caps of the high tier, sharpest first. The effects cost far more per pixel than
 * the models, so a slower GPU keeps the full look (shadows, AO, depth of field, bloom) and only
 * loses some sharpness. The light mode, without effects, is the last resort.
 */
export const DPR_STEPS = [1.75, 1.5, 1.25, 1]
/** aim for frames no longer than this (ms) */
export const TARGET_MS = 20
/** if even the last step is slower than this, use the light mode */
export const TOO_SLOW_MS = 27

export const effectiveDpr = (step: number) => Math.max(1, Math.min(window.devicePixelRatio, DPR_STEPS[step]))

/** The next step that really lowers the density on this screen, or null if there is none. */
export function nextStep(step: number) {
  for (let i = step + 1; i < DPR_STEPS.length; i++) if (effectiveDpr(i) < effectiveDpr(step)) return i
  return null
}

/** The sharpest step expected to reach TARGET_MS for a canvas of this size (CSS pixels). */
export function stepFor(cssPixels: number, msPerMegapixel: number) {
  let step = 0
  while ((cssPixels / 1e6) * effectiveDpr(step) ** 2 * msPerMegapixel > TARGET_MS) {
    const next = nextStep(step)
    if (next === null) break
    step = next
  }
  return step
}

interface QualityStore {
  tier: Tier
  /** measured GPU cost with depth of field on, or null while unknown (see Calibrate in SceneCanvas) */
  msPerMegapixel: number | null
  setCost: (msPerMegapixel: number) => void
  /** permanent downgrade, e.g. when the frame rate keeps dropping */
  downgrade: () => void
}

/** quality fixed from the URL: no automatic changes */
export const forced = typeof window !== 'undefined' && /[?&]quality=(low|high)\b/.test(window.location.search)

export const useQuality = create<QualityStore>((set) => ({
  tier: detectTier(),
  msPerMegapixel: null,
  setCost: (msPerMegapixel) => set({ msPerMegapixel }),
  // a tier forced from the URL stays put
  downgrade: () => !forced && set({ tier: 'low' }),
}))

const applyClass = (t: Tier) => document.documentElement.classList.toggle('q-low', t === 'low')
if (typeof document !== 'undefined') {
  applyClass(useQuality.getState().tier)
  useQuality.subscribe((s) => applyClass(s.tier))
}
