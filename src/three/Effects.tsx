import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Bloom, DepthOfField, EffectComposer, N8AO } from '@react-three/postprocessing'
import { MaskFunction, type DepthOfFieldEffect, type EffectComposer as ComposerImpl } from 'postprocessing'
import * as THREE from 'three'
import { PremultipliedToneMappingEffect } from './PremultipliedToneMapping'

/**
 * Photographic finish, high tier only:
 * - N8AO: contact darkening in creases (cup/saucer joint, handle, machine seams).
 *   Full resolution on purpose: halfRes upsampling left a dark ring round every silhouette,
 *   which shows on the transparent canvas wherever an object passes over the HTML text.
 * - depth of field (optional): product-shot focus falloff
 * - bloom: only true HDR highlights (glaze/chrome speculars) bleed a little
 * - tone mapping: the composer turns the renderer's own tone mapping off, so this effect has
 *   to be the last one. Neutral, like the renderer (AgX was tried and greyed out the browns),
 *   and alpha-correct for the transparent canvas: see PremultipliedToneMapping.
 */
export default function Effects({ focus }: { focus?: [number, number, number] }) {
  const toneMapping = useMemo(() => new PremultipliedToneMappingEffect(), [])
  useEffect(() => () => toneMapping.dispose(), [toneMapping])
  return (
    <>
      <KeepRendererSize />
      <ShadowMapOncePerFrame />
      <EffectComposer ref={singleSampleOutput} multisampling={4}>
        <N8AO quality="medium" aoRadius={0.35} distanceFalloff={0.6} intensity={2.2} color="#1a0d06" />
        {focus ? <DepthOfField ref={keepAlpha} target={focus} worldFocusRange={2.6} bokehScale={2.5} /> : <></>}
        <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.25} intensity={0.35} />
        <primitive object={toneMapping} />
      </EffectComposer>
    </>
  )
}

/**
 * The wrapper's DoF writes its blur mask into the alpha channel, which turns the empty
 * (transparent) parts of the canvas opaque black and hides the HTML behind it.
 * MULTIPLY_RGB keeps the mask in its own texture, so the canvas alpha survives.
 */
const keepAlpha = (dof: DepthOfFieldEffect | null) => {
  if (dof) dof.maskFunction = MaskFunction.MULTIPLY_RGB
}

/**
 * Only the scene render needs MSAA. The composer's second buffer never receives geometry, just
 * full-screen passes, so its samples are all equal and resolving them is wasted work.
 */
const singleSampleOutput = (composer: ComposerImpl | null) => {
  if (!composer || composer.outputBuffer.samples === 0) return
  composer.outputBuffer.samples = 0
  composer.outputBuffer.dispose() // re-created single-sampled on next use
}

/**
 * three redraws the shadow map on every gl.render(), and one frame here calls that five times
 * (two contact shadows, the scene, two N8AO transparency passes) while only the scene render
 * uses the result. Request it once, after all animation and the contact shadows (priority 0)
 * and before the composer (priority 1).
 */
function ShadowMapOncePerFrame() {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    return () => {
      gl.shadowMap.autoUpdate = true
    }
  }, [gl])
  useFrame(() => {
    gl.shadowMap.needsUpdate = true
  }, 0.5)
  return null
}

/**
 * Undoes two side effects of @react-three/postprocessing's composer, every frame before
 * anything else renders (priority -1: ahead of ContactShadows at 0 and the composer at 1).
 *
 * - Size: it keeps the canvas size in one module-level vector shared by every composer, so
 *   with several canvases on the page a new composer can resize its renderer (and the canvas
 *   element's CSS) to another canvas's size. Snap the renderer back to this canvas's size.
 * - autoClear: it leaves the renderer's autoClear off between frames. ContactShadows relies
 *   on it to clear its depth target, so without it every frame's shadow piled onto the last
 *   and a spinning cup smeared a grey square over the whole shadow plane. The composer
 *   switches autoClear on for its own render anyway, so turning it back on costs nothing.
 */
const _size = new THREE.Vector2()
function KeepRendererSize() {
  useFrame(({ gl, size }) => {
    gl.autoClear = true
    gl.getSize(_size)
    if (_size.x !== size.width || _size.y !== size.height) gl.setSize(size.width, size.height)
  }, -1)
  return null
}
