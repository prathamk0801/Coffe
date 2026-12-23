import { useMemo } from 'react'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { marbleMaps, noiseNormal } from './materials'

type Kind = 'wood' | 'marble'

const WOOD = '/assets/wood_table_001'

/** Wood comes from a scanned CC0 texture set; marble is generated (polished Carrara). */
export function useSurface(kind: Kind, repeat = 2) {
  const t = useTexture({ map: `${WOOD}_diff_1k.jpg`, roughnessMap: `${WOOD}_rough_1k.jpg`, normalMap: `${WOOD}_nor_1k.jpg` })
  return useMemo(() => {
    const src: Record<string, THREE.Texture> =
      kind === 'marble' ? { map: marbleMaps().map, roughnessMap: marbleMaps().rough, normalMap: noiseNormal('peel') } : t
    const out: Record<string, THREE.Texture> = {}
    for (const [k, tex] of Object.entries(src)) {
      const c = tex.clone()
      c.wrapS = c.wrapT = THREE.RepeatWrapping
      c.repeat.set(repeat, repeat)
      c.anisotropy = 8
      if (k === 'map') c.colorSpace = THREE.SRGBColorSpace
      c.needsUpdate = true
      out[k] = c
    }
    return out as { map: THREE.Texture; roughnessMap: THREE.Texture; normalMap: THREE.Texture }
  }, [t, repeat, kind])
}

let fadeTex: THREE.Texture | null = null
function radialFade() {
  if (fadeTex) return fadeTex
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(128, 128, 20, 128, 128, 128)
  g.addColorStop(0, '#fff')
  g.addColorStop(0.55, '#fff')
  g.addColorStop(1, '#000')
  x.fillStyle = g
  x.fillRect(0, 0, 256, 256)
  fadeTex = new THREE.CanvasTexture(c)
  return fadeTex
}

/** A round tabletop that fades out into the page background. */
export function Tabletop({
  kind = 'wood',
  y = 0,
  radius = 4,
  tint = '#ffffff',
  repeat = 2,
  varnish = 0.35,
  wet = false,
}: {
  kind?: Kind
  y?: number
  radius?: number
  tint?: string
  repeat?: number
  varnish?: number
  /** rain-soaked: a glassy film of water over the wood that mirrors the lights */
  wet?: boolean
}) {
  const tex = useSurface(kind, repeat)
  if (wet) {
    return (
      <mesh rotation-x={-Math.PI / 2} position-y={y} receiveShadow renderOrder={-1}>
        <circleGeometry args={[radius, 96]} />
        <meshPhysicalMaterial
          {...tex}
          color={tint}
          roughness={0.7}
          normalScale={new THREE.Vector2(0.3, 0.3)}
          clearcoat={1}
          clearcoatRoughness={0.03}
          clearcoatNormalScale={new THREE.Vector2(0.05, 0.05)}
          specularIntensity={0.6}
          envMapIntensity={1.6}
          alphaMap={radialFade()}
          transparent
          depthWrite={false}
        />
      </mesh>
    )
  }
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={y} receiveShadow renderOrder={-1}>
      <circleGeometry args={[radius, 96]} />
      <meshPhysicalMaterial
        {...tex}
        color={tint}
        roughness={1}
        normalScale={new THREE.Vector2(0.6, 0.6)}
        clearcoat={varnish}
        clearcoatRoughness={0.25}
        alphaMap={radialFade()}
        transparent
        depthWrite={false}
      />
    </mesh>
  )
}

/** A product-shot plinth (marble or wood cylinder with a bevelled edge). */
export function Plinth({ kind = 'marble', y = 0, radius = 1.25, height = 0.18, tint = '#ffffff' }: { kind?: Kind; y?: number; radius?: number; height?: number; tint?: string }) {
  const tex = useSurface(kind, 1)
  const geo = useMemo(() => {
    const b = 0.025
    const pts = [
      [0, -height],
      [radius - b, -height],
      [radius, -height + b],
      [radius, -b],
      [radius - b * 0.3, -b * 0.3],
      [radius - b, 0],
      [0, 0],
    ].map(([a, c]) => new THREE.Vector2(a, c))
    return new THREE.LatheGeometry(pts, 128)
  }, [radius, height])
  const ns = useMemo(() => new THREE.Vector2(kind === "marble" ? 0.04 : 0.6, kind === "marble" ? 0.04 : 0.6), [kind])
  const topGeo = useMemo(() => new THREE.CircleGeometry(radius - 0.025, 96).rotateX(-Math.PI / 2), [radius])
  return (
    <group position-y={y}>
      <mesh geometry={geo} receiveShadow castShadow>
        <meshPhysicalMaterial {...tex} color={tint} roughness={1} normalScale={ns} clearcoat={0.5} clearcoatRoughness={0.15} />
      </mesh>
      <mesh geometry={topGeo} position-y={0.0005} receiveShadow>
        <meshPhysicalMaterial {...tex} color={tint} roughness={1} normalScale={ns} clearcoat={0.6} clearcoatRoughness={0.12} />
      </mesh>
    </group>
  )
}
