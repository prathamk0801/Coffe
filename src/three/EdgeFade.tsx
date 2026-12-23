import { useLayoutEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'

const LAYER = 7

/**
 * Fades the canvas out towards its edges *inside* WebGL: one full-screen pass that scales
 * the already-drawn pixels (colour and alpha) by a mask. Same look as a CSS mask-image on the
 * canvas, but a CSS mask makes the browser re-composite the whole canvas through the mask
 * every frame, which was halving the frame rate on integrated GPUs.
 *
 * shape 'radial': ellipse(rx, ry) around the centre, solid until `inner`.
 * shape 'bottom': solid, then fades over the bottom `size` of the height.
 */
export function EdgeFade({ shape = 'radial', rx = 0.7, ry = 0.6, inner = 0.6, size = 0.2 }: { shape?: 'radial' | 'bottom'; rx?: number; ry?: number; inner?: number; size?: number }) {
  const camera = useThree((s) => s.camera)
  // own layer, so ContactShadows' depth camera never sees the full-screen quad
  useLayoutEffect(() => {
    camera.layers.enable(LAYER)
  }, [camera])

  const mesh = useMemo(() => {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uRadius: { value: new THREE.Vector2(rx, ry) }, uInner: { value: inner }, uSize: { value: size } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec2 uRadius; uniform float uInner; uniform float uSize;
        varying vec2 vUv;
        void main(){
          ${shape === 'radial' ? 'float m = 1.0 - smoothstep(uInner, 1.0, length((vUv - 0.5) / uRadius));' : 'float m = smoothstep(0.0, uSize, vUv.y);'}
          gl_FragColor = vec4(0.0, 0.0, 0.0, m);
        }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      // destination *= mask, for colour and alpha alike (premultiplied canvas)
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.SrcAlphaFactor,
      blendEquationAlpha: THREE.AddEquation,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.SrcAlphaFactor,
    })
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
    m.frustumCulled = false
    m.renderOrder = 1e6
    m.layers.set(LAYER)
    m.userData.treatAsOpaque = true // keeps N8AO from drawing it twice more (see Surfaces.tsx)
    return m
  }, [shape, rx, ry, inner, size])

  return <primitive object={mesh} />
}
