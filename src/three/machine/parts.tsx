import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { M } from '../materials'
import { WAND_Z } from './layout'

export interface Placement {
  position: [number, number, number]
  rotation: [number, number, number]
  scale?: number
}

/** Many copies of one mesh in a single draw call; their placement never changes. */
export function Instances({ geometry, material, at }: { geometry: THREE.BufferGeometry; material: THREE.Material; at: Placement[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const o = new THREE.Object3D()
    at.forEach(({ position, rotation, scale = 1 }, i) => {
      o.position.set(...position)
      o.rotation.set(...rotation)
      o.scale.setScalar(scale)
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [at])
  return <instancedMesh ref={ref} args={[geometry, material, at.length]} />
}

/** Square chrome-bezel pressure gauge set into the fascia. */
export function SquareGauge({ position, tex, needle }: { position: [number, number, number]; tex: THREE.Texture; needle: RefObject<THREE.Group | null> }) {
  return (
    <group position={position}>
      <RoundedBox args={[0.22, 0.22, 0.03]} radius={0.012} smoothness={4}>
        <primitive object={M.chrome()} attach="material" />
      </RoundedBox>
      <mesh position={[0, 0, 0.0155]}>
        <planeGeometry args={[0.185, 0.185]} />
        <meshStandardMaterial color="#efe9df" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.016]}>
        <circleGeometry args={[0.088, 64]} />
        <meshStandardMaterial map={tex} roughness={0.45} />
      </mesh>
      <group ref={needle} position={[0, 0, 0.02]}>
        <mesh position={[0.03, 0, 0]}>
          <boxGeometry args={[0.07, 0.005, 0.003]} />
          <meshStandardMaterial color="#c4532a" />
        </mesh>
      </group>
      <mesh position={[0, 0, 0.022]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 0.006, 16]} />
        <meshStandardMaterial color="#1a1412" />
      </mesh>
      <mesh position={[0, 0, 0.025]}>
        <planeGeometry args={[0.185, 0.185]} />
        <meshPhysicalMaterial transparent opacity={0.1} roughness={0.02} clearcoat={1} color="#ffffff" depthWrite={false} />
      </mesh>
    </group>
  )
}

/** Fluted black knob with a printed white cap; `spin` (optional) is the group the animation turns. */
export function Knob({
  position,
  geo,
  label,
  spin,
}: {
  position: [number, number, number]
  geo: THREE.BufferGeometry
  label: THREE.Texture
  spin?: RefObject<THREE.Group | null>
}) {
  return (
    <group position={position} scale={1.25}>
      <mesh position={[0, 0, 0.006]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.07, 0.07, 0.012, 32]} />
        <primitive object={M.chrome()} attach="material" />
      </mesh>
      <group ref={spin}>
        <mesh geometry={geo} position={[0, 0, 0.055]} castShadow>
          <primitive object={M.darkPlastic()} attach="material" />
        </mesh>
        <mesh position={[0, 0, 0.0985]}>
          <circleGeometry args={[0.045, 40]} />
          <meshStandardMaterial map={label} roughness={0.35} />
        </mesh>
      </group>
    </group>
  )
}

/** Portafilter: basket under the group, black handle angled out to the front-left, chrome end cap. */
export function Portafilter({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[0, -0.5, 0]}>
      <mesh position={[0, 0.83, 0]}>
        <cylinderGeometry args={[0.2, 0.16, 0.08, 48]} />
        <primitive object={M.steel()} attach="material" />
      </mesh>
      <mesh position={[0, 0.84, 0.26]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.03, 0.03, 0.14, 16]} />
        <primitive object={M.steel()} attach="material" />
      </mesh>
      <mesh position={[0, 0.85, 0.52]} rotation={[Math.PI / 2 - 0.08, 0, 0]} castShadow>
        <capsuleGeometry args={[0.045, 0.36, 8, 20]} />
        <primitive object={M.darkPlastic()} attach="material" />
      </mesh>
      <mesh position={[0, 0.87, 0.77]} castShadow>
        <sphereGeometry args={[0.052, 24, 16]} />
        <primitive object={M.chrome()} attach="material" />
      </mesh>
    </group>
  )
}

/** Steam wand out from under the fascia: chrome arm, black rubber grip, thin tip down into the pitcher. */
export function SteamWand({ x }: { x: number }) {
  const geo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, 1.0, 0.48),
      new THREE.Vector3(x, 0.96, 0.62),
      new THREE.Vector3(x, 0.88, WAND_Z),
      new THREE.Vector3(x, 0.62, WAND_Z),
    ])
    return new THREE.TubeGeometry(curve, 48, 0.017, 14, false)
  }, [x])
  return (
    <group>
      <mesh geometry={geo} castShadow>
        <primitive object={M.chrome()} attach="material" />
      </mesh>
      <mesh position={[x, 1.0, 0.48]}>
        <sphereGeometry args={[0.032, 20, 12]} />
        <primitive object={M.chrome()} attach="material" />
      </mesh>
      <mesh position={[x, 0.82, WAND_Z]} castShadow>
        <cylinderGeometry args={[0.028, 0.026, 0.1, 20]} />
        <primitive object={M.rubber()} attach="material" />
      </mesh>
      <mesh position={[x, 0.615, WAND_Z]}>
        <sphereGeometry args={[0.02, 16, 10]} />
        <primitive object={M.chrome()} attach="material" />
      </mesh>
    </group>
  )
}
