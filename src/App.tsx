import { lazy, Suspense } from 'react'
import { preload } from 'react-dom'
import { Loader } from './components/Loader'
import { HDRI, WOOD_FILES } from './lib/files'
import { useQuality } from './lib/quality'

// Requested right away, side by side. The loading screen is in the first, small bundle, so it
// shows while three.js and the page are still downloading.
const site = import('./Site')
const Site = lazy(() => site)
// light mode never uses the effects, so phones and weak GPUs don't download them
if (useQuality.getState().tier === 'high') import('./three/Effects').catch(() => undefined)
// three.js asks for these only once it is running; have them on the way by then
preload(HDRI.warm, { as: 'fetch', crossOrigin: 'anonymous', fetchPriority: 'low' })
for (const file of WOOD_FILES) preload(file, { as: 'image', crossOrigin: 'anonymous', fetchPriority: 'low' })

export default function App() {
  return (
    <div className="grain">
      <Loader />
      <Suspense fallback={null}>
        <Site />
      </Suspense>
    </div>
  )
}
