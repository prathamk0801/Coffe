/**
 * Every 3D canvas compiles its shaders, builds its lighting maps and uploads its textures
 * once up front, behind the loading screen. Without this, each canvas did that work the
 * first time it scrolled into view, freezing the page for up to ~1.4 s on integrated GPUs.
 */
export const warmState = { total: 0, done: 0 }

/**
 * Speed test of the canvas in view, run once behind the loading screen when nothing else is
 * compiling. `running` tells its scene to pose as it will be seen (the hero is still scaled to 0).
 */
export const calibration = { run: null as null | (() => Promise<void>), running: false }

/** Resolves to true once every mounted canvas has rendered its first frame, or to false after `timeout`. */
export function scenesWarm(timeout = 20000) {
  return new Promise<boolean>((resolve) => {
    const start = performance.now()
    const check = () => {
      const warm = warmState.total > 0 && warmState.done >= warmState.total
      if (warm || performance.now() - start > timeout) resolve(warm)
      else setTimeout(check, 100)
    }
    setTimeout(check, 300)
  })
}
