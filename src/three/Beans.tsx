import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { motion } from '../lib/motion'
import { easeInOut, range } from '../lib/math'
import { beanGeometry } from './shared'
import { M } from './materials'

const ROASTS = ['#6b3a1f', '#5a2f18', '#4a2613', '#71402a', '#3f2011']

interface FallingBeansProps {
  count?: number
  /** progress 0..1 read each frame: 0 = floating, 1 = all in the cup */
  progress: () => number
  target: [number, number, number]
  spread?: number
}

/**
 * Instanced coffee beans that float around and, as progress grows,
 * arc into the cup mouth one after another and vanish into the drink.
 */
export function FallingBeans({ count = 34, progress, target, spread = 3.4 }: FallingBeansProps) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geo = beanGeometry()
  const mat = M.bean()
  const seeds = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2 + Math.random() * 0.6
        const r = 1.3 + Math.random() * spread
        return {
          start: new THREE.Vector3(Math.cos(a) * r, 0.1 + Math.random() * 3.2, Math.sin(a) * r * 0.6 - 0.6),
          rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
          spin: new THREE.Vector3((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6),
          delay: Math.random() * 0.55,
          scale: 0.32 + Math.random() * 0.22,
          phase: Math.random() * 10,
        }
      }),
    [count, spread],
  )
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const tgt = useMemo(() => new THREE.Vector3(...target), [target])

  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    const c = new THREE.Color()
    for (let i = 0; i < count; i++) m.setColorAt(i, c.set(ROASTS[i % ROASTS.length]).offsetHSL(0, 0, (Math.random() - 0.5) * 0.04))
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [count])

  useFrame((state) => {
    const mesh = ref.current
    if (!mesh) return
    const t = motion.reduced ? 0 : state.clock.elapsedTime
    const p = progress()
    seeds.forEach((s, i) => {
      const f = easeInOut(range(p, s.delay, s.delay + 0.42))
      const bob = Math.sin(t * 0.9 + s.phase) * 0.12 * (1 - f)
      dummy.position.lerpVectors(s.start, tgt, f)
      dummy.position.y += bob + Math.sin(f * Math.PI) * 0.9 // arc up then in
      dummy.rotation.set(s.rot.x + t * s.spin.x + f * 6, s.rot.y + t * s.spin.y, s.rot.z + t * s.spin.z)
      const sink = 1 - range(f, 0.82, 1)
      dummy.scale.setScalar(s.scale * sink)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh ref={ref} args={[geo, mat, count]} castShadow frustumCulled={false} />
}

/** A single static bean (used for decor / machine hopper). */
export function Bean(props: { position?: [number, number, number]; rotation?: [number, number, number]; scale?: number }) {
  return (
    <mesh geometry={beanGeometry()} {...props} castShadow>
      <meshPhysicalMaterial color="#5a2f18" vertexColors roughness={0.42} clearcoat={0.55} clearcoatRoughness={0.35} />
    </mesh>
  )
}
