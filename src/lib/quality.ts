import { create } from 'zustand'

export type Tier = 'high' | 'low'

/**
 * Rough first guess at what the GPU can handle, before anything renders.
 * Integrated / older / software GPUs, phones and low core counts start on 'low'.
 * Override for testing with ?quality=low or ?quality=high.
 */
function detectTier(): Tier {
  if (typeof window === 'undefined') return 'high'
  const forced = new URLSearchParams(window.location.search).get('quality')
  if (forced === 'low' || forced === 'high') return forced
  if (window.matchMedia('(max-width: 767px)').matches) return 'low'
  if ((navigator.hardwareConcurrency ?? 8) <= 4) return 'low'
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      const renderer = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      if (/swiftshader|llvmpipe|software|microsoft basic|intel.*(hd|uhd)|mali|adreno|powervr|apple gpu/i.test(renderer)) return 'low'
    }
  } catch {
    return 'low'
  }
  return 'high'
}

interface QualityStore {
  tier: Tier
  /** permanent downgrade, e.g. when the frame rate keeps dropping */
  downgrade: () => void
}

const forced = typeof window !== 'undefined' && /[?&]quality=(low|high)\b/.test(window.location.search)

export const useQuality = create<QualityStore>((set) => ({
  tier: detectTier(),
  // a tier forced from the URL stays put
  downgrade: () => !forced && set({ tier: 'low' }),
}))

const applyClass = (t: Tier) => document.documentElement.classList.toggle('q-low', t === 'low')
if (typeof document !== 'undefined') {
  applyClass(useQuality.getState().tier)
  useQuality.subscribe((s) => applyClass(s.tier))
}
