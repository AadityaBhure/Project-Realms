/*
 * How islands, lighthouses, the other boat, dolphins, bottles and letters look. Everything is placed from the viewer's
 * eye, so that it stands still far out at sea too, and sinks behind the curve of the Earth as the water does.
 */

import type { Context, Program } from '../picture/gl.ts'
import { bindTexture, createProgram } from '../picture/gl.ts'
import { CURVE, lightOf } from '../picture/light.ts'
import type { View } from '../sea/water.ts'
import { outdoors } from '../fishing/draw.ts'
import type { Shape } from '../fishing/shapes.ts'
import { NUMBERS } from '../fishing/shapes.ts'
import type { Vector } from '../boat/shapes.ts'
import type { Isle, Rock } from './isle.ts'
import { carve, HEIGHTS } from './isle.ts'
import { DOLPHIN, LAMP, STUFF, THIN } from './shapes.ts'

/** Free while neither the boat nor the water is being drawn, which bind their own pictures there again. */
const UNIT = 1
/** Its flat picture belongs to the water, but nobody else keeps a solid one there. */
const NOISE = 5
const SEGMENTS = 14
const [GLOWS, PUFFS] = [16, 40]

/** One of the shapes from shapes.ts at a place in the world. */
export interface Thing {
  shape: string
  at: Vector
  /** To its right, up and back. */
  axes: [Vector, Vector, Vector]
  size?: number
  /** For a dolphin: where its tail is in its stroke, and the height of the water there. */
  swims?: [beat: number, sea: number]
  /** How brightly its lamp, and the windows, are lit. */
  lit?: [lamp: number, windows: number]
}
export interface Glow {
  at: Vector
  colour: Vector
  strong: number
  /** How large it is, m, and how large at least, pixels. */
  size: number
  least: number
}
/** A light that turns: where from, which way, and how strong. */
export interface Beam {
  at: Vector
  way: Vector
  strong: number
  long: number
}
/** Water thrown up by rocks. */
export interface Spray {
  at: Vector
  size: number
  thick: number
  seed: number
}

export function createDrawing(context: Context) {
  const { gl } = context
  let programs: Record<'rock' | 'thing' | 'glow' | 'beam' | 'spray' | 'paper', Program> | null = null

  function start() {
    if (programs) return programs
    const common = `${outdoors(lightOf(context))}
float grown(vec3 p) { return mottled(p) * 0.55 + mottled(p * 2.13 + 7.0) * 0.29 + mottled(p * 4.7 + 3.0) * 0.16; }
/** Air between here and there takes the colour of the sky behind it, as it does over water. */
vec3 hazed(vec3 c, vec3 way) {
  float far = length(way);
  return airy(mix(c, sky(normalize(vec3(way.x, 0.0, way.z) + 1e-5)), 1.0 - exp(-pow(far / 9000.0, 1.4))), way);
}`
    const rock = createProgram(gl, /* glsl */ `
layout(location = 0) in vec3 aPlace;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aOpen;
uniform mat4 uView;
uniform vec3 uAt;
uniform sampler2D uHeights;
uniform float uSpan;
uniform vec3 uTo;          // towards the sun
out vec3 vWay, vNormal, vPlace;
out float vOpen, vSun;
void main() {
  vec3 at = uAt + aPlace;
  at.y -= dot(at.xz, at.xz) * ${CURVE};
  vWay = at; vNormal = aNormal; vPlace = aPlace; vOpen = aOpen;
  // Whether the rock itself stands between this corner and the sun.
  float free = 1.0, step_ = 1.6;
  vec3 p = aPlace + aNormal * 0.5;
  for (int i = 0; i < 11 && uTo.y > -0.02 && free > 0.0 && dot(aNormal, uTo) > -0.2; i++) {
    p += uTo * step_;
    float over = p.y - textureLod(uHeights, p.xz / uSpan * 0.5 + 0.5, 0.0).x;
    free = min(free, 0.5 + over / (0.12 * step_ * float(i + 1) + 0.25));
    step_ *= 1.38;
  }
  vSun = clamp(free, 0.0, 1.0);
  gl_Position = uView * vec4(at, 1.0);
}`, /* glsl */ `
in vec3 vWay, vNormal, vPlace;
in float vOpen, vSun;
uniform vec3 uShone;       // height of the lamp, how brightly it lights the rock, and how high waves wash
uniform float uTower;      // height of the rock's top, or below 0 without a tower
out vec4 colour;
${common}
uniform mediump sampler3D uNoise;
/** Noise as mottled() makes it, but from a ready block of it: worked out for each pixel it took basic graphics 7 ms. */
float soft(vec3 p) {
  vec3 i = floor(p), f = p - i;
  return textureLod(uNoise, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 64.0, 0.0).x;
}
float rough(vec3 p) { return soft(p) * 0.55 + soft(p * 2.13 + 7.0) * 0.29 + soft(p * 4.7 + 3.0) * 0.16; }
void main() {
  vec3 p = vPlace, v = -normalize(vWay), n = normalize(vNormal);
  float far = length(vWay), pixel = max(length(dFdx(p)), length(dFdy(p)));
  // Finer and finer grain, as long as it is wider than a pixel.
  vec3 q = vec3(p.x, p.y * 1.6, p.z);
  float broad = rough(q * 0.23), coarse = rough(q * 0.9 + 11.0);
  float fine = pixel < 0.25 ? mix(rough(q * 5.0), 0.5, smoothstep(0.08, 0.25, pixel)) : 0.5;
  // Granite splits along sheets that run nearly alike, one set across the other, and not everywhere.
  vec2 joints = abs(fract(vec2(dot(p, vec3(0.31, 0.12, 0.17)), dot(p, vec3(-0.13, 0.3, 0.24))) + 1.1 * vec2(broad, soft(q * 0.21 + 3.0))) - 0.5);
  vec2 split = (1.0 - smoothstep(vec2(0.0), vec2(0.022 + 0.3 * pixel), joints)) * smoothstep(0.42, 0.6, vec2(soft(q * 0.37 + 17.0), soft(q * 0.33 + 29.0)));
  float cracks = max(split.x, split.y) * (1.0 - smoothstep(0.1, 0.5, pixel));
  // Bumps bend the light. How steep they are is read from the neighbouring pixels.
  float high = 0.34 * coarse + (0.07 * fine - 0.1 * cracks) * (1.0 - smoothstep(0.02, 0.07, pixel));
  vec3 dx = dFdx(p), dy = dFdy(p), a = cross(dy, n), b = cross(n, dx);
  float whole = dot(dx, a);
  vec3 bent = sign(whole) * (dFdx(high) * a + dFdy(high) * b);
  n = normalize(abs(whole) * n - bent * (1.0 - smoothstep(0.05, 0.22, pixel)));
  if (dot(n, v) < 0.0) n = normalize(n - 1.02 * dot(n, v) * v);

  // Granite, grey to pink, with lighter veins.
  vec3 paint = mix(vec3(0.205, 0.185, 0.165), vec3(0.36, 0.315, 0.28), smoothstep(0.3, 0.7, broad * 0.6 + coarse * 0.4));
  paint = mix(paint, vec3(0.33, 0.24, 0.2), 0.5 * smoothstep(0.52, 0.72, soft(q * 0.13 + 5.0)));
  paint *= 0.8 * (0.72 + 0.56 * fine) * (1.0 - 0.38 * cracks);
  float level = p.y + 1.6 * (broad - 0.5), wash = uShone.z;
  // Above the waves grow lichens, yellow first and grey-green higher up, then grass where it is flat enough.
  float yellow = smoothstep(1.4 + wash, 2.4 + wash, level) * (1.0 - smoothstep(4.2 + wash, 6.5 + wash, level));
  paint = mix(paint, vec3(0.5, 0.31, 0.045) * (0.7 + 0.6 * fine), 0.62 * yellow * smoothstep(0.5, 0.66, coarse));
  paint = mix(paint, vec3(0.3, 0.33, 0.25), 0.4 * smoothstep(4.5 + wash, 7.0 + wash, level) * smoothstep(0.42, 0.6, soft(q * 1.7)));
  float grass = smoothstep(4.6 + wash, 6.2 + wash, level) * smoothstep(0.74, 0.9, normalize(vNormal).y + 0.22 * (coarse - 0.5)) * smoothstep(0.36, 0.52, broad + 0.25 * coarse);
  vec3 green = mix(vec3(0.075, 0.115, 0.026), vec3(0.19, 0.18, 0.065), smoothstep(0.35, 0.7, soft(q * 0.7 + 30.0))) * (0.6 + 0.8 * fine);
  paint = mix(paint, green, grass);
  // Where every wave reaches it is black, and brown with weed at the water.
  paint = mix(paint, vec3(0.035, 0.034, 0.03) * (0.7 + 0.6 * fine), 0.88 * (1.0 - smoothstep(0.5 + 0.8 * wash, 1.7 + wash, level)));
  paint = mix(paint, vec3(0.045, 0.032, 0.01) * (0.5 + fine), (1.0 - smoothstep(0.1, 0.75, level)) * 0.85);
  float wet = 1.0 - smoothstep(0.4 + 0.7 * wash, 1.5 + wash, level);

  float sun = max(dot(n, SUN), 0.0), lit = vSun;
  if (uTower > 0.0 && SUN.y > 0.0) {
    // The tower throws a long shadow.
    float along = -dot(p.xz, SUN.xz) / max(dot(SUN.xz, SUN.xz), 1e-4), y = p.y + SUN.y * along - uTower;
    if (along > 0.0) {
      float blur = 0.15 + 0.005 * along, wide = mix(3.0, 1.9, clamp(y / 17.0, 0.0, 1.0)), off = length(p.xz + SUN.xz * along);
      lit *= 1.0 - (1.0 - smoothstep(wide - blur, wide + blur, off)) * smoothstep(-0.5, 0.5, y) * (1.0 - smoothstep(22.0, 22.6, y));
    }
  }
  float open = vOpen * (0.75 + 0.35 * fine);
  vec3 beam = SUNLIGHT * 1.55 * lit * reaching(vWay);
  vec3 c = paint * (skylit(n) * open + beam * sun);
  if (uShone.y > 0.0) {
    vec3 to = vec3(0.0, uShone.x, 0.0) - p;
    float near = dot(to, to);
    c += paint * vec3(1.0, 0.82, 0.55) * uShone.y * 90.0 * max(dot(n, normalize(to)), 0.0) / (near + 30.0);
  }
  float facing = max(abs(dot(normalize(vNormal), v)), 0.12), over = (0.02 + 0.5 * pow(1.0 - facing, 5.0)) * wet;
  vec3 h = normalize(v + SUN);
  // Far off, thousands of small wet faces glint as one.
  float shine = mix(0.09 * pow(max(dot(n, h), 0.0), 24.0), 0.012, smoothstep(0.02, 0.2, pixel));
  c = c * (1.0 - over) + allAround(reflect(-v, normalize(vNormal)), 0.45) * over * open * 0.7 + beam * wet * shine * step(0.0, sun);
  colour = vec4(hazed(c, vWay), 1.0);
}`)

    const thing = createProgram(gl, /* glsl */ `
layout(location = 0) in vec3 aPlace;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aMade;    // place on its picture, and what it is made of
uniform mat4 uView;
uniform vec3 uAt;          // from the eye
uniform mat3 uAxes;        // its own directions, as long as it is large
uniform float uPixel;      // how wide a pixel is at a metre
uniform vec4 uSwims;       // for a dolphin: the beat of its tail, -, height of the water from the eye, 1
uniform float uBlows;      // seconds, for a flag
out vec3 vWay, vNormal, vPlace;
out vec2 vMade;
out float vUnder, vThick;
flat out int vStuff;
void main() {
  vec3 p = aPlace, n = aNormal;
  vStuff = int(aMade.z + 0.5);
  vMade = aMade.xy;
  bool thin = vStuff >= ${THIN};
  if (thin) vStuff -= ${THIN};
  if (uSwims.w > 0.5) {
    // Its tail goes up and down, not from side to side.
    float t = p.z / ${DOLPHIN.toFixed(1)} + 0.5, turn = uSwims.x - 3.0 * t;
    p.y += 0.13 * t * t * sin(turn) - 0.012 * sin(uSwims.x);
    n.z -= n.y * (0.118 * t * sin(turn) - 0.177 * t * t * cos(turn));
  }
  if (vStuff == ${STUFF.flag}) {
    float wave = sin(uBlows * 7.0 - 9.0 * aMade.x) * aMade.x;
    p.z += 0.045 * wave;
    n.x -= 0.9 * cos(uBlows * 7.0 - 9.0 * aMade.x) * aMade.x;
  }
  vPlace = p;
  vec3 at = uAt + uAxes * p;
  at.y -= dot(at.xz, at.xz) * ${CURVE};
  vNormal = normalize(uAxes * n);
  vec4 seen = uView * vec4(at, 1.0);
  vThick = 1.0;
  if (thin) {
    // Thinner than a pixel it would break up into dots, so it is drawn wider and fainter.
    float wide = max(aMade.y, 0.55 * uPixel * seen.w);
    vThick = clamp(1.7 * aMade.y / wide, 0.22, 1.0);
    seen = uView * vec4(at + vNormal * (wide - aMade.y), 1.0);
  }
  vUnder = 0.0;
  if (uSwims.w > 0.5 && at.y < uSwims.z && uSwims.z < 0.0) {
    // Under water it is seen through the surface, which the depth buffer already holds.
    vec3 top = at * (uSwims.z / at.y);
    vUnder = length(at - top);
    // What is nearer to the eye stays in front of what is behind it.
    vec4 there = uView * vec4(top * (0.95 - 0.03 * uSwims.z / at.y), 1.0);
    seen.z = there.z / there.w * seen.w;
  }
  vWay = at;
  gl_Position = seen;
}`, /* glsl */ `
in vec3 vWay, vNormal, vPlace;
in vec2 vMade;
in float vUnder, vThick;
flat in int vStuff;
uniform vec4 uBurns;       // the lamp, the windows, height of the lamp
out vec4 colour;
${common}
struct Look { vec3 paint; float rough, gloss, thin; };
/** The common dolphin: a dark cape that dips in the middle, a yellow patch in front and a grey one behind, white below. */
Look skinned(float t, float h) {
  float cape = 0.42 - 0.5 * exp(-pow((t - 0.44) / 0.13, 2.0)) + 0.25 * smoothstep(0.75, 0.5, t) * smoothstep(0.2, 0.05, t);
  vec3 c = mix(vec3(0.66, 0.66, 0.64), mix(vec3(0.47, 0.37, 0.2), vec3(0.27, 0.29, 0.31), smoothstep(0.41, 0.49, t)), smoothstep(-0.62, -0.42, h + 0.3 * smoothstep(0.55, 0.85, t)));
  c = mix(c, vec3(0.032, 0.036, 0.045), smoothstep(cape - 0.07, cape + 0.07, h));
  if (t < 0.075) c = mix(vec3(0.05), c, smoothstep(0.05, 0.075, t) * step(h, 0.3));
  // The eye in its dark patch, and the line from there to the flipper.
  c = mix(c, vec3(0.02), smoothstep(0.022, 0.012, length(vec2(t - 0.128, (h - 0.02) * 0.05))));
  c = mix(c, vec3(0.06), 0.8 * smoothstep(0.05, 0.02, abs(h + 0.05 + 3.4 * (t - 0.13))) * smoothstep(0.13, 0.15, t) * smoothstep(0.27, 0.24, t));
  return Look(c, 0.22, 1.0, 0.0);
}
Look look(vec3 n, out float glows) {
  vec3 p = vPlace;
  float pixel = max(length(dFdx(p)), length(dFdy(p)));
  glows = 0.0;
  float worn = pixel < 0.5 ? grown(p * vec3(1.3, 0.5, 1.3)) : 0.5, fine = pixel < 0.05 ? mottled(p * 14.0) : 0.5;
  if (vStuff == ${STUFF.white}) {
    // Whitewash over stone: courses show through, and rust runs down from the gallery.
    float course = pixel < 0.1 ? smoothstep(0.05, 0.0, abs(fract(p.y / 0.55) - 0.5) - 0.44) : 0.0;
    vec3 c = vec3(0.79, 0.77, 0.72) * (0.82 + 0.3 * worn) * (1.0 - 0.07 * course) * (0.95 + 0.1 * fine);
    return Look(c, 0.75, 0.15, 0.0);
  }
  if (vStuff == ${STUFF.red}) return Look(vec3(0.42, 0.045, 0.03) * (0.72 + 0.5 * worn) * (0.95 + 0.1 * fine), 0.5, 0.5, 0.0);
  if (vStuff == ${STUFF.iron}) return Look(vec3(0.045, 0.05, 0.055), 0.5, 0.4, 0.0);
  if (vStuff == ${STUFF.stone}) return Look(vec3(0.27, 0.25, 0.225) * (0.65 + 0.6 * worn) * (0.85 + 0.3 * fine), 0.85, 0.1, 0.0);
  if (vStuff == ${STUFF.slate}) {
    vec2 q = vec2(vMade.x * 3.4 + 0.5 * mod(floor(vMade.y * 3.6), 2.0), vMade.y * 3.6);
    float one = dice(vec3(floor(q), 4.0)), line = pixel < 0.12 ? step(0.92, max(fract(q.x), fract(q.y))) : 0.1;
    return Look(vec3(0.085, 0.095, 0.115) * (0.7 + 0.6 * one) * (1.0 - 0.45 * line), 0.45, 0.6, 0.0);
  }
  if (vStuff == ${STUFF.wood}) return Look(vec3(0.27, 0.13, 0.05) * (0.7 + 0.5 * mottled(p * vec3(20.0, 3.0, 5.0))), 0.4, 0.8, 0.0);
  if (vStuff == ${STUFF.deck}) return Look(vec3(0.36, 0.27, 0.17) * (pixel < 0.04 ? 0.75 + 0.25 * smoothstep(0.02, 0.06, abs(fract(p.x / 0.11) - 0.5)) : 0.95), 0.7, 0.2, 0.0);
  if (vStuff == ${STUFF.hull}) {
    vec3 c = vec3(0.012, 0.06, 0.045);
    float y = vMade.x;
    c = mix(vec3(0.24, 0.04, 0.025), c, smoothstep(0.03, 0.05, y));
    c = mix(c, vec3(0.7, 0.66, 0.55), smoothstep(0.03, 0.05, y) * smoothstep(0.13, 0.11, y));
    return Look(c, 0.25, 1.0, 0.0);
  }
  if (vStuff == ${STUFF.sail}) {
    // Tanned cotton in narrow strips, with light coming through.
    float seam = pixel < 0.12 ? smoothstep(0.03, 0.0, abs(fract(vMade.x * 9.0) - 0.5) - 0.46) : 0.0;
    return Look(vec3(0.3, 0.088, 0.034) * (0.85 + 0.3 * worn) * (1.0 - 0.18 * seam), 0.8, 0.1, 0.6);
  }
  if (vStuff == ${STUFF.bottle}) {
    float inside = smoothstep(0.02, 0.0, abs(p.y + 0.055) - 0.075) * smoothstep(0.55, 0.85, abs(dot(n, normalize(vWay))));
    return Look(mix(vec3(0.02, 0.11, 0.05), vec3(0.5, 0.48, 0.3), 0.75 * inside), 0.12, 1.0, 0.35);
  }
  if (vStuff == ${STUFF.cork}) return Look(vec3(0.43, 0.29, 0.16) * (0.8 + 0.4 * fine), 0.9, 0.0, 0.0);
  if (vStuff == ${STUFF.flag}) return Look(vec3(0.72, 0.05, 0.03), 0.8, 0.0, 0.55);
  if (vStuff == ${STUFF.coat}) return Look(vec3(0.72, 0.42, 0.03), 0.4, 0.5, 0.0);
  if (vStuff == ${STUFF.face}) return Look(vec3(0.42, 0.24, 0.16), 0.6, 0.2, 0.0);
  if (vStuff == ${STUFF.skin}) return skinned(vMade.x, vMade.y);
  if (vStuff == ${STUFF.fin}) return Look(vec3(0.035, 0.04, 0.05), 0.24, 1.0, 0.0);
  if (vStuff == ${STUFF.window}) { glows = uBurns.y; return Look(vec3(0.02, 0.025, 0.03), 0.1, 1.0, 0.0); }
  if (vStuff == ${STUFF.lens}) {
    // Rings of glass, one above the other.
    float ring = pixel < 0.05 ? 0.5 + 0.5 * sin(p.y * 52.0) : 0.5;
    glows = uBurns.x * (0.6 + 0.6 * ring);
    return Look(vec3(0.5, 0.52, 0.45) * (0.5 + 0.6 * ring), 0.15, 1.0, 0.4);
  }
  return Look(vec3(0.5), 0.6, 0.2, 0.0);
}
void main() {
  vec3 v = -normalize(vWay), n = normalize(vNormal);
  float facing = dot(n, v);
  if (facing < 0.0) { n = -n; facing = -facing; }
  float cover = vThick, glows;
  if (vStuff == ${STUFF.pane}) {
    // Panes of the lantern: only what they mirror is seen of them.
    float mirror = 0.05 + 0.9 * pow(1.0 - facing, 5.0);
    colour = vec4(hazed(allAround(reflect(-v, n), 0.05), vWay), mirror);
    return;
  }
  Look l = look(n, glows);
  float sun = dot(n, SUN);
  vec3 beam = SUNLIGHT * 1.55 * reaching(vWay);
  vec3 c = l.paint * (skylit(n) + beam * (max(sun, 0.0) * (1.0 - 0.4 * l.thin) + l.thin * max(-sun, 0.0)) + lamplit(vWay));
  if (l.thin > 0.0) c += l.paint * l.thin * 0.4 * skylit(-n);
  if (uBurns.x > 0.0 && uBurns.z > 0.0 && vPlace.y < 19.0 && vPlace.y > 16.0) c += l.paint * vec3(1.0, 0.82, 0.55) * uBurns.x * 0.25;
  float over = l.gloss * (0.04 + 0.7 * pow(1.0 - max(facing, 0.06), 5.0));
  c = c * (1.0 - over) + allAround(reflect(-v, n), l.rough) * over;
  vec3 h = normalize(v + SUN);
  float a = max(l.rough * l.rough, 0.006), nh = max(dot(n, h), 0.0), d = nh * nh * (a * a - 1.0) + 1.0;
  c += beam * max(sun, 0.0) * l.gloss * 0.04 * min(60.0, a * a / (d * d) * 0.25 / max(0.12, max(sun, facing)));
  c += vec3(1.0, 0.76, 0.42) * glows;
  if (vUnder > 0.0) {
    // Water takes the red out first, and its surface mirrors the sky over what is below.
    float mirror = 0.02 + 0.98 * pow(1.0 - max(v.y, 0.0), 5.0);
    c = c * exp(-vUnder * vec3(0.42, 0.11, 0.08)) + SKYLIGHT * vec3(0.004, 0.03, 0.04) * min(1.0, vUnder);
    cover *= 0.94 * exp(-vUnder * 0.3) * (1.0 - mirror);
  }
  if (cover < 0.01) discard;
#ifdef UNDEVELOPED
  if (glows > 0.0) byNight = 0.0;
#endif
  colour = vec4(hazed(c, vWay), cover);
}`)

    const glow = createProgram(gl, /* glsl */ `
layout(location = 0) in vec4 aAt;      // from the eye, and how large
layout(location = 1) in vec4 aColour;  // and how large at least, pixels
uniform mat4 uView;
uniform float uPixel;
uniform vec3 uSide, uTop;
out vec2 vAt;
out vec3 vWay;
flat out vec3 vColour;
void main() {
  vAt = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec3 at = aAt.xyz;
  at.y -= dot(at.xz, at.xz) * ${CURVE};
  float far = length(at), size = max(aAt.w, aColour.w * uPixel * far);
  // What holds a lamp must not cut its light in two.
  at *= 1.0 - min(0.4, 2.4 / far);
  vWay = at + (uSide * vAt.x + uTop * vAt.y) * size;
  vColour = aColour.rgb;
  gl_Position = uView * vec4(vWay, 1.0);
}`, /* glsl */ `
in vec2 vAt;
in vec3 vWay;
flat in vec3 vColour;
out vec4 colour;
${common}
void main() {
  float r = dot(vAt, vAt);
  if (r > 1.0) discard;
  float shape = exp(-r * 38.0) + 0.045 * exp(-r * 7.0) * (1.0 - r);
#ifdef UNDEVELOPED
  byNight = 0.0;
#endif
  colour = vec4(finish(vColour * shape) * smoothstep(1.0, 0.7, r), 1.0);
}`)
    const beam = createProgram(gl, /* glsl */ `
uniform mat4 uView;
uniform vec3 uAt, uWay;
uniform vec2 uMuch;    // how strong, how long
out vec2 vAt;
out vec3 vSpot;
void main() {
  float s = float(gl_VertexID >> 1) / ${SEGMENTS}.0, side = float(gl_VertexID & 1) * 2.0 - 1.0;
  float far = s * s * uMuch.y;
  vec3 at = uAt + uWay * far;
  at.y -= dot(at.xz, at.xz) * ${CURVE};
  vec3 across = normalize(cross(uWay, normalize(at)) + 1e-5);
  at += across * side * (0.55 + 0.03 * far);
  vAt = vec2(side, s);
  vSpot = at;
  gl_Position = uView * vec4(at, 1.0);
}`, /* glsl */ `
in vec2 vAt;
in vec3 vSpot;
uniform vec2 uMuch;
uniform vec3 uWay;
out vec4 colour;
${common}
void main() {
  float s = vAt.y * vAt.y, across = 1.0 - vAt.x * vAt.x;
  // Seen along itself, more of its air lies in one line of sight.
  float along = abs(dot(normalize(vSpot), uWay));
  float much = across * across * (1.0 - s) * (1.0 - s) / (0.35 + 7.0 * s) * (0.35 + 0.9 * pow(along, 6.0));
  much *= smoothstep(1.0, 14.0, length(vSpot));
#ifdef UNDEVELOPED
  byNight = 0.0;
#endif
  colour = vec4(finish(vec3(1.0, 0.88, 0.66) * much * uMuch.x), 1.0);
}`)
    const spray = createProgram(gl, /* glsl */ `
layout(location = 0) in vec4 aPlace;   // from the eye, and how large
layout(location = 1) in vec2 aMore;    // how thick, and which one it is
uniform mat4 uView;
uniform vec3 uSide, uTop;
out vec2 vAt;
out vec3 vWay;
flat out vec2 vMore;
void main() {
  vAt = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vWay = aPlace.xyz + (uSide * vAt.x + uTop * vAt.y * 1.25) * aPlace.w;
  vMore = aMore;
  // A little nearer than it is, so that the rock does not cut it off with a sharp edge.
  gl_Position = uView * vec4(vWay * (1.0 - min(0.3, 3.5 / length(vWay))), 1.0);
}`, /* glsl */ `
in vec2 vAt;
in vec3 vWay;
flat in vec2 vMore;
out vec4 colour;
${common}
void main() {
  float r = dot(vAt, vAt);
  if (r > 1.0) discard;
  float torn = mottled(vec3(vAt * 2.6, vMore.y * 91.0)) * 0.5 + mottled(vec3(vAt * 7.0, vMore.y * 37.0)) * 0.3 + mottled(vec3(vAt * 17.0, vMore.y * 13.0)) * 0.2;
  float cover = vMore.x * smoothstep(0.32, 0.72, torn + 0.4 * (1.0 - r) - 0.12) * (1.0 - r * r);
  vec3 c = vec3(0.68, 0.72, 0.75) * (SKYLIGHT * 0.5 + SUNLIGHT * 0.75 * reaching(vWay));
  colour = vec4(hazed(c, vWay), cover);
}`)
    const paper = createProgram(gl, /* glsl */ `
uniform mat4 uView;
uniform vec3 uMiddle, uRight, uUp, uFace;
uniform vec3 uSize;        // half its width and height, and how far it is unrolled
out vec2 vMade;
out vec3 vWay, vNormal;
void main() {
  // A sheet that was rolled up keeps some of its bend at the top and the bottom.
  vec2 q = vec2(gl_VertexID & 1, float(gl_VertexID >> 1) / 24.0);
  float y = (2.0 * q.y - 1.0) * uSize.z, bend = 0.10 + 0.5 * (1.0 - uSize.z);
  float rise = bend * y * y * y * y;
  vWay = uMiddle + uRight * (q.x * 2.0 - 1.0) * uSize.x + uUp * y * uSize.y * (1.0 - 0.18 * bend * y * y) + uFace * rise * uSize.y;
  vNormal = normalize(uFace - uUp * 4.0 * bend * y * y * y);
  vMade = vec2(q.x, 0.5 - 0.5 * y);
  gl_Position = uView * vec4(vWay, 1.0);
}`, /* glsl */ `
in vec2 vMade;
in vec3 vWay, vNormal;
uniform sampler2D uSheet;
uniform float uReads;      // light to read by when there is hardly any
out vec4 colour;
${common}
void main() {
  vec3 paint = texture(uSheet, vMade).rgb, n = normalize(vNormal), v = -normalize(vWay);
  float worn = grown(vec3(vMade * 9.0, 2.0));
  paint *= 0.86 + 0.22 * worn;
  vec3 light = skylit(n) * 0.9 + SUNLIGHT * 0.6 * abs(dot(n, SUN)) * reaching(vWay) + vec3(1.0, 0.84, 0.62) * uReads;
#ifdef UNDEVELOPED
  byNight = 0.0;
#endif
  colour = vec4(finish(paint * light), 1.0);
}`)
    programs = { rock, thing, glow, beam, spray, paper }
    return programs
  }

  // ---------------------------------------------------------------- shapes, each handed to the graphics card once

  const things = new Map<string, { array: WebGLVertexArrayObject; count: number }>()
  const buffer = (kind: number, data: BufferSource | number, usage: number) => {
    const made = gl.createBuffer()
    gl.bindBuffer(kind, made)
    if (typeof data === 'number') gl.bufferData(kind, data, usage)
    else gl.bufferData(kind, data, usage)
    return made
  }
  const attribute = (at: number, size: number, stride: number, from: number, each = 0) => {
    gl.enableVertexAttribArray(at)
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride * 4, from * 4)
    gl.vertexAttribDivisor(at, each)
  }
  function keep(name: string, { corners, triangles }: Shape) {
    const array = gl.createVertexArray()
    gl.bindVertexArray(array)
    buffer(gl.ARRAY_BUFFER, corners as Float32Array<ArrayBuffer>, gl.STATIC_DRAW)
    ;[[3, 0], [3, 3], [3, 6]].forEach(([size, from], i) => attribute(i, size, NUMBERS, from))
    buffer(gl.ELEMENT_ARRAY_BUFFER, triangles as Uint16Array<ArrayBuffer>, gl.STATIC_DRAW)
    gl.bindVertexArray(null)
    things.set(name, { array, count: triangles.length })
  }

  /** Islands that have been carved, or are being carved now. */
  interface Kept { work: Generator<void, Rock> | null; array: WebGLVertexArrayObject; count: number; heights: WebGLTexture; span: number; buffers: WebGLBuffer[]; used: number }
  const isles = new Map<Isle, Kept>()
  let clock = 0
  function forget(isle: Isle, it: Kept) {
    gl.deleteVertexArray(it.array)
    gl.deleteTexture(it.heights)
    it.buffers.forEach((b) => gl.deleteBuffer(b))
    isles.delete(isle)
  }
  function ready(isle: Isle): Kept {
    let it = isles.get(isle)
    if (!it) {
      it = { work: carve(isle), array: gl.createVertexArray(), count: 0, heights: gl.createTexture(), span: 1, buffers: [], used: clock }
      isles.set(isle, it)
      for (const [other, kept] of isles) if (isles.size > 6 && kept.used < clock - 600) forget(other, kept)
    }
    it.used = clock
    return it
  }
  /** Goes on carving for about so many milliseconds. */
  function carves(it: Kept, most: number) {
    const until = performance.now() + most
    while (it.work && performance.now() < until) {
      const { done, value } = it.work.next()
      if (!done) continue
      it.work = null
      const { corners, triangles, heights, span } = value
      gl.bindVertexArray(it.array)
      it.buffers = [buffer(gl.ARRAY_BUFFER, corners as Float32Array<ArrayBuffer>, gl.STATIC_DRAW)]
      ;[[3, 0], [3, 3], [1, 6]].forEach(([size, from], i) => attribute(i, size, 7, from))
      it.buffers.push(buffer(gl.ELEMENT_ARRAY_BUFFER, triangles as Uint32Array<ArrayBuffer>, gl.STATIC_DRAW))
      gl.bindVertexArray(null)
      Object.assign(it, { count: triangles.length, span })
      bindTexture(gl, UNIT, it.heights)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, HEIGHTS, HEIGHTS, 0, gl.RED, gl.FLOAT, heights as Float32Array<ArrayBuffer>)
      for (const [name, to] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, to)
    }
  }

  /** 64 numbers each way, without an edge where they begin again. */
  let noise: WebGLTexture | null = null
  function grain() {
    const all = new Uint8Array(64 ** 3)
    for (let i = 0, s = 27; i < all.length; i++) all[i] = (s = (s * 16807) % 2147483647) >> 12
    const made = gl.createTexture()
    bindTexture(gl, NOISE, made, gl.TEXTURE_3D)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, 64, 64, 64, 0, gl.RED, gl.UNSIGNED_BYTE, all)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, name, gl.LINEAR)
    for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, name, gl.REPEAT)
    return made
  }
  const empty = gl.createVertexArray()
  const flying = (most: number, sizes: number[]) => {
    const long = sizes.reduce((a, b) => a + b, 0)
    const data = new Float32Array(most * long)
    const array = gl.createVertexArray()
    gl.bindVertexArray(array)
    const made = buffer(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW)
    let from = 0
    sizes.forEach((size, i) => {
      attribute(i, size, long, from, 1)
      from += size
    })
    gl.bindVertexArray(null)
    return {
      data, long,
      draw(many: number) {
        gl.bindVertexArray(array)
        gl.bindBuffer(gl.ARRAY_BUFFER, made)
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, many * long)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, many)
        gl.bindVertexArray(null)
      },
    }
  }
  const glowing = flying(GLOWS, [4, 4])
  const spraying = flying(PUFFS, [4, 2])
  let sheet: WebGLTexture | null = null

  // ---------------------------------------------------------------- what is common to all of them

  let lamp = new Float32Array(4)
  function begin(p: Program, view: View) {
    p.use()
    lightOf(context).bind(p)
    gl.uniformMatrix4fv(p.at('uView'), false, fromEye(view))
    gl.uniform4fv(p.at('uLit'), lamp)
    gl.uniform1f(p.at('uPixel'), (2 * Math.tan(view.halfAngle)) / view.height)
    const [cy, sy, cp, sp] = [Math.cos(view.yaw), Math.sin(view.yaw), Math.cos(view.pitch), Math.sin(view.pitch)]
    gl.uniform3f(p.at('uSide'), cy, 0, -sy)
    gl.uniform3f(p.at('uTop'), sy * sp, cp, cy * sp)
  }
  const from = (view: View, at: Vector) => at.map((v, i) => v - view.eye[i]) as Vector

  function solid(view: View, all: Thing[], t: number) {
    if (!all.length) return
    const p = start().thing
    begin(p, view)
    gl.enable(gl.DEPTH_TEST)
    // Ropes thinner than a pixel cover only a part of it.
    gl.enable(gl.BLEND)
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
    gl.uniform1f(p.at('uBlows'), t % 600)
    for (const { shape, at, axes, size = 1, swims, lit = [0, 0] } of all) {
      const it = things.get(shape)
      if (!it) continue
      gl.uniform3fv(p.at('uAt'), from(view, at))
      gl.uniformMatrix3fv(p.at('uAxes'), false, axes.flat().map((v) => v * size))
      gl.uniform4f(p.at('uSwims'), swims?.[0] ?? 0, 0, swims ? swims[1] - view.eye[1] : 0, swims ? 1 : 0)
      gl.uniform4f(p.at('uBurns'), lit[0], lit[1], shape === 'lighthouse' ? LAMP : 0, 0)
      gl.bindVertexArray(it.array)
      if (swims) {
        // Its depth first, so that its far side does not shine through where water covers it.
        gl.colorMask(false, false, false, false)
        gl.drawElements(gl.TRIANGLES, it.count, gl.UNSIGNED_SHORT, 0)
        gl.colorMask(true, true, true, true)
      }
      gl.drawElements(gl.TRIANGLES, it.count, gl.UNSIGNED_SHORT, 0)
    }
    gl.disable(gl.BLEND)
    gl.bindVertexArray(null)
  }

  return {
    keep,
    prepare: () => void start(),
    /** The lamp on deck, seen from the eye. */
    set lamp(to: Float32Array<ArrayBuffer>) { lamp = to },
    /** Works an island out ahead of time. True when it can be drawn. */
    carve(isle: Isle, most: number) {
      const it = ready(isle)
      carves(it, most)
      return !it.work
    },
    /** `shines` is how brightly its lighthouse lights the rock, `wash` how high the waves run up, m. */
    isle(view: View, isle: Isle, sun: Vector, shines: number, wash: number) {
      clock++
      const it = ready(isle)
      if (it.work) return
      const p = start().rock
      begin(p, view)
      gl.enable(gl.DEPTH_TEST)
      gl.disable(gl.BLEND)
      bindTexture(gl, UNIT, it.heights)
      gl.uniform1i(p.at('uHeights'), UNIT)
      bindTexture(gl, NOISE, (noise ??= grain()), gl.TEXTURE_3D)
      gl.uniform1i(p.at('uNoise'), NOISE)
      gl.uniform1f(p.at('uSpan'), it.span)
      gl.uniform3fv(p.at('uTo'), sun)
      gl.uniform3fv(p.at('uAt'), from(view, [isle.at[0], 0, isle.at[1]]))
      gl.uniform3f(p.at('uShone'), isle.high + LAMP, shines, wash)
      gl.uniform1f(p.at('uTower'), isle.light ? isle.high + 0.6 : -1)
      gl.bindVertexArray(it.array)
      // Its far side is never seen.
      gl.enable(gl.CULL_FACE)
      gl.cullFace(gl.FRONT)
      gl.drawElements(gl.TRIANGLES, it.count, gl.UNSIGNED_INT, 0)
      gl.cullFace(gl.BACK)
      gl.disable(gl.CULL_FACE)
      gl.bindVertexArray(null)
    },
    solid,
    /** See-through things over the sea and under the sky's own lights. */
    spray(view: View, all: Spray[]) {
      if (!all.length) return
      const p = start().spray
      begin(p, view)
      all.slice(0, PUFFS).forEach(({ at, size, thick, seed }, i) => spraying.data.set([...from(view, at), size, thick, seed], i * spraying.long))
      gl.enable(gl.DEPTH_TEST)
      gl.depthMask(false)
      gl.enable(gl.BLEND)
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
      spraying.draw(Math.min(PUFFS, all.length))
      gl.disable(gl.BLEND)
      gl.depthMask(true)
    },
    lights(view: View, glows: Glow[], beams: Beam[]) {
      if (!glows.length && !beams.length) return
      gl.enable(gl.DEPTH_TEST)
      gl.depthMask(false)
      gl.enable(gl.BLEND)
      gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE)
      if (beams.length) {
        const p = start().beam
        begin(p, view)
        gl.bindVertexArray(empty)
        for (const { at, way, strong, long } of beams) {
          gl.uniform3fv(p.at('uAt'), from(view, at))
          gl.uniform3fv(p.at('uWay'), way)
          gl.uniform2f(p.at('uMuch'), strong, long)
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, SEGMENTS * 2 + 2)
        }
      }
      const p = start().glow
      begin(p, view)
      glows.slice(0, GLOWS).forEach(({ at, colour, strong, size, least }, i) => glowing.data.set([...from(view, at), size, ...colour.map((v) => v * strong), least], i * glowing.long))
      if (glows.length) glowing.draw(Math.min(GLOWS, glows.length))
      gl.disable(gl.BLEND)
      gl.depthMask(true)
    },
    /** Whether an island can be drawn yet. */
    carved: (isle: Isle) => !!isles.get(isle)?.count,
    /** What stands on a sheet of paper. */
    write(canvas: HTMLCanvasElement) {
      sheet ??= gl.createTexture()
      bindTexture(gl, UNIT, sheet)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      if (context.anisotropy) gl.texParameterf(gl.TEXTURE_2D, context.anisotropy.ext.TEXTURE_MAX_ANISOTROPY_EXT, context.anisotropy.most)
    },
    /** A letter before the eyes, over everything else. `open` goes from 0 to 1, `reads` is light to read by. */
    paper(view: View, { ahead, right, up }: { ahead: Vector; right: Vector; up: Vector }, open: number, reads: number) {
      if (!sheet || open <= 0) return
      const p = start().paper
      begin(p, view)
      const e = open * open * (3 - 2 * open)
      bindTexture(gl, UNIT, sheet)
      gl.uniform1i(p.at('uSheet'), UNIT)
      const add = (a: Vector, b: Vector, much: number) => a.map((v, i) => v + b[i] * much) as Vector
      const lean = 0.2
      gl.uniform3fv(p.at('uMiddle'), add(ahead.map((v) => v * 0.42) as Vector, up, -0.02 - 0.3 * (1 - e)))
      gl.uniform3fv(p.at('uRight'), right)
      gl.uniform3fv(p.at('uUp'), add(up.map((v) => v * Math.cos(lean)) as Vector, ahead, Math.sin(lean)))
      gl.uniform3fv(p.at('uFace'), add(ahead.map((v) => -v * Math.cos(lean)) as Vector, up, Math.sin(lean)))
      gl.uniform3f(p.at('uSize'), 0.1, 0.135, 0.3 + 0.7 * e)
      gl.uniform1f(p.at('uReads'), reads)
      gl.enable(gl.DEPTH_TEST)
      gl.depthFunc(gl.ALWAYS)
      gl.disable(gl.BLEND)
      gl.bindVertexArray(empty)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 50)
      gl.depthFunc(gl.LEQUAL)
      gl.bindVertexArray(null)
    },
  }
}

/** The view, for places measured from the eye. */
function fromEye({ viewProjection: m, eye }: View): Float32Array {
  const out = new Float32Array(m)
  for (let r = 0; r < 4; r++) out[12 + r] = m[r] * eye[0] + m[4 + r] * eye[1] + m[8 + r] * eye[2] + m[12 + r]
  return out
}
