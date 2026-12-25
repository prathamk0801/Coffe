import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { machineProgress, useCoffeeStore } from '../../store/useCoffeeStore'
import { M } from '../materials'
import { beanGeometry } from '../shared'
import { useSurface } from '../Surfaces'
import { BODY } from './layout'
import { Instances, type Placement } from './parts'

/** The knurled ribs round the grinder's burr collar. */
const RIBS: Placement[] = Array.from({ length: 24 }, (_, i) => {
  const a = (i / 24) * Math.PI * 2
  return { position: [Math.cos(a) * 0.212, 0, Math.sin(a) * 0.212], rotation: [0, -a, 0] }
})

/** The grinder beside the machine: beans jump, the burrs spin and grounds fall while the first step runs. */
export function Grinder() {
  const speed = useRef(0)
  const dial = useRef<THREE.Group>(null)
  const burr = useRef<THREE.Group>(null)
  const hopperBeans = useRef<THREE.Group>(null)
  const groundsPile = useRef<THREE.Mesh>(null)
  const grounds = useRef<THREE.Points>(null)

  const wood = useSurface('wood', 0.35)
  const walnut = useMemo(() => new THREE.MeshPhysicalMaterial({ ...wood, color: '#7a4a2c', roughness: 1, clearcoat: 0.6, clearcoatRoughness: 0.22 }), [wood])
  const steelDS = useMemo(() => {
    const m = M.steel().clone()
    m.side = THREE.DoubleSide
    return m
  }, [])
  const ribGeo = useMemo(() => new THREE.BoxGeometry(0.012, 0.09, 0.02), [])
  // own copy: instanced and plain meshes need different shaders, and sharing one material
  // between them makes three switch it back and forth every frame
  const ribMat = useMemo(() => M.chrome().clone(), [])

  const groundsGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const n = 90
    const pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 0.08
      pos[i * 3 + 1] = Math.random()
      pos[i * 3 + 2] = (Math.random() - 0.5) * 0.08
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return g
  }, [])

  const hopperBeans3d = useMemo(
    () =>
      Array.from({ length: 30 }, () => {
        const a = Math.random() * Math.PI * 2
        const r = Math.random() * 0.2
        const y = Math.random() * 0.34
        const flare = 0.6 + y * 1.6 // the hopper widens towards the top
        return {
          position: [Math.cos(a) * r * flare, 0.06 + y, Math.sin(a) * r * flare],
          rotation: [Math.random() * 6, Math.random() * 6, Math.random() * 6],
          scale: 0.16,
        } satisfies Placement
      }),
    [],
  )

  useFrame((_, dt) => {
    const { machine: m, machineStep: k } = useCoffeeStore.getState()
    const p = m === 'idle' ? 0 : machineProgress()
    const grinding = m === 'grinding' && p < 0.95
    speed.current = THREE.MathUtils.damp(speed.current, grinding ? 26 : 0, 4, dt)
    if (burr.current) burr.current.rotation.y += speed.current * dt
    if (dial.current) dial.current.rotation.z = THREE.MathUtils.damp(dial.current.rotation.z, k >= 1 || m === 'grinding' ? -0.9 : 0, 5, dt)
    if (hopperBeans.current) {
      const j = grinding ? 0.01 : 0
      hopperBeans.current.position.set(
        (Math.random() - 0.5) * j,
        -(m === 'grinding' ? p : k >= 1 ? 1 : 0) * 0.04 + (Math.random() - 0.5) * j,
        (Math.random() - 0.5) * j,
      )
      hopperBeans.current.rotation.y += speed.current * dt * 0.04
    }
    if (grounds.current) {
      const pos = grounds.current.geometry.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - dt * 2.4
        if (y < 0) y += 1
        pos.setY(i, y)
      }
      pos.needsUpdate = true
      grounds.current.visible = grinding
    }
    if (groundsPile.current) {
      const target = m === 'grinding' ? Math.max(0.01, p) : k === 1 ? 1 : 0.01
      groundsPile.current.scale.y = THREE.MathUtils.damp(groundsPile.current.scale.y, target, 3, dt)
    }
  })

  return (
    <group position={[-1.75, 0, 0.1]}>
      <RoundedBox args={[0.75, 0.16, 0.75]} radius={0.05} smoothness={5} position={[0, 0.08, 0]} castShadow receiveShadow>
        <primitive object={M.powder(BODY)} attach="material" />
      </RoundedBox>
      <RoundedBox args={[0.56, 1.2, 0.56]} radius={0.08} smoothness={6} position={[0, 0.96, -0.08]} castShadow>
        <primitive object={M.powder(BODY)} attach="material" />
      </RoundedBox>
      <RoundedBox args={[0.58, 0.07, 0.58]} radius={0.02} position={[0, 0.39, -0.08]}>
        <primitive object={walnut} attach="material" />
      </RoundedBox>
      {/* grind-size dial */}
      <group position={[0, 1.22, 0.2]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.1, 0.1, 0.012, 40]} />
          <primitive object={M.chrome()} attach="material" />
        </mesh>
        <group ref={dial}>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.03]} castShadow>
            <cylinderGeometry args={[0.075, 0.08, 0.05, 32]} />
            <primitive object={walnut} attach="material" />
          </mesh>
          <mesh position={[0, 0.05, 0.056]}>
            <boxGeometry args={[0.008, 0.03, 0.002]} />
            <meshStandardMaterial color="#e9dcc6" />
          </mesh>
        </group>
      </group>
      {/* spout */}
      <mesh position={[0, 0.8, 0.24]} rotation={[0.45, 0, 0]}>
        <cylinderGeometry args={[0.035, 0.045, 0.16, 20]} />
        <primitive object={M.chrome()} attach="material" />
      </mesh>
      <points ref={grounds} geometry={groundsGeo} position={[0, 0.48, 0.3]} scale={[1, 0.26, 1]}>
        <pointsMaterial color="#4f2914" size={0.02} sizeAttenuation />
      </points>
      {/* dosing cup on its fork */}
      <mesh position={[0, 0.3, 0.3]} castShadow>
        <cylinderGeometry args={[0.13, 0.115, 0.24, 40, 1, true]} />
        <primitive object={steelDS} attach="material" />
      </mesh>
      <mesh position={[0, 0.181, 0.3]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.115, 40]} />
        <primitive object={M.steel()} attach="material" />
      </mesh>
      <mesh ref={groundsPile} position={[0, 0.19, 0.3]} scale={[1, 0.01, 1]}>
        <sphereGeometry args={[0.118, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#45220f" roughness={1} />
      </mesh>
      {/* burr collar */}
      <group ref={burr} position={[0, 1.6, -0.08]}>
        <mesh>
          <cylinderGeometry args={[0.2, 0.22, 0.1, 48]} />
          <primitive object={M.steel()} attach="material" />
        </mesh>
        <Instances geometry={ribGeo} material={ribMat} at={RIBS} />
      </group>
      {/* hopper */}
      <group position={[0, 1.65, -0.08]}>
        <mesh position={[0, 0.3, 0]} renderOrder={3}>
          <cylinderGeometry args={[0.32, 0.15, 0.6, 48, 1, true]} />
          <primitive object={M.thinGlass()} attach="material" />
        </mesh>
        <mesh position={[0, 0.62, 0]} castShadow>
          <cylinderGeometry args={[0.335, 0.335, 0.05, 48]} />
          <primitive object={M.powder(BODY)} attach="material" />
        </mesh>
        <mesh position={[0, 0.67, 0]}>
          <sphereGeometry args={[0.04, 20, 12]} />
          <primitive object={walnut} attach="material" />
        </mesh>
        <group ref={hopperBeans}>
          <Instances geometry={beanGeometry()} material={M.beanSolid()} at={hopperBeans3d} />
        </group>
      </group>
    </group>
  )
}
