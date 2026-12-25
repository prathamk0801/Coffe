/** Small maths used by the scenes and the page alike. */
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
/** Map v from [a,b] to [0,1] clamped. */
export const range = (v: number, a: number, b: number) => clamp01((v - a) / (b - a))
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
/** Slow at both ends (smoothstep). */
export const smooth = (v: number) => v * v * (3 - 2 * v)
