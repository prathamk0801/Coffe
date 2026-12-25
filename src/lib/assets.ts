import { useProgress } from '@react-three/drei'
import { warmState } from './warmup'

/**
 * Resolves once three's loading manager has finished (HDRI, textures), or when nothing has
 * arrived for `timeout` ms. Kept out of the first bundle, because it pulls in three.js.
 */
export function assetsReady(timeout = 15000) {
  return new Promise<void>((resolve) => {
    let seen = -1
    let since = performance.now()
    const check = () => {
      const s = useProgress.getState()
      if (s.loaded !== seen) {
        seen = s.loaded
        since = performance.now()
      }
      // scenes that failed count as done: with none left, there is nothing to wait for
      const settled = warmState.total > 0 && warmState.done >= warmState.total
      if (settled || (!s.active && s.total > 0 && s.loaded >= s.total) || performance.now() - since > timeout) resolve()
      else setTimeout(check, 100)
    }
    setTimeout(check, 100)
  })
}
