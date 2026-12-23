import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

/*
 * Rainy-day dressing for the Mood scene, all animated on the GPU (no per-frame CPU loops):
 * - RainStreaks: thin motion-blurred streaks falling behind the cup, dimmer with distance
 * - RainRipples: rings spreading where drops hit the wet tabletop
 * - Bokeh: out-of-focus lights of a street seen through the café window
 */

function seeds(count: number, salt = 0) {
  const a = new Float32Array(count)
  for (let i = 0; i < count; i++) a[i] = ((Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453) % 1 + 1) % 1
  return a
}

function instancedPlane(count: number, salt: number) {
  const g = new THREE.InstancedBufferGeometry()
  const base = new THREE.PlaneGeometry(1, 1)
  g.index = base.index
  g.setAttribute('position', base.attributes.position)
  g.setAttribute('uv', base.attributes.uv)
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds(count, salt), 1))
  g.instanceCount = count
  return g
}

function useTime(mat: THREE.ShaderMaterial) {
  useFrame((_, dt) => {
    mat.uniforms.uTime.value += Math.min(dt, 0.05)
  })
}

const HASH = /* glsl */ `
  float h1(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
`

/* ------------------------------------------------------------------ */
export function RainStreaks({ count = 900, top = 3.4, floor = -1.15, zNear = -0.9, zFar = -4.2, width = 7.5, color = '#cfdeeb' }) {
  const geo = useMemo(() => instancedPlane(count, 1), [count])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) } },
        vertexShader: /* glsl */ `
          attribute float aSeed;
          uniform float uTime;
          varying vec2 vUv;
          varying float vA;
          ${HASH}
          void main(){
            vUv = uv;
            float s = aSeed * 100.0;
            float depth = h1(s + 3.0);                      // 0 near .. 1 far
            float z = mix(${zNear.toFixed(3)}, ${zFar.toFixed(3)}, depth);
            float x = (h1(s + 1.0) - 0.5) * ${width.toFixed(3)} * mix(1.0, 1.5, depth);
            float H = ${(top - floor).toFixed(3)};
            float speed = mix(7.5, 5.0, depth) * (0.9 + 0.2 * h1(s + 4.0));
            float y = ${top.toFixed(3)} - mod(uTime * speed + h1(s + 5.0) * H, H);
            float len = mix(0.55, 0.3, depth) * (0.75 + 0.5 * h1(s + 6.0));
            float w = mix(0.014, 0.009, depth);
            const float slant = 0.07;
            vec3 p = vec3(x + y * slant + position.x * w + position.y * len * slant, y + position.y * len, z);
            // fade in at the top, out just before the table; far streaks are fainter
            vA = (0.4 + 0.45 * h1(s + 7.0)) * mix(1.0, 0.5, depth)
               * smoothstep(${floor.toFixed(3)}, ${(floor + 0.35).toFixed(3)}, y)
               * (1.0 - smoothstep(${(top - 0.6).toFixed(3)}, ${top.toFixed(3)}, y));
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          varying vec2 vUv;
          varying float vA;
          void main(){
            float across = clamp(1.0 - abs(vUv.x - 0.5) * 2.0, 0.0, 1.0);
            across *= across;
            // bright leading end at the bottom, tail thinning out above
            // clamp first: interpolated uv can overshoot 1.0 and pow() of a negative base is NaN
            float along = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.6) * smoothstep(0.0, 0.12, vUv.y);
            float a = vA * across * along;
            if (a < 0.003) discard;
            gl_FragColor = vec4(uColor, a);
          }`,
      }),
    [top, floor, zNear, zFar, width, color],
  )
  useTime(mat)
  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={2} />
}

/* ------------------------------------------------------------------ */
export function RainRipples({ count = 30, y = -1.147, rMin = 1.22, rMax = 1.95, size = 0.26, color = '#dbe7f1' }) {
  const geo = useMemo(() => instancedPlane(count, 2), [count])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) } },
        vertexShader: /* glsl */ `
          attribute float aSeed;
          uniform float uTime;
          varying vec2 vUv;
          varying float vT;
          varying float vR;
          ${HASH}
          void main(){
            vUv = uv;
            float s = aSeed * 100.0;
            float period = 0.9 + 0.9 * h1(s + 1.0);
            float t = uTime / period + h1(s + 2.0);
            float cycle = floor(t);
            vT = fract(t);
            // a new spot on the table every cycle
            float a = h1(s + cycle * 7.13) * 6.2832;
            float r = mix(${rMin.toFixed(3)}, ${rMax.toFixed(3)}, sqrt(h1(s + cycle * 3.71 + 9.0)));
            vR = r;
            float k = ${size.toFixed(3)} * (0.7 + 0.6 * h1(s + cycle * 1.37));
            vec3 p = vec3(cos(a) * r + position.x * k, ${y.toFixed(4)}, sin(a) * r * 0.85 - position.y * k);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          varying vec2 vUv;
          varying float vT;
          varying float vR;
          void main(){
            float r = length(vUv - 0.5) * 2.0;
            float t = vT;
            // (x*x, not pow: pow of a negative base is NaN in GLSL, and NaN spreads through bloom)
            float d1 = (r - t) / 0.06;
            float d2 = (r - t * 0.62) / 0.05;
            float ring1 = exp(-d1 * d1);
            float ring2 = exp(-d2 * d2) * 0.6;
            // the impact dot at the very start
            float dot0 = exp(-(r * r) / 0.0064) * (1.0 - smoothstep(0.0, 0.15, t));
            float a = ((ring1 + ring2) * pow(clamp(1.0 - t, 0.0, 1.0), 1.8) * 0.5 + dot0 * 0.6) * step(r, 1.0)
                    // the tabletop itself fades out towards its edge
                    * (1.0 - smoothstep(1.3, ${(rMax + 0.1).toFixed(3)}, vR));
            if (a < 0.003) discard;
            gl_FragColor = vec4(uColor, a);
          }`,
      }),
    [y, rMin, rMax, size, color],
  )
  useTime(mat)
  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={1} />
}

/* ------------------------------------------------------------------ */
const BOKEH_COLORS = ['#ffb36b', '#ffd39c', '#ff9a5c', '#ffc78a', '#8fb8cc', '#ffe2b8']

export function Bokeh({ count = 24, z = -6.5 }) {
  const geo = useMemo(() => {
    const g = instancedPlane(count, 3)
    const col = new Float32Array(count * 3)
    const c = new THREE.Color()
    for (let i = 0; i < count; i++) {
      c.set(BOKEH_COLORS[i % BOKEH_COLORS.length])
      col.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute('aColor', new THREE.InstancedBufferAttribute(col, 3))
    return g
  }, [count])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        uniforms: { uTime: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute float aSeed;
          attribute vec3 aColor;
          uniform float uTime;
          varying vec2 vUv;
          varying vec3 vColor;
          varying float vA;
          ${HASH}
          void main(){
            vUv = uv;
            vColor = aColor;
            float s = aSeed * 100.0;
            float k = 0.22 + 0.5 * h1(s + 1.0);
            vec3 c = vec3((h1(s + 2.0) - 0.5) * 9.0 + sin(uTime * 0.05 + s) * 0.15,
                          -2.6 + h1(s + 3.0) * 3.4,
                          ${z.toFixed(2)} - h1(s + 4.0) * 2.0);
            // gentle flicker, like headlights passing behind wet glass
            vA = (0.14 + 0.24 * h1(s + 5.0)) * (0.75 + 0.25 * sin(uTime * (0.4 + h1(s + 6.0)) + s));
            vec4 mv = modelViewMatrix * vec4(c, 1.0);
            mv.xy += position.xy * k;   // always faces the camera
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vColor;
          varying float vA;
          void main(){
            float r = length(vUv - 0.5) * 2.0;
            // far out of focus: a soft, nearly flat disc that melts into the dark
            float disc = 1.0 - smoothstep(0.45, 1.0, r);
            float a = vA * disc;
            if (a < 0.003) discard;
            gl_FragColor = vec4(vColor, a);
          }`,
      }),
    [z],
  )
  useTime(mat)
  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={-2} />
}
