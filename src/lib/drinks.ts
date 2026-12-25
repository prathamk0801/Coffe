import { C, MENU, MILKS, SIZES, SYRUPS } from '../content/menu'
import type { BuildState, DrinkId } from '../store/useCoffeeStore'

export interface Layer {
  label: string
  color: string
  h: number
  rough?: number
}

export type Art = 'heart' | 'leaf' | 'tulip' | 'none'

export interface Recipe {
  vessel: 'cup' | 'glass' | 'demi'
  layers: Layer[]
  art: Art
  foam?: string // base foam/crema colour for the art disc
  dust?: boolean // cocoa dust
  drizzle?: string | null // syrup drizzle colour
  ice: number
  sugar: number
  fill: number
}

export interface MenuDrink {
  id: DrinkId
  name: string
  kicker: string
  description: string
  price: number
  notes: string[]
  recipe: Recipe
}

export const drinkById = (id: DrinkId) => MENU.find((m) => m.id === id)!

/* ------------------------------------------------------------------ */
/*  Build-your-own                                                     */
/* ------------------------------------------------------------------ */
export function recipeFromBuild(b: BuildState): Recipe {
  const layers: Layer[] = []
  if (b.syrup !== 'none') layers.push({ label: SYRUPS[b.syrup].label + ' syrup', color: SYRUPS[b.syrup].color, h: 0.1 })
  if (b.milk === 'none') {
    layers.push({ label: b.ice ? 'Iced americano' : 'Americano', color: b.ice ? C.coldbrew : C.water, h: 0.9 })
  } else {
    layers.push({ label: 'Espresso', color: C.espresso, h: 0.28 })
    layers.push({ label: MILKS[b.milk].label + ' milk', color: MILKS[b.milk].color, h: b.ice ? 0.62 : 0.46, rough: 0.6 })
    if (!b.ice) layers.push({ label: 'Foam', color: C.foam, h: 0.16, rough: 0.95 })
  }
  return {
    vessel: b.ice ? 'glass' : 'cup',
    layers,
    art: b.milk !== 'none' && !b.ice ? 'heart' : 'none',
    foam: '#9a5a2c',
    drizzle: b.syrup !== 'none' ? SYRUPS[b.syrup].color : null,
    ice: b.ice ? 6 : 0,
    sugar: b.sugar,
    fill: 0.92,
  }
}

export function priceOf(b: BuildState) {
  return SIZES[b.size].price + MILKS[b.milk].price + SYRUPS[b.syrup].price + (b.ice ? 0.3 : 0)
}

export const kcalOf = (b: BuildState) => {
  const milk = { none: 5, whole: 120, oat: 105, almond: 60 }[b.milk]
  const syrup = b.syrup === 'none' ? 0 : 60
  return Math.round((milk + syrup + b.sugar * 16) * SIZES[b.size].scale)
}
