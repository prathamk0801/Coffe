import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GROUP_X } from './layout'

/** Screen-space positions of the three step markers, written every frame for the DOM overlay. */
export const hotspotScreen = [0, 1, 2].map(() => ({ x: 0, y: 0, on: false }))
const ANCHORS: [number, number, number][] = [
  [-1.75, 0.62, 0.62], // grinder dosing cup
  [0.1 + GROUP_X, 0.98, 0.8], // brewing group head
  [0.1 + 0.9, 1.17, 0.74], // steam knob over the working wand
]

export function HotspotAnchors() {
  const refs = useRef<(THREE.Object3D | null)[]>([])
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld()
    refs.current.forEach((o, i) => {
      if (!o) return
      o.getWorldPosition(v).project(camera)
      const h = hotspotScreen[i]
      h.x = (v.x * 0.5 + 0.5) * size.width
      h.y = (-v.y * 0.5 + 0.5) * size.height
      h.on = v.z < 1
    })
  })
  return (
    <>
      {ANCHORS.map((p, i) => (
        <object3D key={i} position={p} ref={(o) => void (refs.current[i] = o)} />
      ))}
    </>
  )
}
