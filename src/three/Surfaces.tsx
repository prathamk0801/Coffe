import { useMemo } from 'react'
import { useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { WOOD_FILES } from '../lib/files'
import { reportError } from '../lib/report'
import { marbleMaps, noiseNormal } from './materials'

type Kind = 'wood' | 'marble'

type SurfaceMaps = { map: THREE.Texture; roughnessMap: THREE.Texture; normalMap: THREE.Texture }
/** One failed picture must not take the scene with it: use a flat colour (or a flat surface) instead. */
const PLAIN = [
  [150, 105, 70],
  [150, 150, 150],
  [128, 128, 255],
]
class WoodLoader extends THREE.TextureLoader {
  load(url: string, onLoad?: (t: THREE.Texture<HTMLImageElement>) => void, onProgress?: (e: ProgressEvent) => void) {
    return super.load(url, onLoad, onProgress, (error) => {
      reportError(`texture ${url}`, error)
      const plain = new THREE.DataTexture(new Uint8Array([...PLAIN[WOOD_FILES.indexOf(url)], 255]), 1, 1)
      plain.needsUpdate = true
      onLoad?.(plain as unknown as THREE.Texture<HTMLImageElement>)
    })
  }
}

const surfaces = new Map<string, SurfaceMaps>()

/**
 * Wood comes from a scanned CC0 texture set; marble is generated (polished Carrara).
 * One set of maps per kind + repeat for the whole page: new copies would be uploaded to the
 * GPU again. They are shared, so don't dispose or change them.
 */
export function useSurface(kind: Kind, repeat = 2) {
  const wood = useLoader(WoodLoader, WOOD_FILES)
  const key = `${kind}|${repeat}`
  let maps = surfaces.get(key)
  if (!maps) {
    const [map, roughnessMap, normalMap] = (kind === 'marble' ? [marbleMaps().map, marbleMaps().rough, noiseNormal('peel')] : wood).map((tex) => {
      const c = tex.clone()
      c.wrapS = c.wrapT = THREE.RepeatWrapping
      c.repeat.set(repeat, repeat)
      c.anisotropy = 8
      c.needsUpdate = true
      return c
    })
    map.colorSpace = THREE.SRGBColorSpace
    maps = { map, roughnessMap, normalMap }
    surfaces.set(key, maps)
  }
  return maps
}

/**
 * N8AO draws every transparent object twice more per frame to keep ambient occlusion off it.
 * The tabletop only ever covers empty background, where there is no occlusion, so skip it.
 */
const NO_AO_PASS = { treatAsOpaque: true }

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
      <mesh rotation-x={-Math.PI / 2} position-y={y} receiveShadow renderOrder={-1} userData={NO_AO_PASS}>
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
    <mesh rotation-x={-Math.PI / 2} position-y={y} receiveShadow renderOrder={-1} userData={NO_AO_PASS}>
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
