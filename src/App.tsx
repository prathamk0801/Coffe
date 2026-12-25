import { lazy, Suspense } from 'react'
import { preload } from 'react-dom'
import { Boundary } from './components/Boundary'
import { Loader } from './components/Loader'
import { HDRI, WOOD_FILES } from './lib/files'
import { useQuality, webgl } from './lib/quality'

// Requested right away, side by side. The loading screen is in the first, small bundle, so it
// shows while three.js and the page are still downloading.
const site = import('./Site')
const Site = lazy(() => site)
// light mode never uses the effects, so phones and weak GPUs don't download them
if (useQuality.getState().tier === 'high') import('./three/Effects').catch(() => undefined)
// three.js asks for these only once it is running; have them on the way by then
if (webgl) {
  preload(HDRI.warm, { as: 'fetch', crossOrigin: 'anonymous', fetchPriority: 'low' })
  for (const file of WOOD_FILES) preload(file, { as: 'image', crossOrigin: 'anonymous', fetchPriority: 'low' })
}

/** When the page itself can't be downloaded or breaks. */
function Broken() {
  return (
    <main role="alert" className="grid min-h-screen place-items-center bg-espresso px-5 text-center text-cream">
      <div>
        <h1 className="font-display text-5xl font-light italic">Something spilled.</h1>
        <p className="mt-4 text-sm text-crema/70">The page didn't load properly. Check your connection and try again.</p>
        <button onClick={() => window.location.reload()} className="mt-8 rounded-full bg-caramel px-6 py-3 text-sm font-semibold text-espresso">
          Reload
        </button>
      </div>
    </main>
  )
}

export default function App() {
  return (
    <div className="grain">
      <Loader />
      <Boundary name="page" fallback={<Broken />}>
        <Suspense fallback={null}>
          <Site />
        </Suspense>
      </Boundary>
    </div>
  )
}
