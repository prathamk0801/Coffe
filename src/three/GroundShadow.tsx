import { ContactShadows } from '@react-three/drei'
import type { ComponentProps } from 'react'
import { useQuality } from '../lib/quality'

type Props = ComponentProps<typeof ContactShadows> & {
  /**
   * How far above the plane an object still gets the tight contact shadow (world units).
   * Raise it for objects that hover above the surface, e.g. the floating hero cup.
   */
  contactFar?: number
}

/**
 * Soft contact shadow under the objects, in two layers like a real one:
 * - the wide, soft layer from the props (ambient occlusion of the whole object)
 * - a tight, dark layer that only sees what is within `contactFar` of the surface,
 *   so the darkest line sits right where the object touches down
 *
 * Each layer re-renders the scene's depth plus two blur passes every frame, so in the light
 * mode only the wide layer is drawn, at a quarter of the pixels.
 */
export function GroundShadow({ contactFar = 0.3, ...props }: Props) {
  const low = useQuality((s) => s.tier) === 'low'
  const [x, y, z] = (props.position as [number, number, number] | undefined) ?? [0, 0, 0]
  return (
    <>
      <ContactShadows resolution={low ? 256 : 512} {...props} />
      {!low && (
        <ContactShadows
          position={[x, y + 0.002, z]}
          scale={props.scale}
          color={props.color}
          resolution={512}
          far={contactFar}
          blur={0.8}
          opacity={Math.min(0.9, (props.opacity ?? 1) * 1.4)}
        />
      )}
    </>
  )
}
