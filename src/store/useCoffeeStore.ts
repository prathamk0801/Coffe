import { create } from 'zustand'

export type Size = 'S' | 'M' | 'L'
export type Milk = 'none' | 'whole' | 'oat' | 'almond'
export type Syrup = 'none' | 'vanilla' | 'caramel' | 'hazelnut'
export type MachineMode = 'idle' | 'grinding' | 'brewing' | 'steaming'
export type Weather = 'rainy' | 'sunny' | 'cloudy' | 'night'
export type DrinkId = 'latte' | 'cappuccino' | 'coldbrew' | 'mocha'

export interface BuildState {
  size: Size
  milk: Milk
  sugar: number
  syrup: Syrup
  ice: boolean
}

interface CoffeeStore {
  loaded: boolean
  setLoaded: (v: boolean) => void

  // menu viewer
  drink: DrinkId
  setDrink: (d: DrinkId) => void
  cutaway: boolean
  toggleCutaway: () => void
  artKey: number
  replayArt: () => void

  // builder
  build: BuildState
  setBuild: <K extends keyof BuildState>(k: K, v: BuildState[K]) => void

  // espresso machine
  machine: MachineMode
  /** completed steps of the guided shot: 0 = fresh, 3 = drink ready */
  machineStep: number
  shots: number
  /** run the next step in order (grind -> brew -> steam & pour) */
  nextMachineStep: () => void
  resetMachine: () => void

  // mood
  weather: Weather
  setWeather: (w: Weather) => void

  // packaging
  bag: number
  setBag: (i: number) => void

  cart: number
  addToCart: () => void
}

/** The guided espresso sequence. Durations are real-time ms of each animation. */
export const MACHINE_STEPS: { mode: Exclude<MachineMode, 'idle'>; ms: number }[] = [
  { mode: 'grinding', ms: 2800 },
  { mode: 'brewing', ms: 5200 },
  { mode: 'steaming', ms: 6400 },
]

/** Timing of the running step, read every frame without re-rendering. */
export const machineRun = { start: 0, ms: 1, timer: undefined as number | undefined }
export const machineProgress = () => Math.min(1, (performance.now() - machineRun.start) / machineRun.ms)

export const useCoffeeStore = create<CoffeeStore>((set, get) => ({
  loaded: false,
  setLoaded: (loaded) => set({ loaded }),

  drink: 'latte',
  setDrink: (drink) => set({ drink, artKey: Date.now() }),
  cutaway: false,
  toggleCutaway: () => set((s) => ({ cutaway: !s.cutaway })),
  artKey: 0,
  replayArt: () => set({ artKey: Date.now() }),

  build: { size: 'M', milk: 'whole', sugar: 1, syrup: 'none', ice: false },
  setBuild: (k, v) => set((s) => ({ build: { ...s.build, [k]: v } })),

  machine: 'idle',
  machineStep: 0,
  shots: 0,
  nextMachineStep: () => {
    const s = get()
    if (s.machine !== 'idle' || s.machineStep >= MACHINE_STEPS.length) return
    const step = MACHINE_STEPS[s.machineStep]
    machineRun.start = performance.now()
    machineRun.ms = step.ms
    set({ machine: step.mode })
    window.clearTimeout(machineRun.timer)
    machineRun.timer = window.setTimeout(() => {
      set((x) => ({ machine: 'idle', machineStep: x.machineStep + 1, shots: step.mode === 'steaming' ? x.shots + 1 : x.shots }))
    }, step.ms)
  },
  resetMachine: () => {
    window.clearTimeout(machineRun.timer)
    set({ machine: 'idle', machineStep: 0 })
  },

  weather: 'rainy',
  setWeather: (weather) => set({ weather }),

  bag: 0,
  setBag: (bag) => set({ bag }),

  cart: 0,
  addToCart: () => set((s) => ({ cart: s.cart + 1 })),
}))

/** Mutable, non-reactive values read inside useFrame (no re-renders). */
export const scrollState = {
  hero: 0, // 0..1 as hero scrolls out
  pour: 0, // 0..1 pinned pour scene
  velocity: 0,
}
