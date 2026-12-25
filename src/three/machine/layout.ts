import * as THREE from 'three'
import { C } from '../../content/menu'
import type { Recipe } from '../../lib/drinks'

/* ------------------------------------------------------------------ */
/*  Timeline of the steam step (fractions of its duration)             */
/* ------------------------------------------------------------------ */
export const STEAM_END = 0.5 // wand off
export const MOVE_START = 0.5 // pitcher lifts towards the cup
export const TILT_START = 0.57
export const POUR_START = 0.6
export const POUR_END = 0.9
export const RETURN_AT = 0.93

/*
 * Commercial two-group layout (machine-local units, y up, +z towards the viewer):
 * black hammertone side panels, a stainless slanted control panel with the cup warmer on top,
 * a black fascia with fluted knobs and a square gauge, two group heads, steam wands at both
 * ends, a hot-water spout, and a deep drip tray on tall chrome legs.
 *
 * The right group (x = GROUP_X) is the one that brews. For the milk pour the cup slides
 * forward out from under it (there is no free space beside it on a two-group), and the
 * pitcher pours from its right, clear of the group head.
 */
export const BODY = '#1c1a19'
export const W_IN = 2.2 // width between the side panels
export const TRAY_Y = 0.43 // top of the drip-tray grate
export const TRAY_FRONT = 0.86
export const FASCIA_BOT = 1.0
export const FASCIA_TOP = 1.34
export const SLANT_FRONT_Z = 0.62
export const SLANT_LOW = 1.38
export const SLANT_BACK_Z = 0.2
export const TOP_Y = 1.68
export const GROUP_X = 0.45 // brewing group; the other one sits at -GROUP_X
export const WAND_X = 0.86
export const WAND_Z = 0.72

export const CUP_HOME = new THREE.Vector3(GROUP_X, TRAY_Y, 0.3)
export const CUP_SIDE = new THREE.Vector3(GROUP_X, TRAY_Y, 0.68)
export const PITCHER_REST = new THREE.Vector3(WAND_X, TRAY_Y, WAND_Z)
export const PITCHER_POUR = new THREE.Vector3(GROUP_X + 0.31, 0.74, 0.68)

/** A point on the slanted control panel: t = 0 at its front lip, 1 where it meets the cup warmer. */
const SLANT_RISE = TOP_Y - SLANT_LOW
const SLANT_RUN = SLANT_FRONT_Z - SLANT_BACK_Z
export const SLANT_TILT = -(Math.PI / 2 - Math.atan2(SLANT_RISE, SLANT_RUN)) // turns a +z-facing part to face out of the slant
export function onSlant(x: number, t: number, lift = 0.006): [number, number, number] {
  const n = Math.hypot(SLANT_RISE, SLANT_RUN)
  return [x, SLANT_LOW + SLANT_RISE * t + (SLANT_RUN / n) * lift, SLANT_FRONT_Z - SLANT_RUN * t + (SLANT_RISE / n) * lift]
}

export const espressoRecipe: Recipe = {
  vessel: 'demi',
  layers: [
    { label: 'Espresso', color: C.espresso, h: 0.8 },
    { label: 'Crema', color: '#b06a35', h: 0.2, rough: 0.5 },
  ],
  art: 'none',
  ice: 0,
  sugar: 0,
  fill: 0,
}

export const cortadoRecipe: Recipe = {
  vessel: 'demi',
  layers: [
    { label: 'Espresso', color: C.espresso, h: 0.42 },
    { label: 'Milk', color: C.milk, h: 0.34, rough: 0.6 },
    { label: 'Micro-foam', color: C.foam, h: 0.24, rough: 0.9 },
  ],
  art: 'heart',
  foam: '#94562b',
  ice: 0,
  sugar: 0,
  fill: 0,
}
