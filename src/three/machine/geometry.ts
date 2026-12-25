import * as THREE from 'three'
import { FASCIA_TOP, SLANT_BACK_Z, SLANT_FRONT_Z, SLANT_LOW, TOP_Y, W_IN } from './layout'

/** Black knob with twelve rounded flutes round its rim, facing +z. */
export function flutedKnobGeometry() {
  const g = new THREE.CylinderGeometry(0.066, 0.078, 0.085, 72, 1)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    if (Math.hypot(x, z) < 1e-5) continue
    const k = 1 + 0.08 * Math.pow(Math.abs(Math.cos(Math.atan2(z, x) * 6)), 0.6)
    p.setX(i, x * k)
    p.setZ(i, z * k)
  }
  g.computeVertexNormals()
  g.rotateX(Math.PI / 2)
  return g
}

/** Side profile of the fascia top: front lip, slanted control panel, flat cup warmer. Extruded across the width. */
export function slantGeometry() {
  const s = new THREE.Shape()
  s.moveTo(-0.62, FASCIA_TOP)
  s.lineTo(SLANT_FRONT_Z, FASCIA_TOP)
  s.lineTo(SLANT_FRONT_Z, SLANT_LOW)
  s.lineTo(SLANT_BACK_Z, TOP_Y)
  s.lineTo(-0.62, TOP_Y)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: W_IN, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 })
  g.translate(0, 0, -W_IN / 2)
  g.rotateY(-Math.PI / 2) // shape x -> world z, extrusion -> world x
  return g
}

/** An upside-down espresso cup for the cup warmer (rim down, foot up). */
export function warmerCupGeometry() {
  const pts = [
    [0.106, 0],
    [0.109, 0.008],
    [0.104, 0.04],
    [0.092, 0.085],
    [0.076, 0.118],
    [0.064, 0.128],
    [0.058, 0.136],
    [0, 0.136],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  return new THREE.LatheGeometry(pts, 40)
}
