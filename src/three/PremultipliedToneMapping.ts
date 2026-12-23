import { BlendFunction, Effect } from 'postprocessing'

/**
 * Tone mapping for a composer that draws onto a *transparent* canvas. Use it as the last effect,
 * in place of postprocessing's ToneMapping.
 *
 * The composer's buffers hold premultiplied linear colour (rgb already multiplied by alpha), and
 * its final pass sRGB-encodes that as is. sRGB(c·a) is much brighter than sRGB(c)·a, so every
 * semi-transparent pixel over the page (rain, steam, the EdgeFade/tabletop fades) came out
 * too bright and too solid. Here the colour is un-premultiplied, tone mapped with the same
 * Khronos PBR Neutral curve the renderer uses, encoded, premultiplied again in sRGB space, and
 * handed back linear so the pass's own encode lands exactly on sRGB(c)·a: the same result as
 * rendering straight to the canvas without a composer.
 *
 * Bloom can put light where alpha is 0; alpha is raised to the light's brightness there so the
 * glow still shows over the page instead of dividing by zero.
 */
const fragment = /* glsl */ `
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
vec3 toLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); }

// Khronos PBR Neutral, as THREE.NeutralToneMapping (exposure 1)
vec3 neutral(vec3 color) {
  const float startCompression = 0.8 - 0.04;
  const float desaturation = 0.15;
  float x = min(color.r, min(color.g, color.b));
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  color -= offset;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < startCompression) return color;
  float d = 1.0 - startCompression;
  float newPeak = 1.0 - d * d / (peak + d - startCompression);
  color *= newPeak / peak;
  float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
  return mix(color, vec3(newPeak), g);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 rgb = max(inputColor.rgb, 0.0);
  float a = clamp(max(inputColor.a, max(rgb.r, max(rgb.g, rgb.b))), 0.0, 1.0);
  if (a <= 0.0) {
    outputColor = vec4(0.0);
    return;
  }
  vec3 c = clamp(neutral(rgb / a), 0.0, 1.0);
  outputColor = vec4(toLinear(toSRGB(c) * a), a);
}
`

export class PremultipliedToneMappingEffect extends Effect {
  constructor() {
    super('PremultipliedToneMappingEffect', fragment, { blendFunction: BlendFunction.SRC })
  }
}
