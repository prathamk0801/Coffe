import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CAFE, isOpen } from '../src/content/cafe'
import { MENU } from '../src/content/menu'
import { MACHINE } from '../src/content/text'
import { kcalOf, priceOf, recipeFromBuild } from '../src/lib/drinks'
import type { BuildState } from '../src/store/useCoffeeStore'

const build: BuildState = { size: 'M', milk: 'whole', sugar: 1, syrup: 'none', ice: false }

describe('drinks', () => {
  it('adds up the price', () => {
    expect(priceOf(build)).toBeCloseTo(4.5)
    expect(priceOf({ size: 'L', milk: 'oat', sugar: 3, syrup: 'caramel', ice: true })).toBeCloseTo(6.4)
  })
  it('counts calories by size', () => {
    expect(kcalOf(build)).toBe(136)
    expect(kcalOf({ ...build, milk: 'none', sugar: 0 })).toBe(5)
  })
  it('serves iced drinks in a glass, without foam or latte art', () => {
    const iced = recipeFromBuild({ ...build, ice: true })
    expect(iced.vessel).toBe('glass')
    expect(iced.art).toBe('none')
    expect(iced.layers.map((l) => l.label)).not.toContain('Foam')
  })
  it('fills every menu drink with layers that add up to one', () => {
    for (const m of MENU) expect(m.recipe.layers.reduce((sum, l) => sum + l.h, 0)).toBeCloseTo(1)
  })
})

describe('content', () => {
  const at = (hour: number, minute = 0) => new Date(2026, 0, 5, hour, minute)
  it('is open from the first to the last hour', () => {
    expect(isOpen(at(CAFE.opens - 1, 59))).toBe(false)
    expect(isOpen(at(CAFE.opens))).toBe(true)
    expect(isOpen(at(CAFE.closes - 1, 59))).toBe(true)
    expect(isOpen(at(CAFE.closes))).toBe(false)
  })
  it('describes the machine steps in the order they run', async () => {
    const { MACHINE_STEPS } = await import('../src/store/useCoffeeStore')
    expect(MACHINE.steps.map((s) => s.mode)).toEqual(MACHINE_STEPS.map((s) => s.mode))
  })
})

describe('sharpness steps', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubGlobal('devicePixelRatio', 2)
  })
  afterEach(() => vi.unstubAllGlobals())
  const load = async (dpr: number) => {
    const quality = await import('../src/lib/quality')
    vi.stubGlobal('window', { devicePixelRatio: dpr })
    return quality
  }
  it('stays sharp on a fast GPU and steps down on a slow one', async () => {
    const { stepFor, DPR_STEPS } = await load(2)
    expect(stepFor(1e6, 1)).toBe(0)
    expect(stepFor(1e6, 100)).toBe(DPR_STEPS.length - 1)
  })
  it('skips steps that change nothing on a low-density screen', async () => {
    const { nextStep } = await load(1.25)
    expect(nextStep(0)).toBe(3)
    expect(nextStep(3)).toBeNull()
  })
})

describe('espresso machine', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('window', globalThis)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  it('runs grind, brew and steam in order and counts one drink', async () => {
    const { MACHINE_STEPS, useCoffeeStore } = await import('../src/store/useCoffeeStore')
    const s = useCoffeeStore
    for (const step of MACHINE_STEPS) {
      s.getState().nextMachineStep()
      s.getState().nextMachineStep() // a second press while running does nothing
      expect(s.getState().machine).toBe(step.mode)
      vi.advanceTimersByTime(step.ms)
      expect(s.getState().machine).toBe('idle')
    }
    expect(s.getState().machineStep).toBe(3)
    expect(s.getState().shots).toBe(1)
    s.getState().resetMachine()
    expect(s.getState().machineStep).toBe(0)
  })
})
