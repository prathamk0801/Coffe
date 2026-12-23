import { forwardRef, useMemo } from 'react'
import type { ThreeElements } from '@react-three/fiber'
import * as THREE from 'three'
import { M } from './materials'
import { sweep } from './shared'
import { useSurface } from './Surfaces'

type Props = Omit<ThreeElements['group'], 'ref'> & { tipRef?: React.Ref<THREE.Object3D> }

export const SPOUT_TIP: [number, number, number] = [-1.27, 1.06, 0]

/** Smooth lathe from a handful of control points. */
function smoothLathe(ctrl: [number, number][], samples = 80, segs = 96) {
  const curve = new THREE.SplineCurve(ctrl.map(([x, y]) => new THREE.Vector2(x, y)))
  return new THREE.LatheGeometry(curve.getPoints(samples), segs)
}

/** Gooseneck pour-over kettle. Spout points to -x. */
export const Kettle = forwardRef<THREE.Group, Props>(function Kettle({ tipRef, ...props }, ref) {
  const wood = useSurface('wood', 0.35)

  const body = useMemo(
    () =>
      smoothLathe([
        [0, 0.035],
        [0.45, 0.035],
        [0.555, 0.05],
        [0.59, 0.11],
        [0.6, 0.3],
        [0.598, 0.6],
        [0.585, 0.74],
        [0.53, 0.85],
        [0.43, 0.925],
        [0.33, 0.958],
        [0.3, 0.965],
      ]),
    [],
  )
  const lid = useMemo(
    () =>
      smoothLathe([
        [0.305, 0.955],
        [0.31, 0.975],
        [0.27, 1.0],
        [0.18, 1.025],
        [0.08, 1.035],
        [0, 1.037],
      ]),
    [],
  )
  const baseRing = useMemo(
    () =>
      smoothLathe([
        [0, 0],
        [0.47, 0],
        [0.53, 0.008],
        [0.555, 0.03],
        [0.556, 0.05],
      ]),
    [],
  )

  const spout = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-0.45, 0.16, 0),
        new THREE.Vector3(-0.66, 0.2, 0),
        new THREE.Vector3(-0.82, 0.36, 0),
        new THREE.Vector3(-0.9, 0.62, 0),
        new THREE.Vector3(-0.95, 0.88, 0),
        new THREE.Vector3(-1.04, 1.03, 0),
        new THREE.Vector3(-1.16, 1.09, 0),
        new THREE.Vector3(SPOUT_TIP[0], SPOUT_TIP[1], 0),
      ],
      false,
      'centripetal',
    )
    return sweep(curve, 120, 24, (t) => {
      const r = THREE.MathUtils.lerp(0.075, 0.03, Math.pow(t, 0.55))
      return [r, r]
    })
  }, [])

  const handle = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.62, 0.8, 0),
        new THREE.Vector3(0.82, 0.86, 0),
        new THREE.Vector3(0.98, 0.78, 0),
        new THREE.Vector3(1.04, 0.56, 0),
        new THREE.Vector3(0.99, 0.32, 0),
        new THREE.Vector3(0.88, 0.2, 0),
      ],
      false,
      'centripetal',
    )
    return sweep(curve, 80, 20, (t) => [0.055 + Math.sin(t * Math.PI) * 0.012, 0.075 + Math.sin(t * Math.PI) * 0.015])
  }, [])

  const bracket = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0.56, 0.8, 0), new THREE.Vector3(0.66, 0.81, 0)])
    return sweep(curve, 4, 16, () => [0.035, 0.035])
  }, [])
  const bracketLow = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0.88, 0.2, 0), new THREE.Vector3(0.72, 0.18, 0), new THREE.Vector3(0.58, 0.2, 0)])
    return sweep(curve, 12, 16, () => [0.03, 0.03])
  }, [])

  const powder = M.powder('#161413')

  return (
    <group ref={ref} {...props}>
      <mesh geometry={body} material={powder} castShadow receiveShadow />
      <mesh geometry={baseRing} material={M.steel()} castShadow />
      <mesh geometry={lid} material={powder} castShadow />
      <mesh geometry={spout} material={powder} castShadow />
      {/* spout lip */}
      <mesh position={SPOUT_TIP} rotation={[0, 0, Math.PI / 2 + 0.35]}>
        <torusGeometry args={[0.028, 0.006, 10, 32]} />
        <primitive object={M.steel()} attach="material" />
      </mesh>
      <mesh geometry={bracket} material={M.steel()} />
      <mesh geometry={bracketLow} material={M.steel()} />
      <mesh geometry={handle} castShadow>
        <meshPhysicalMaterial {...wood} color="#8a5a3a" roughness={1} clearcoat={0.4} clearcoatRoughness={0.3} />
      </mesh>
      {/* lid knob: walnut on a steel collar */}
      <mesh position={[0, 1.045, 0]}>
        <cylinderGeometry args={[0.07, 0.075, 0.02, 32]} />
        <primitive object={M.steel()} attach="material" />
      </mesh>
      <mesh position={[0, 1.1, 0]} castShadow>
        <sphereGeometry args={[0.085, 32, 20]} />
        <meshPhysicalMaterial {...wood} color="#6e4428" roughness={1} clearcoat={0.5} clearcoatRoughness={0.25} />
      </mesh>
      <object3D ref={tipRef} position={SPOUT_TIP} />
    </group>
  )
})
