/**
 * Every 3D canvas compiles its shaders, builds its lighting maps and uploads its textures
 * once up front, behind the loading screen. Without this, each canvas did that work the
 * first time it scrolled into view, freezing the page for up to ~1.4 s on integrated GPUs.
 */
export const warmState = { total: 0, done: 0 }

/** Resolves once every mounted canvas has rendered its first frame (or after `timeout`). */
export function scenesWarm(timeout = 20000) {
  return new Promise<void>((resolve) => {
    const start = performance.now()
    const check = () => {
      if ((warmState.total > 0 && warmState.done >= warmState.total) || performance.now() - start > timeout) resolve()
      else setTimeout(check, 100)
    }
    setTimeout(check, 300)
  })
}
