/* How eyes adjust to the dark, the discs of the sun and the moon, and the Milky Way. */

import type { Context, Program } from '../picture/gl.ts'
import { bindTexture } from '../picture/gl.ts'
import type { Colour } from './air.ts'
import { SUN_LUX } from './air.ts'
import type { Heavens, Vector } from './heavens.ts'
import { dot, lift } from './heavens.ts'

/** Light on the sea on a clear night without a moon, from stars and the faint glow of the air itself. */
export const STARLIGHT_LUX = 0.0015

/** How bright the sky should look on average against its light: powers of ten of lux, share of white. */
const LOOKS: [number, number][] = [
  [-3, 0.009], [-2, 0.016], [-1.4, 0.024], [-0.7, 0.026], [0.7, 0.032], [2, 0.06], [3.2, 0.13], [3.7, 0.205], [4.2, 0.34], [5, 0.36],
]
const NOON = 0.34

/**
 * Eyes open up in the dark, but not all the way: night still looks dark. Returns how many times the
 * light must be raised, for light counted in shares of the sun's. `lux` is what falls from the whole sky,
 * with a little of the direct light: eyes look at the sky, not into the sun. `night` runs from 0, as
 * dark as it gets, to 1, nearly as bright as day.
 */
export function adjusted(lux: number, night: number): number {
  const p = Math.log10(Math.max(lux, 1e-6))
  let share = LOOKS[0][1]
  if (p >= LOOKS[LOOKS.length - 1][0]) share = LOOKS[LOOKS.length - 1][1]
  else {
    for (let i = 1; i < LOOKS.length; i++) {
      const [[a, low], [b, high]] = [LOOKS[i - 1], LOOKS[i]]
      if (p >= a && p < b) share = low + ((high - low) * (p - a)) / (b - a)
    }
  }
  return ((Math.PI * SUN_LUX) / Math.max(lux, 1e-6)) * NOON * (share / NOON) ** (1.7 - 1.4 * night)
}

/** Below about 1 lux eyes lose colour, and what is left looks blue. */
export const colourBlind = (lux: number) => Math.min(1, Math.max(0, (0.3 - Math.log10(Math.max(lux, 1e-6))) / 2.6))

export interface Bodies {
  heavens: Heavens
  /** Colour of the sun's disc and of the moon's face where it is lit, as shown. */
  sunDisc: Colour
  moonFace: Colour
  /** Strength of the Milky Way as shown, and how dark the night is, 0 to 1. */
  milky: number
  deep: number
  blind: number
  /** Height of one pixel, radians. */
  pixel: number
}

const fromSphere = (across: number, up: number): Vector => {
  const [a, u] = [(across * Math.PI) / 180, (up * Math.PI) / 180]
  return [Math.cos(u) * Math.cos(a), Math.cos(u) * Math.sin(a), Math.sin(u)]
}
/** The moon's own north, near enough: it leans 1.5 degrees from the pole of the Earth's path. */
const MOON_NORTH = fromSphere(270, 66.56)
/** Only the shader that draws the sky itself needs the pictures. These units are free then: whoever else uses them binds their own again. */
const [GALAXY, MOON] = [1, 5]

const MOON_SIZE = 0.00452

/** From light to screen. */
const DEVELOPED = /* glsl */ `
vec3 developed(vec3 c) {
  c *= 1.15;
  // Half by brightness alone, so bright orange stays orange instead of turning yellow. Not the sun
  // itself, which is bright enough to look white.
  float most = max(max(c.r, c.g), max(c.b, 1e-5));
  vec3 whole = c / most * ((most * (2.51 * most + 0.03)) / (most * (2.43 * most + 0.59) + 0.14));
  c = mix((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), whole, 0.45 - 0.37 * smoothstep(4.0, 20.0, most));
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}`

/** Needs `vec3 sky(vec3)` before it; defines beyond() and finish(). The Milky Way and the moon are there only where DOME is defined. */
export const BODIES = /* glsl */ `
uniform vec3 uSunAt;
uniform vec3 uSunDisc;
uniform float uSquash;     // how much the air flattens the sun
uniform vec3 uMoonAt;
uniform vec3 uMoonUp;      // towards the moon's own north, across its face
uniform vec3 uMoonFace;
uniform mat3 uAmongStars;  // from here to directions among the stars
uniform vec2 uMilky;       // strength, and how dark the night is
uniform float uBlind;
uniform float uPixel;

/** One random number for each corner of a square of the grid. */
vec4 corners(vec3 i) {
  uvec3 at = uvec3(ivec3(i) + 4096);
  uvec4 n = (at.x + uvec4(0u, 1u, 0u, 1u)) * 1597334677u ^ (at.y + uvec4(0u, 0u, 1u, 1u)) * 3812015801u ^ at.z * 2798796415u;
  n = (n ^ (n >> 15u)) * 2246822519u;
  return vec4((n ^ (n >> 13u)) >> 8u) / 16777216.0;
}
float grain3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 c = mix(corners(i), corners(i + vec3(0.0, 0.0, 1.0)), f.z);
  return mix(mix(c.x, c.y, f.x), mix(c.z, c.w, f.x), f.y);
}

/** Light left after crossing the air, with blue lost first, as on a clear night at sea. */
vec3 leftOver(float up) {
  float air = 1.0 / (max(up, 0.0) + 0.025 * exp(-11.0 * max(up, 0.0)));
  return exp(-0.921 * vec3(0.09, 0.14, 0.24) * (air - 1.0));
}

#ifdef DOME
uniform sampler2D uGalaxyMap;
uniform sampler2D uMoonMap;
/** The glow of all stars too faint to be seen one by one, as measured. */
vec3 galaxy(vec3 d) {
  vec3 e = uAmongStars * d;
  vec2 at = vec2(0.5 - atan(e.y, e.x) / 6.28318530718, 0.5 - asin(clamp(e.z, -1.0, 1.0)) / 3.14159265359);
  vec3 c = textureLod(uGalaxyMap, at, max(0.0, log2(uPixel * float(textureSize(uGalaxyMap, 0).x) / 6.2832))).rgb;
  c = pow(c, vec3(2.5)) * 1.2;
  // Eyes see hardly any colour in anything so faint.
  return mix(vec3(dot(c, vec3(0.25, 0.55, 0.20))) * vec3(0.95, 0.98, 1.0), c, 0.2);
}

vec3 moon(vec3 d) {
  vec3 side = cross(uMoonAt, uMoonUp);
  vec2 p = vec2(dot(d, side), dot(d, uMoonUp)) / ${MOON_SIZE};
  float r = length(p);
  float rim = uPixel / ${MOON_SIZE};
  if (dot(d, uMoonAt) < 0.0 || r > 1.0 + rim) return vec3(0.0);
  p /= max(1.0, r + 1e-4);
  vec3 n = vec3(p, sqrt(max(0.0, 1.0 - dot(p, p))));
  vec3 lamp = vec3(dot(uSunAt, side), dot(uSunAt, uMoonUp), -dot(uSunAt, uMoonAt));
  // Moon dust sends light back the way it came, so a full moon looks flat, not round.
  float lit = max(dot(n, lamp), 0.0);
  lit = 2.0 * lit / (lit + max(n.z, 0.05) + 1e-4);
  vec2 at = vec2(0.5 + atan(n.x, n.z) / 3.14159265359, 0.5 - asin(clamp(n.y, -1.0, 1.0)) / 3.14159265359);
  vec3 land = textureLod(uMoonMap, at, max(0.0, log2(rim * 512.0 / 1.5708))).rgb;
  land = pow(land, vec3(2.0)) * 2.1;
  // Filling the view it would dazzle, so eyes at a telescope let less of it in.
  float near = mix(0.42, 1.0, smoothstep(0.012, 0.15, rim));
  return uMoonFace * near * land * (min(lit, 1.15) + 0.006) * smoothstep(1.0 + rim, 1.0 - rim, r);
}
#endif

vec3 beyond(vec3 d) {
  vec3 c = sky(d);
#ifdef DOME
  // Eyes make more of the difference between dark and light than a screen shows. The horizon keeps the colour of the sea.
  c *= 1.0 - 0.45 * uMilky.y * smoothstep(0.02, 0.3, d.y);
  if (d.y > -0.02 && uMilky.x > 0.002) c += uMilky.x * galaxy(d) * leftOver(d.y);
  c += moon(d);
#endif
  if (dot(d, uSunAt) > 0.9998) {
    vec3 side = normalize(vec3(-uSunAt.z, 0.0, uSunAt.x));
    vec2 p = vec2(dot(d, side), dot(d, cross(side, uSunAt)) / uSquash) / 0.00465;
    float r = length(p);
    // Darker towards the rim, as the real disc is.
    c += uSunDisc * smoothstep(1.0 + uPixel / 0.00465, 1.0 - uPixel / 0.00465, r) * (0.4 + 0.6 * sqrt(max(0.0, 1.0 - r * r)));
  }
  return c;
}

float reaching(vec3 off) { return 1.0; }

${DEVELOPED}
#ifdef UNDEVELOPED
/** How much of a place is seen with eyes used to the dark. Whatever a lamp lights keeps its colour. */
float byNight = 1.0;
#endif
vec3 finish(vec3 c) {
  float blind = uBlind * 0.62;
#ifdef UNDEVELOPED
  blind *= byNight;
#endif
  c = mix(c, dot(c, vec3(0.08, 0.52, 0.40)) * vec3(0.56, 0.86, 1.62), blind);
#ifdef UNDEVELOPED
  return stored(c);
#else
  return developed(c) + (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) - 0.5) / 255.0;
#endif
}
`

export function bindBodies({ gl, maps }: Context, p: Program, { heavens, sunDisc, moonFace, milky, deep, blind, pixel }: Bodies): void {
  const { moon, turn } = heavens
  if (maps && p.at('uGalaxyMap')) {
    bindTexture(gl, GALAXY, maps.milky)
    bindTexture(gl, MOON, maps.moon)
    gl.uniform1i(p.at('uGalaxyMap'), GALAXY)
    gl.uniform1i(p.at('uMoonMap'), MOON)
  }
  gl.uniform3fv(p.at('uSunAt'), heavens.sun)
  gl.uniform3fv(p.at('uSunDisc'), sunDisc)
  gl.uniform1f(p.at('uSquash'), Math.min(1, 1 + (lift(heavens.sunTrue + 0.25) - lift(heavens.sunTrue - 0.25)) / 0.5))
  gl.uniform3fv(p.at('uMoonAt'), moon)
  const pole = [0, 1, 2].map((row) => dot([turn[row], turn[row + 3], turn[row + 6]], MOON_NORTH)) as Vector
  const along = dot(pole, moon)
  const up = pole.map((v, i) => v - along * moon[i])
  const long = Math.hypot(...up)
  gl.uniform3f(p.at('uMoonUp'), up[0] / long, up[1] / long, up[2] / long)
  gl.uniform3fv(p.at('uMoonFace'), moonFace)
  gl.uniformMatrix3fv(p.at('uAmongStars'), true, turn)
  gl.uniform2f(p.at('uMilky'), milky, deep)
  gl.uniform1f(p.at('uBlind'), blind)
  gl.uniform1f(p.at('uPixel'), pixel)
}
