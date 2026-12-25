import { useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { clamp01, smooth } from '../lib/math'
import { machineProgress, useCoffeeStore } from '../store/useCoffeeStore'
import { Drink } from './Drink'
import { flutedKnobGeometry, slantGeometry, warmerCupGeometry } from './machine/geometry'
import { Grinder } from './machine/Grinder'
import { HotspotAnchors } from './machine/hotspots'
import {
  BODY,
  cortadoRecipe,
  CUP_HOME,
  CUP_SIDE,
  espressoRecipe,
  FASCIA_BOT,
  FASCIA_TOP,
  GROUP_X,
  MOVE_START,
  onSlant,
  PITCHER_POUR,
  PITCHER_REST,
  POUR_END,
  POUR_START,
  RETURN_AT,
  SLANT_BACK_Z,
  SLANT_FRONT_Z,
  SLANT_TILT,
  STEAM_END,
  TILT_START,
  TOP_Y,
  TRAY_FRONT,
  TRAY_Y,
  W_IN,
  WAND_X,
  WAND_Z,
} from './machine/layout'
import { Knob, Portafilter, SquareGauge, SteamWand } from './machine/parts'
import { badgeTexture, gaugeTexture, grateAlpha, keypadTexture, knobLabel } from './machine/textures'
import { glazeSolid, M, noiseNormal } from './materials'
import { DEMI, makeStreamMaterial } from './shared'
import { Steam } from './Steam'

/** The two-group espresso machine and its grinder, animated through the steps in the store. Parts are in ./machine. */
export function EspressoMachine() {
  const mode = useCoffeeStore((s) => s.machine)
  const step = useCoffeeStore((s) => s.machineStep)
  const live = useRef({ mode, step })
  live.current = { mode, step }

  const st = useRef({ fill: 0, pressure: 0.2, stream: 0, steam: 0, milkStream: 0, cupSteam: 0, led: 0 })
  const [pouring, setPouring] = useState(false)
  const [artKey, setArtKey] = useState(0)

  const brewNeedle = useRef<THREE.Group>(null)
  const knob = useRef<THREE.Group>(null)
  const streamL = useRef<THREE.Mesh>(null)
  const streamR = useRef<THREE.Mesh>(null)
  const milkStream = useRef<THREE.Mesh>(null)
  const cup = useRef<THREE.Group>(null)
  const pitcher = useRef<THREE.Group>(null)
  const milkTop = useRef<THREE.Mesh>(null)
  const brewLed = useRef<THREE.MeshStandardMaterial>(null)
  const heatLed = useRef<THREE.MeshStandardMaterial>(null)

  const streamMat = useMemo(() => makeStreamMaterial('#4a240f'), [])
  const milkMat = useMemo(() => makeStreamMaterial('#f3ebdd', '#d9c9ae'), [])
  const steelDS = useMemo(() => {
    const m = M.steel().clone()
    m.side = THREE.DoubleSide
    return m
  }, [])
  /** Hammertone powder coat for the side panels and base: the same black, with a coarser dimple. */
  const hammer = useMemo(() => {
    const m = M.powder(BODY).clone()
    const n = noiseNormal('peel').clone()
    n.repeat.set(6, 6)
    n.needsUpdate = true
    m.normalMap = n
    m.normalScale = new THREE.Vector2(0.2, 0.2)
    m.roughness = 0.6
    return m
  }, [])
  const grate = useMemo(() => {
    const m = M.steel().clone()
    m.alphaMap = grateAlpha()
    m.alphaTest = 0.5
    return m
  }, [])
  const streamGeo = useMemo(() => new THREE.CylinderGeometry(0.012, 0.016, 1, 12, 24, true).translate(0, -0.5, 0), [])
  const milkGeo = useMemo(() => new THREE.CylinderGeometry(0.016, 0.022, 1, 12, 24, true).translate(0, -0.5, 0), [])
  const brewGauge = useMemo(() => gaugeTexture(16, 'PUMP', [8, 10]), [])
  const badge = useMemo(() => badgeTexture(), [])
  const keypad = useMemo(() => keypadTexture(), [])
  const steamLabel = useMemo(() => knobLabel(['STEAM']), [])
  const waterLabel = useMemo(() => knobLabel(['HOT', 'WATER']), [])
  const knobGeo = useMemo(() => flutedKnobGeometry(), [])
  const slantGeo = useMemo(() => slantGeometry(), [])
  const warmerCup = useMemo(() => warmerCupGeometry(), [])

  const tmp = useMemo(() => new THREE.Vector3(), [])

  useFrame((state, dt) => {
    const s = st.current
    const { mode: m, step: k } = live.current
    const p = m === 'idle' ? 0 : machineProgress()
    const t = state.clock.elapsedTime
    const steaming = m === 'steaming' && p < STEAM_END
    const k1 = 1 - Math.exp(-6 * dt)

    /* ---------------- gauge, knob & lights ---------------- */
    const brewP = m === 'brewing' ? (p < 0.1 ? 3 + p * 60 : p > 0.92 ? 1 : 9 + Math.sin(t * 9) * 0.2) : 0.15
    s.pressure = THREE.MathUtils.damp(s.pressure, brewP, 3, dt)
    if (brewNeedle.current) brewNeedle.current.rotation.z = -(Math.PI * 0.75 + (s.pressure / 16) * Math.PI * 1.5)
    if (knob.current) knob.current.rotation.z = THREE.MathUtils.damp(knob.current.rotation.z, steaming ? -2.2 : 0, 6, dt)
    // the keypad LED over the working group blinks while the shot runs, like a volumetric doser
    s.led = THREE.MathUtils.damp(s.led, m === 'brewing' && p < 0.92 ? 1 : 0, 10, dt)
    if (brewLed.current) brewLed.current.emissiveIntensity = 0.25 + s.led * (1.6 + Math.sin(t * 8) * 0.8)
    if (heatLed.current) heatLed.current.emissiveIntensity = steaming ? 1.6 + Math.sin(t * 6) * 0.6 : 0.7

    /* ---------------- brew ---------------- */
    let fill = 0
    if (k >= 3) fill = 0.9
    else if (m === 'steaming') fill = 0.48 + 0.42 * smooth(clamp01((p - POUR_START) / (POUR_END - POUR_START)))
    else if (k >= 2) fill = 0.48
    else if (m === 'brewing') fill = 0.48 * smooth(clamp01((p - 0.1) / 0.8))
    s.fill = fill
    s.stream = THREE.MathUtils.damp(s.stream, m === 'brewing' && p > 0.08 && p < 0.9 ? 1 : 0, 8, dt)
    const liquidY = (f: number) => CUP_HOME.y + (DEMI.floor + f * (DEMI.maxFill - DEMI.floor)) * 0.44
    const cupTop = liquidY(fill)
    for (const r of [streamL, streamR]) {
      if (!r.current) continue
      r.current.visible = s.stream > 0.05
      r.current.scale.set(s.stream, Math.max(0.01, 0.73 - cupTop), s.stream)
    }
    streamMat.uniforms.uTime.value = t
    milkMat.uniforms.uTime.value = t

    // cup slides forward out from under the group head for the milk pour
    if (cup.current) cup.current.position.lerp(m === 'steaming' || k >= 3 ? CUP_SIDE : CUP_HOME, 1 - Math.exp(-3 * dt))

    /* ---------------- steam & pour ---------------- */
    s.steam = THREE.MathUtils.damp(s.steam, steaming ? 1 : 0, 3, dt)
    const lifting = m === 'steaming' && p > MOVE_START && p < RETURN_AT
    const tilting = m === 'steaming' && p > TILT_START && p < POUR_END
    if (pitcher.current) {
      pitcher.current.position.lerp(lifting ? PITCHER_POUR : PITCHER_REST, k1)
      pitcher.current.rotation.z = THREE.MathUtils.damp(pitcher.current.rotation.z, tilting ? 0.95 : 0, 6, dt) + (steaming ? Math.sin(t * 30) * 0.012 : 0)
    }
    if (milkTop.current) {
      milkTop.current.position.y = THREE.MathUtils.damp(milkTop.current.position.y, steaming ? 0.25 : m === 'steaming' || k >= 3 ? 0.06 : 0.2, 2, dt)
      milkTop.current.visible = (pitcher.current?.rotation.z ?? 0) < 0.25 && milkTop.current.position.y > 0.08
    }
    s.milkStream = THREE.MathUtils.damp(s.milkStream, m === 'steaming' && p > POUR_START && p < POUR_END ? 1 : 0, 10, dt)
    if (milkStream.current) {
      milkStream.current.visible = s.milkStream > 0.05
      tmp.copy(cup.current?.position ?? CUP_SIDE)
      milkStream.current.position.set(tmp.x - 0.01, 0.83, tmp.z)
      milkStream.current.scale.set(s.milkStream, Math.max(0.01, 0.83 - cupTop), s.milkStream)
    }
    s.cupSteam = THREE.MathUtils.damp(s.cupSteam, fill > 0.05 ? 0.35 + (k >= 3 ? 0.35 : 0) : 0, 1.5, dt)

    const want = k >= 3 || (m === 'steaming' && p > TILT_START)
    if (want !== pouring) {
      setPouring(want)
      if (want) setArtKey(Date.now())
    }
  })

  return (
    <group>
      {/* ================= MACHINE ================= */}
      <group position={[0.1, 0, 0]}>
        {/* tall chrome legs with rubber feet */}
        {[-1.0, 1.0].flatMap((x) =>
          [-0.45, 0.62].map((z) => (
            <group key={`${x}${z}`} position={[x, 0, z]}>
              <mesh position={[0, 0.11, 0]} castShadow>
                <cylinderGeometry args={[0.062, 0.062, 0.18, 32]} />
                <primitive object={M.chrome()} attach="material" />
              </mesh>
              <mesh position={[0, 0.01, 0]}>
                <cylinderGeometry args={[0.058, 0.06, 0.02, 32]} />
                <primitive object={M.rubber()} attach="material" />
              </mesh>
            </group>
          )),
        )}

        {/* base: deep, so the cup can slide forward from under the group */}
        <RoundedBox args={[2.4, 0.22, 1.46]} radius={0.03} smoothness={4} position={[0, 0.31, 0.13]} castShadow receiveShadow>
          <primitive object={hammer} attach="material" />
        </RoundedBox>
        {/* badge: chrome frame, black plate */}
        <RoundedBox args={[0.66, 0.135, 0.01]} radius={0.02} position={[0, 0.31, TRAY_FRONT + 0.002]}>
          <primitive object={M.chrome()} attach="material" />
        </RoundedBox>
        <RoundedBox args={[0.62, 0.11, 0.01]} radius={0.016} position={[0, 0.31, TRAY_FRONT + 0.006]}>
          <primitive object={M.darkPlastic()} attach="material" />
        </RoundedBox>
        <mesh position={[0, 0.31, TRAY_FRONT + 0.012]}>
          <planeGeometry args={[0.5, 0.094]} />
          <meshStandardMaterial map={badge} transparent roughness={0.5} />
        </mesh>

        {/* drip tray: dark pan, punched steel grate, rounded chrome lip */}
        <mesh position={[0, TRAY_Y - 0.008, 0.38]} receiveShadow>
          <boxGeometry args={[W_IN, 0.012, 0.94]} />
          <meshStandardMaterial color="#0d0b0a" roughness={0.9} />
        </mesh>
        <mesh position={[0, TRAY_Y, 0.38]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[W_IN, 0.94]} />
          <primitive object={grate} attach="material" />
        </mesh>
        <RoundedBox args={[2.34, 0.06, 0.07]} radius={0.028} smoothness={5} position={[0, TRAY_Y + 0.005, TRAY_FRONT - 0.02]} castShadow>
          <primitive object={M.chrome()} attach="material" />
        </RoundedBox>

        {/* hammertone side panels */}
        {[-1, 1].map((sx) => (
          <RoundedBox key={sx} args={[0.1, 1.28, 1.24]} radius={0.02} smoothness={4} position={[sx * 1.15, 1.06, 0]} castShadow receiveShadow>
            <primitive object={hammer} attach="material" />
          </RoundedBox>
        ))}

        {/* work area: back wall with a stainless splash, group columns */}
        <mesh position={[0, 0.715, -0.35]} castShadow>
          <boxGeometry args={[W_IN, 0.57, 0.5]} />
          <primitive object={M.powder(BODY)} attach="material" />
        </mesh>
        <mesh position={[0, 0.715, -0.099]}>
          <planeGeometry args={[W_IN, 0.57]} />
          <primitive object={M.steel()} attach="material" />
        </mesh>
        {[-GROUP_X, GROUP_X].map((gx) => (
          <mesh key={gx} position={[gx, 0.79, 0.0]} castShadow>
            <boxGeometry args={[0.3, 0.42, 0.2]} />
            <primitive object={M.steel()} attach="material" />
          </mesh>
        ))}

        {/* fascia band: knobs + square gauge */}
        <RoundedBox args={[W_IN, FASCIA_TOP - FASCIA_BOT, 0.72]} radius={0.02} smoothness={4} position={[0, (FASCIA_BOT + FASCIA_TOP) / 2, 0.26]} castShadow>
          <primitive object={M.powder(BODY)} attach="material" />
        </RoundedBox>
        <SquareGauge position={[0, 1.17, SLANT_FRONT_Z]} tex={brewGauge} needle={brewNeedle} />
        {(
          [
            [-0.9, steamLabel],
            [-0.62, steamLabel],
            [0.62, waterLabel],
          ] as const
        ).map(([x, label]) => (
          <Knob key={x} position={[x, 1.17, SLANT_FRONT_Z]} geo={knobGeo} label={label} />
        ))}
        {/* the steam knob over the working wand turns while it steams */}
        <Knob position={[0.9, 1.17, SLANT_FRONT_Z]} geo={knobGeo} label={steamLabel} spin={knob} />

        {/* stainless slanted control panel + cup warmer */}
        <mesh geometry={slantGeo} castShadow receiveShadow>
          <primitive object={M.steel()} attach="material" />
        </mesh>
        <mesh position={[0, FASCIA_TOP + 0.004, SLANT_FRONT_Z + 0.012]}>
          <boxGeometry args={[W_IN, 0.012, 0.01]} />
          <meshStandardMaterial color="#141110" roughness={0.6} />
        </mesh>
        <group position={onSlant(0, 0.5)} rotation={[SLANT_TILT, 0, 0]}>
          {/* keypads over each group, a status LED beside each */}
          {[-GROUP_X, GROUP_X].map((gx) => (
            <group key={gx} position={[gx, 0, 0]}>
              <RoundedBox args={[0.4, 0.13, 0.014]} radius={0.01}>
                <meshStandardMaterial color="#0f0d0c" roughness={0.5} />
              </RoundedBox>
              <mesh position={[0, 0, 0.0075]}>
                <planeGeometry args={[0.37, 0.093]} />
                <meshStandardMaterial map={keypad} roughness={0.55} />
              </mesh>
              <mesh position={[0.235, 0, 0.004]}>
                <circleGeometry args={[0.012, 20]} />
                {gx === GROUP_X ? (
                  <meshStandardMaterial ref={brewLed} color="#3a1406" emissive="#ff6a2a" emissiveIntensity={0.25} toneMapped={false} />
                ) : (
                  <meshStandardMaterial color="#3a1406" emissive="#ff6a2a" emissiveIntensity={0.25} toneMapped={false} />
                )}
              </mesh>
            </group>
          ))}
          {/* red rocker power switch */}
          <group position={[-0.88, 0.01, 0]}>
            <RoundedBox args={[0.1, 0.075, 0.016]} radius={0.006}>
              <meshStandardMaterial color="#121010" roughness={0.5} />
            </RoundedBox>
            <RoundedBox args={[0.075, 0.05, 0.026]} radius={0.008} position={[0, 0, 0.012]} rotation={[0.12, 0, 0]}>
              <meshPhysicalMaterial color="#c42319" emissive="#ff2a1a" emissiveIntensity={0.25} roughness={0.3} clearcoat={1} />
            </RoundedBox>
          </group>
          {/* ready (green) and heating (orange) lamps */}
          <mesh position={[0.72, 0.01, 0.006]} scale={[1, 1, 0.5]}>
            <sphereGeometry args={[0.019, 20, 12]} />
            <meshStandardMaterial color="#1e5a2a" emissive="#4cff7a" emissiveIntensity={0.9} toneMapped={false} />
          </mesh>
          <mesh position={[0.84, 0.01, 0.006]} scale={[1, 1, 0.5]}>
            <sphereGeometry args={[0.019, 20, 12]} />
            <meshStandardMaterial ref={heatLed} color="#6a2a06" emissive="#ff8a2a" emissiveIntensity={0.7} toneMapped={false} />
          </mesh>
        </group>
        {/* cup warmer: chrome rails and a row of upturned cups */}
        {[SLANT_BACK_Z - 0.03, -0.58].map((z) => (
          <mesh key={z} position={[0, TOP_Y + 0.025, z]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.012, 0.012, W_IN - 0.04, 12]} />
            <primitive object={M.chrome()} attach="material" />
          </mesh>
        ))}
        {Array.from({ length: 6 }, (_, i) => (
          <group key={i} position={[-0.85 + i * 0.34, TOP_Y + 0.004, -0.2]} rotation={[0, 0.4 + i * 0.7, 0]}>
            <mesh geometry={warmerCup} castShadow>
              <primitive object={glazeSolid('#f3f0ea')} attach="material" />
            </mesh>
            <mesh position={[0.1, 0.07, 0]} rotation={[0, 0, Math.PI / 2]}>
              <torusGeometry args={[0.032, 0.009, 10, 20, Math.PI]} />
              <primitive object={glazeSolid('#f3f0ea')} attach="material" />
            </mesh>
          </group>
        ))}

        {/* group heads (the right one brews) */}
        {[-GROUP_X, GROUP_X].map((gx) => (
          <group key={gx}>
            <mesh position={[gx, 1.0, 0.3]}>
              <cylinderGeometry args={[0.18, 0.21, 0.14, 48]} />
              <primitive object={M.chrome()} attach="material" />
            </mesh>
            <mesh position={[gx, 0.89, 0.3]}>
              <cylinderGeometry args={[0.215, 0.215, 0.06, 48]} />
              <primitive object={M.chrome()} attach="material" />
            </mesh>
            {[-0.06, 0.06].map((x) => (
              <mesh key={x} position={[gx + x, 0.76, 0.3]}>
                <cylinderGeometry args={[0.022, 0.014, 0.06, 12]} />
                <primitive object={M.steel()} attach="material" />
              </mesh>
            ))}
            <Portafilter position={[gx, 0, 0.3]} />
          </group>
        ))}
        <mesh ref={streamL} geometry={streamGeo} material={streamMat} position={[GROUP_X - 0.06, 0.73, 0.3]} />
        <mesh ref={streamR} geometry={streamGeo} material={streamMat} position={[GROUP_X + 0.06, 0.73, 0.3]} />

        {/* hot-water spout */}
        <mesh position={[0.68, 0.93, 0.22]}>
          <cylinderGeometry args={[0.018, 0.018, 0.14, 14]} />
          <primitive object={M.chrome()} attach="material" />
        </mesh>
        <mesh position={[0.68, 0.85, 0.22]}>
          <cylinderGeometry args={[0.026, 0.02, 0.04, 16]} />
          <primitive object={M.steel()} attach="material" />
        </mesh>

        {/* espresso cup */}
        <group ref={cup} position={CUP_HOME.toArray()}>
          <Drink
            recipe={pouring ? cortadoRecipe : espressoRecipe}
            fill={() => st.current.fill}
            artKey={artKey}
            artDelay={0.9}
            artDuration={2.2}
            saucer={false}
            scale={0.44}
            ware="white"
          />
          <Steam position={[0, 0.3, 0]} scale={0.32} intensity={() => st.current.cupSteam} count={2} />
        </group>
        <mesh ref={milkStream} geometry={milkGeo} material={milkMat} visible={false} />

        {/* steam wands at both ends; the right one steams + its pitcher */}
        <SteamWand x={-WAND_X} />
        <SteamWand x={WAND_X} />
        <group ref={pitcher} position={PITCHER_REST.toArray()}>
          <mesh position={[0, 0.16, 0]} castShadow>
            <cylinderGeometry args={[0.12, 0.15, 0.32, 40, 1, true]} />
            <primitive object={steelDS} attach="material" />
          </mesh>
          <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.15, 40]} />
            <primitive object={M.steel()} attach="material" />
          </mesh>
          <mesh position={[0, 0.32, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.12, 0.006, 8, 48]} />
            <primitive object={M.steel()} attach="material" />
          </mesh>
          <mesh position={[0.14, 0.17, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <torusGeometry args={[0.075, 0.016, 10, 24, Math.PI]} />
            <primitive object={M.steel()} attach="material" />
          </mesh>
          <mesh ref={milkTop} position={[0, 0.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.122, 40]} />
            <meshPhysicalMaterial color="#f4ede1" roughness={0.85} sheen={0.6} sheenColor="#ffffff" />
          </mesh>
        </group>
        <Steam position={[WAND_X, 0.78, WAND_Z]} scale={0.55} intensity={() => st.current.steam} count={3} />
      </group>

      <Grinder />

      {/* ================= HOTSPOT ANCHORS ================= */}
      <HotspotAnchors />
    </group>
  )
}
