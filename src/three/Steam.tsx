import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Billboard } from '@react-three/drei'
import * as THREE from 'three'
import { makeSteamMaterial } from './shared'

interface SteamProps {
  position?: [number, number, number]
  scale?: number
  count?: number
  /** read every frame, 0..1 */
  intensity?: number | (() => number)
}

export function Steam({ position = [0, 0, 0], scale = 1, count = 3, intensity = 1 }: SteamProps) {
  const mats = useMemo(() => Array.from({ length: count }, (_, i) => makeSteamMaterial(i * 1.37)), [count])
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.7, 1.6, 12, 32)
    g.translate(0, 0.8, 0)
    return g
  }, [])
  const cur = useRef(0)
  const root = useRef<THREE.Group>(null)

  useFrame((_, dt) => {
    const target = typeof intensity === 'function' ? intensity() : intensity
    cur.current = THREE.MathUtils.damp(cur.current, target, 2.5, dt)
    // faded-out steam costs nothing: don't draw it at all
    if (root.current) root.current.visible = cur.current > 0.01
    for (const m of mats) {
      m.uniforms.uTime.value += dt
      m.uniforms.uOpacity.value = cur.current
    }
  })

  return (
    <group ref={root} position={position} scale={scale}>
      <Billboard lockX lockZ>
        {mats.map((m, i) => (
          <mesh
            key={i}
            geometry={geo}
            material={m}
            position={[(i - (count - 1) / 2) * 0.16, 0, i * 0.01]}
            scale={[1 - i * 0.12, 1 + i * 0.15, 1]}
            renderOrder={10}
          />
        ))}
      </Billboard>
    </group>
  )
}
