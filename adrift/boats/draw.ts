/*
 * How the other boats and the people on them look. Everything is placed from the viewer's eye. The nearest boat gets
 * shadows from its own sails, house and crew.
 */

import { SHADOW, createShade } from '../boat/shade.ts'
import type { Vector } from '../boat/shapes.ts'
import { outdoors } from '../fishing/draw.ts'
import type { Context, Program } from '../picture/gl.ts'
import { bindTexture, createProgram } from '../picture/gl.ts'
import { CURVE, lightOf } from '../picture/light.ts'
import type { View } from '../sea/water.ts'
import { BONES, ROWS } from './crew.ts'
import type { Mesh, Packed } from './models.ts'
import { CORNER } from './models.ts'

/** Free while neither the boat of one's own nor the water is drawn. */
const UNIT = 1
/** What the scripts in blender/ call their materials, in the same order, and two more colours of a hull. */
export const STUFF = ['hull', 'paint', 'deck', 'varnish', 'iron', 'rope', 'sail', 'net', 'glass', 'rubber', 'float', 'fish', 'lamp', 'trim', 'crate', 'canvas', 'brass', 'wet', 'skin', 'hair', 'coat', 'trousers', 'boots', 'hat', 'shirt', 'eye', 'glove', 'cloth', 'bottom', 'stripe'] as const
export type Stuff = (typeof STUFF)[number]
const THIN = 100
const is = (...names: Stuff[]) => names.map((name) => `vStuff == ${STUFF.indexOf(name)}`).join(' || ')
/** Pieces of a wake or a fishing line, and numbers for each corner. */
const [STRIPS, STRIP] = [2400, 8]

const USUAL: Record<Stuff, Vector> = {
  hull: [0.05, 0.13, 0.24], paint: [0.62, 0.61, 0.56], deck: [0.33, 0.25, 0.165], varnish: [0.23, 0.105, 0.042], iron: [0.2, 0.21, 0.215], rope: [0.36, 0.29, 0.19], sail: [0.66, 0.61, 0.5],
  net: [0.03, 0.12, 0.1], glass: [0.02, 0.03, 0.035], rubber: [0.022, 0.022, 0.024], float: [0.72, 0.2, 0.03], fish: [0.36, 0.41, 0.44], lamp: [0.7, 0.66, 0.55], trim: [0.42, 0.05, 0.035],
  crate: [0.05, 0.17, 0.4], canvas: [0.55, 0.53, 0.47], brass: [0.5, 0.33, 0.1], wet: [0.08, 0.1, 0.1], skin: [0.52, 0.31, 0.21], hair: [0.045, 0.028, 0.018], coat: [0.62, 0.24, 0.02],
  trousers: [0.045, 0.065, 0.12], boots: [0.03, 0.045, 0.04], hat: [0.04, 0.07, 0.15], shirt: [0.42, 0.43, 0.42], eye: [0.62, 0.6, 0.57], glove: [0.04, 0.2, 0.25], cloth: [0.5, 0.1, 0.06],
  bottom: [0.2, 0.045, 0.03], stripe: [0.68, 0.66, 0.6],
}
export type Colours = Partial<Record<Stuff, Vector>>
export function palette(...own: Colours[]): Float32Array<ArrayBuffer> {
  const all: Record<Stuff, Vector> = Object.assign({}, USUAL, ...own)
  return new Float32Array(STUFF.flatMap((name) => all[name]))
}

/** A boat or someone on it. */
export interface Figure {
  model: string
  mesh: 'near' | 'far' | `${string}-${'near' | 'far'}`
  /** Where the boat is, and its right, up and back. */
  at: Vector
  axes: [Vector, Vector, Vector]
  colours: Float32Array<ArrayBuffer>
  /** Three rows for every bone, or for every part that moves by itself. */
  bones: Float32Array<ArrayBuffer>
  /** How old and rusty she is, 0 to 1, and height of the water that she lies in, against her own. */
  worn: number
  /** How bright windows are, and lamps. */
  lit: [windows: number, lamps: number]
  /** A lamp on board, in her own directions, and how strongly it shines. */
  lamp: [number, number, number, number]
  /** Metres of net that came in, and how much of it is out, from the rail. */
  net?: [came: number, out: number]
  shaded: boolean
}
interface Range extends Mesh {
  /** How many of its corners belong to solid things. What is seen through comes after them. */
  solid: number
}

export function createBoatDrawing(context: Context) {
  const { gl } = context
  let programs: Record<'solid' | 'shade' | 'strip', Program> | null = null
  const kept = new Map<string, { array: WebGLVertexArrayObject; span: number; meshes: Map<string, Range>; net: NonNullable<Packed['marks']>['net'] | undefined }>()

  const PLACED = /* glsl */ `
layout(location = 0) in vec3 aPlace;
layout(location = 1) in uvec2 aStuff;      // what it is made of, and how much of the sky it sees
layout(location = 2) in vec3 aNormal;
layout(location = 3) in float aFirst;      // how much of it follows the first bone
layout(location = 4) in uvec2 aBones;
layout(location = 5) in vec2 aMade;        // where it is on its stuff
uniform float uSpan;
uniform vec4 uBones[${BONES.length * 3}];
uniform vec3 uNet[2];                      // where the net goes over the rail, and which way it goes down to the water
uniform vec3 uRuns;                        // how far it has come in, how much is out, and 1 if there is a net
uniform float uBlows;
int stuff;
vec2 made;
/** Where a corner is now on its boat, and which way it faces. */
vec3 placed(out vec3 n) {
  stuff = int(aStuff.x);
  made = aMade / 1024.0;
  vec3 p = aPlace * uSpan;
  n = aNormal;
  if (uRuns.z > 0.5 && aBones.x == 2u) {
    // Up from the water, over the rail, and down again to the heap on deck.
    float s = dot(p - uNet[0], uNet[1]);
    vec3 off = p - uNet[0] - uNet[1] * s;
    s = min(s - uRuns.x, uRuns.y);
    if (s >= 0.0) p = uNet[0] + uNet[1] * s + off;
    else {
      float d = min(-s, 1.75);
      p = uNet[0] + vec3(-0.75 * d, -0.1 * smoothstep(0.0, 0.3, d) - 0.16 * d - 0.22 * d * d, 0.0) + vec3(off.yx * vec2(-0.3, 0.3), off.z * mix(1.0, 0.72, smoothstep(0.0, 0.7, d)));
      n = normalize(mix(n, vec3(0.35, 0.9, n.z), smoothstep(0.0, 0.25, d)));
    }
    return p;
  }
  int a = int(aBones.x) * 3, b = int(aBones.y) * 3;
  vec4 x = mix(uBones[b], uBones[a], aFirst), y = mix(uBones[b + 1], uBones[a + 1], aFirst), z = mix(uBones[b + 2], uBones[a + 2], aFirst);
  if (stuff == ${STUFF.indexOf('sail')}) p.x += 0.02 * sin(uBlows * 3.1 + p.y * 1.3 + p.z * 1.7) * sin(uBlows * 1.9 - p.z * 2.3);
  if (stuff == ${STUFF.indexOf('cloth')} && aBones.x == 0u && aMade.x > 0.0) {
    float wave = uBlows * 7.0 - 7.0 * made.x;
    p.x += 0.07 * made.x * sin(wave);
    n.z -= 0.5 * made.x * cos(wave);
  }
  vec4 q = vec4(p, 1.0);
  n = normalize(vec3(dot(x.xyz, n), dot(y.xyz, n), dot(z.xyz, n)));
  return vec3(dot(x, q), dot(y, q), dot(z, q));
}`
  /** From a boat's own place to the sun's picture of it. */
  const SHADED = 'uniform vec4 uShadeAt[3];\nvec3 shadeAt(vec3 p) { return vec3(dot(uShadeAt[0], vec4(p, 1.0)), dot(uShadeAt[1], vec4(p, 1.0)), dot(uShadeAt[2], vec4(p, 1.0))); }'

  function start() {
    if (programs) return programs
    const common = `${outdoors(lightOf(context))}
vec3 hazed(vec3 c, vec3 way) {
  float far = length(way);
  return airy(mix(c, sky(normalize(vec3(way.x, 0.0, way.z) + 1e-5)), 1.0 - exp(-pow(far / 9000.0, 1.4))), way);
}`
    const solid = createProgram(gl, /* glsl */ `
${PLACED}
uniform mat4 uView;
uniform vec3 uAt;          // from the eye
uniform mat3 uAxes;        // the boat's right, up and back
uniform float uPixel;      // how wide a pixel is at a metre
out vec3 vWay, vNormal, vPlace, vOwn;
out vec2 vMade;
out float vThick, vOpen;
flat out int vStuff;
void main() {
  vec3 n, p = placed(n);
  bool thin = stuff >= ${THIN};
  vStuff = thin ? stuff - ${THIN} : stuff;
  vMade = made;
  vPlace = aPlace * uSpan;
  vOwn = p;
  vOpen = float(aStuff.y) / 255.0;
  vec3 at = uAt + uAxes * p;
  at.y -= dot(at.xz, at.xz) * ${CURVE};
  vNormal = uAxes * n;
  vec4 seen = uView * vec4(at, 1.0);
  vThick = 1.0;
  if (thin) {
    // Thinner than a pixel it would break up into dots, so it is drawn wider and fainter.
    float wide = max(made.y, 0.55 * uPixel * seen.w);
    vThick = clamp(1.7 * made.y / wide, 0.12, 1.0);
    seen = uView * vec4(at + vNormal * (wide - made.y), 1.0);
  }
  vWay = at;
  gl_Position = seen;
}`, /* glsl */ `
in vec3 vWay, vNormal, vPlace, vOwn;
in vec2 vMade;
in float vThick, vOpen;
flat in int vStuff;
uniform vec3 uColours[${STUFF.length}];
uniform mat3 uAxes;
uniform vec3 uBurns;       // windows, lamps, and how worn she is
uniform vec4 uLantern;     // a lamp on board: where, in her own directions, and how strong
uniform float uShaded;
out vec4 colour;
${common}
${SHADOW}
${SHADED}
struct Look { vec3 paint; float gloss, sharp, metal, through; };
/** Lines between planks: 1 in the middle of each, as wide as is right however far away it is. */
float seam(float at, float wide) {
  float w = fwidth(at), d = abs(fract(at - 0.5) - 0.5);
  return (1.0 - smoothstep(wide, wide + 1.2 * w + 1e-4, d)) * min(1.0, wide / (w + 1e-4) * 1.6);
}
Look look(inout vec3 n, inout float cover, float pixel) {
  vec3 p = vPlace, c = uColours[vStuff];
  float near = 1.0 - smoothstep(0.004, 0.02, pixel), middling = 1.0 - smoothstep(0.03, 0.12, pixel), worn = uBurns.z;
  float broad = mottled(p * vec3(1.7, 1.1, 1.7) + 5.0), fine = near > 0.0 ? mix(0.5, mottled(p * 55.0), near) : 0.5;
  if (${is('hull', 'stripe')}) {
    // Paint over planks, a stripe at the water, and red below it. Where it is old, rust and dirt run down.
    float low = p.y - 0.16;
    vec3 c = mix(c, uColours[${STUFF.indexOf('stripe')}], (1.0 - smoothstep(0.0, 0.012 + pixel, abs(low) - 0.05)));
    c = mix(c, uColours[${STUFF.indexOf('bottom')}], 1.0 - smoothstep(-0.006 - pixel, 0.006 + pixel, low + 0.05));
    float runs = mottled(vec3(p.z * 21.0, p.y * 0.5, p.x > 0.0 ? 1.0 : 9.0)) * (0.55 + 0.75 * mottled(vec3(p.z * 2.3, p.y * 1.1, p.x > 0.0 ? 3.0 : 7.0)));
    c = mix(c, c * 0.45 + vec3(0.05, 0.022, 0.009), 0.75 * worn * middling * smoothstep(0.5, 0.88, runs) * smoothstep(-0.1, 0.5, p.y));
    c *= mix(1.0, 0.8 + 0.4 * broad, 0.3 + 0.6 * worn) * (0.95 + 0.1 * fine);
    c = mix(c, vec3(0.03, 0.045, 0.02), 0.6 * (1.0 - smoothstep(-0.05, 0.12, p.y + 0.12 * broad)));
    c *= 1.0 - 0.5 * seam(vMade.x, 0.035);
    return Look(c, 0.55 - 0.25 * worn, 60.0, 0.0, 0.0);
  }
  if (${is('deck')}) {
    float across = p.x / 0.11, board = floor(across);
    c *= 0.78 + 0.44 * dice(vec3(board, floor(p.z / 2.3 + dice(vec3(board, 1.0, 0.0))), 2.0)) * middling + 0.22 * (1.0 - middling);
    c *= 0.88 + 0.24 * mix(0.5, mottled(vec3(p.x * 60.0, p.y * 4.0, p.z * 3.0)), near);
    c *= (1.0 - 0.75 * seam(across, 0.04)) * (0.8 + 0.35 * broad);
    return Look(c, 0.25, 24.0, 0.0, 0.0);
  }
  if (${is('varnish')}) {
    float grain = mix(0.5, mottled(p * vec3(38.0, 9.0, 9.0)) * 0.6 + mottled(p * vec3(9.0, 40.0, 6.0)) * 0.4, middling);
    return Look(c * (0.62 + 0.76 * grain) * (0.85 + 0.3 * broad), 0.75, 90.0, 0.0, 0.0);
  }
  if (${is('paint', 'trim', 'crate')}) {
    c *= (0.86 + 0.24 * broad) * (0.96 + 0.08 * fine);
    if (vStuff == ${STUFF.indexOf('paint')}) c = mix(c, vec3(0.2, 0.09, 0.035), 0.75 * worn * middling * smoothstep(0.42, 0.66, mottled(vec3(p.x * 6.0, p.y * 0.7, p.z * 6.0)) * mottled(p * 1.4 + 2.0) * 1.7));
    return Look(c, 0.45, 50.0, 0.0, 0.0);
  }
  if (${is('iron')}) {
    c = mix(c, vec3(0.2, 0.085, 0.035), (0.25 + 0.65 * worn) * smoothstep(0.45, 0.75, mottled(p * 7.0) * 0.6 + 0.4 * broad));
    return Look(c, 0.35, 30.0, 0.35, 0.0);
  }
  if (${is('brass')}) return Look(c * (0.8 + 0.4 * broad), 0.8, 70.0, 0.85, 0.0);
  if (${is('sail')}) {
    c *= (0.9 + 0.16 * broad) * (1.0 - 0.17 * seam(vMade.x / 0.72, 0.022)) * (0.97 + 0.06 * fine);
    return Look(c, 0.08, 8.0, 0.0, 0.5);
  }
  if (${is('net')}) {
    vec2 q = vMade * 17.0;
    vec2 d = abs(fract(vec2(q.x + q.y, q.x - q.y)) - 0.5);
    float w = max(fwidth(q.x), fwidth(q.y));
    float mesh = max(smoothstep(0.4 - w, 0.42 + w, d.x), smoothstep(0.4 - w, 0.42 + w, d.y));
    cover *= mix(0.35 + 0.65 * mesh, 0.55, smoothstep(0.25, 0.8, w)) * (0.25 + 0.75 * max(mesh, smoothstep(0.25, 0.8, w)));
    return Look(c * (0.7 + 0.6 * broad), 0.7, 30.0, 0.0, 0.3);
  }
  if (${is('glass')}) return Look(c, 1.0, 400.0, 0.0, 0.0);
  if (${is('rope')}) {
    c *= 0.8 + 0.4 * mix(0.5, abs(fract(dot(p, vec3(31.0, 43.0, 37.0))) - 0.5) * 2.0, near);
    return Look(c, 0.05, 8.0, 0.0, 0.0);
  }
  if (${is('fish')}) {
    c = mix(c, vec3(0.03, 0.07, 0.1), 0.8 * smoothstep(0.1, 0.8, (uAxes * n).y) * 0.6);
    return Look(c * (0.8 + 0.4 * fine), 1.0, 60.0, 0.5, 0.0);
  }
  if (${is('float', 'rubber', 'wet', 'boots', 'glove')}) return Look(c * (0.8 + 0.35 * broad), 0.4, 26.0, 0.0, 0.0);
  if (${is('eye')}) return Look(c, 1.0, 300.0, 0.0, 0.0);
  if (${is('skin')}) {
    // Blood shows through where skin is thin, and wind and sun redden cheeks and noses.
    float warm = smoothstep(0.045, 0.0, abs(p.y - 1.6)) * smoothstep(-0.03, -0.09, p.z) * step(abs(p.x), 0.09);
    return Look(c * (0.92 + 0.16 * fine) * mix(vec3(1.0), vec3(1.12, 0.84, 0.8), 0.7 * warm), 0.28, 22.0, 0.0, 0.18);
  }
  if (${is('hair')}) return Look(c * (0.6 + 0.8 * mix(0.5, mottled(p * vec3(150.0, 35.0, 150.0)), near)), 0.3, 18.0, 0.0, 0.0);
  if (${is('hat')}) {
    float knit = near > 0.0 ? sin(atan(p.x, p.z + 0.01) * 60.0) * sin(p.y * 420.0) : 0.0;
    return Look(c * (0.9 + 0.2 * broad + 0.22 * knit * near), 0.04, 6.0, 0.0, 0.0);
  }
  // Woven and worn cloth.
  if (${is('coat')}) return Look(c * (0.84 + 0.3 * broad) * (0.96 + 0.08 * fine), 0.3, 22.0, 0.0, 0.0);
  return Look(c * (0.8 + 0.3 * broad) * (0.94 + 0.12 * fine), 0.05, 8.0, 0.0, 0.12);
}
void main() {
  vec3 v = -normalize(vWay), n = normalize(vNormal);
  float pixel = max(length(dFdx(vPlace)), length(dFdy(vPlace))), cover = vThick;
  bool back = dot(n, v) < 0.0;
  if (back) n = -n;
  Look it = look(n, cover, pixel);
  // Bare planks on the inside of a hull.
  if (back && vStuff == ${STUFF.indexOf('hull')}) it = Look(uColours[${STUFF.indexOf('varnish')}] * 0.8, 0.3, 30.0, 0.0, 0.0);
  float open = mix(0.12, 1.0, vOpen), facing = dot(n, SUN);
  // Looked up a little towards the light, or thin things would shade themselves in stripes.
  vec3 flatly = normalize(vNormal), lifted = flatly * sign(dot(flatly, SUN)) * (0.02 + 0.03 * (1.0 - abs(dot(flatly, SUN)))) + SUN * 0.02;
  float free = uShaded > 0.0 ? unshaded(shadeAt(vOwn + lifted * uAxes)) : 1.0;
  float lit = max(facing, 0.0) * free;
  vec3 beam = SUNLIGHT * 1.55 * reaching(vWay);
  // Light that comes through from behind: much through a sail, a little round the edge of skin and cloth.
  vec3 c = it.paint * (skylit(n) * open + beam * (lit * (1.0 - 0.35 * it.through) + it.through * max(-facing, 0.0) * mix(0.35, 1.0, free)));
  vec3 own = vOwn, to = uLantern.xyz - own;
  float near = dot(to, to);
  c += it.paint * vec3(1.0, 0.8, 0.52) * uLantern.w * (0.25 + max(dot(n, uAxes * normalize(to)), 0.0)) * open / (0.35 + near);
  c += it.paint * lamplit(vWay);
  vec3 h = normalize(v + SUN), r = reflect(-v, n);
  float over = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0) * (0.35 + 0.65 * it.gloss);
  vec3 mirror = mix(vec3(over), it.paint, it.metal) * it.gloss;
  c = c * (1.0 - it.metal * 0.7) * (1.0 - over * it.gloss) + mirror * (allAround(r, 1.0 - 0.8 * it.gloss) * open * mix(0.45, 1.0, free) + beam * free * step(0.0, facing) * pow(max(dot(n, h), 0.0), it.sharp) * it.sharp * 0.035);
  if (${is('glass')}) c += vec3(1.0, 0.72, 0.38) * uBurns.x * 0.5;
  if (${is('lamp')}) c += vec3(1.0, 0.8, 0.5) * uBurns.y * 2.5;
  colour = vec4(hazed(c, vWay), cover);
}`)

    const shade = createProgram(gl, /* glsl */ `
${PLACED}
${SHADED}
void main() {
  vec3 n, p = placed(n);
  gl_Position = vec4(shadeAt(p) * 2.0 - 1.0, 1.0);
}`, 'void main() {}')

    // Foam behind boats, and lines too thin for anything else.
    const strip = createProgram(gl, /* glsl */ `
layout(location = 0) in vec4 aAt;          // from the eye, and how thick it is
layout(location = 1) in vec4 aMade;        // across, -1 to 1; metres along; how old; 1 for a line, or how wide half of it is, below 0
uniform mat4 uView;
out vec3 vWay;
out vec4 vMade;
out float vThick;
void main() {
  vec3 at = aAt.xyz;
  at.y -= dot(at.xz, at.xz) * ${CURVE};
  vWay = at;
  vMade = aMade;
  vThick = aAt.w;
  // A little nearer to the eye than the water it lies on.
  vec4 seen = uView * vec4(at, 1.0), nearer = uView * vec4(at * (aMade.w > 0.5 ? 1.0 : 0.985), 1.0);
  seen.z = nearer.z / nearer.w * seen.w;
  gl_Position = seen;
}`, /* glsl */ `
in vec3 vWay;
in vec4 vMade;
in float vThick;
out vec4 colour;
${common}
void main() {
  if (vMade.w > 0.5) {
    colour = vec4(hazed(vec3(0.5) * (skylit(vec3(0.0, 1.0, 0.0)) + SUNLIGHT * 0.5), vWay), vThick);
    return;
  }
  float far = length(vWay), across = abs(vMade.x), age = vMade.z;
  // White where the bow throws it aside and where the stern has stirred it, lace in between, and less and less of it.
  float edges = smoothstep(0.5, 0.86, across) * (1.0 - smoothstep(0.86, 1.0, across)), middle = 1.0 - smoothstep(0.05, 0.66, across);
  vec2 q = vec2(vMade.x * -vMade.w, vMade.y);
  float wide = max(length(dFdx(q)), length(dFdy(q)));
  q += 0.35 * (vec2(mottled(vec3(q * 1.3, 1.0)), mottled(vec3(q * 1.3, 5.0))) - 0.5);
  // Bubbles gather in threads round open patches, which grow as it gets older.
  float patches = mottled(vec3(q * 1.1, 2.0 + age * 3.0)), threads = 1.0 - abs(2.0 * mottled(vec3(q * 3.4, age * 4.0)) - 1.0);
  float finer = 1.0 - abs(2.0 * mottled(vec3(q * 8.7, 7.0)) - 1.0), grain = mottled(vec3(q * 24.0, 3.0));
  float lace = mix(0.46, 0.4 * patches + 0.32 * threads + 0.2 * finer + 0.14 * grain, 1.0 - smoothstep(0.15, 0.7, wide));
  float much = (0.62 * edges * (1.0 - 0.7 * age) + 0.72 * middle * (1.0 - 0.5 * age)) * (1.0 - age) * vThick;
  float foam = smoothstep(0.92 - much, 1.42 - 0.85 * much, lace + 0.28);
  vec3 c = vec3(0.86) * (skylit(vec3(0.0, 1.0, 0.0)) + SUNLIGHT * 1.4 * max(SUN.y, 0.0) * reaching(vWay));
  colour = vec4(hazed(c, vWay), 0.8 * foam * smoothstep(0.0, 0.12, 1.0 - across));
}`)
    programs = { solid, shade, strip }
    return programs
  }

  function buffer(kind: number, data: BufferSource | number, usage: number) {
    const made = gl.createBuffer()
    gl.bindBuffer(kind, made)
    if (typeof data === 'number') gl.bufferData(kind, data, usage)
    else gl.bufferData(kind, data, usage)
    return made
  }
  /** Hands a model to the graphics card. */
  function keep(name: string, { corners, triangles, span, meshes, marks }: Packed) {
    const array = gl.createVertexArray()
    gl.bindVertexArray(array)
    buffer(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW)
    for (let i = 0; i < 6; i++) gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(0, 3, gl.SHORT, true, CORNER, 0)
    gl.vertexAttribIPointer(1, 2, gl.UNSIGNED_BYTE, CORNER, 6)
    gl.vertexAttribPointer(2, 3, gl.BYTE, true, CORNER, 8)
    gl.vertexAttribPointer(3, 1, gl.UNSIGNED_BYTE, true, CORNER, 11)
    gl.vertexAttribIPointer(4, 2, gl.UNSIGNED_BYTE, CORNER, 12)
    gl.vertexAttribPointer(5, 2, gl.SHORT, false, CORNER, 14)
    // In each mesh all that is seen through goes to the end, to be drawn after the sea and the sky.
    const bytes = new Uint8Array(corners)
    const net = STUFF.indexOf('net')
    const sorted = new Uint32Array(triangles.length)
    const ranges = new Map<string, Range>()
    for (const mesh of meshes) {
      let [front, last] = [mesh.from, mesh.from + mesh.count]
      const later: number[] = []
      for (let i = mesh.from; i < mesh.from + mesh.count; i += 3) {
        const stuff = bytes[triangles[i] * CORNER + 6]
        if (stuff >= THIN || stuff === net) later.push(i)
        else {
          sorted.set(triangles.subarray(i, i + 3), front)
          front += 3
        }
      }
      for (const i of later.reverse()) sorted.set(triangles.subarray(i, i + 3), (last -= 3))
      ranges.set(mesh.name, { ...mesh, solid: front - mesh.from })
    }
    buffer(gl.ELEMENT_ARRAY_BUFFER, sorted, gl.STATIC_DRAW)
    gl.bindVertexArray(null)
    kept.set(name, { array, span, meshes: ranges, net: marks?.net })
  }

  const strips = new Float32Array(STRIPS * STRIP)
  let stripped: { array: WebGLVertexArrayObject; data: WebGLBuffer } | null = null
  let shading: ReturnType<typeof createShade> | null = null
  const SIZE = 1536
  /** Three rows that take a boat's own places to the picture from the sun. */
  const rows = new Float32Array(12)

  /** What placing needs, for the program in use. */
  function place(p: Program, f: Figure, t: number) {
    const model = kept.get(f.model)!
    gl.uniform1f(p.at('uSpan'), model.span)
    gl.uniform4fv(p.at('uBones'), f.bones)
    gl.uniform1f(p.at('uBlows'), t % 600)
    if (f.net && model.net) {
      const { low, top, step } = model.net
      const down = low.map((v, i) => v - top[i])
      const long = Math.hypot(...down)
      gl.uniform3fv(p.at('uNet'), [...top, ...down.map((v) => v / long)])
      gl.uniform3f(p.at('uRuns'), f.net[0] % step, f.net[1], 1)
    } else gl.uniform3f(p.at('uRuns'), 0, 0, 0)
    gl.uniform4fv(p.at('uShadeAt'), rows)
  }
  const range = (f: Figure) => {
    const model = kept.get(f.model)
    const mesh = model?.meshes.get(f.mesh)
    return model && mesh ? { model, mesh } : null
  }
  function figures(view: View, all: Figure[], t: number, through: boolean) {
    const p = start().solid
    p.use()
    lightOf(context).bind(p)
    gl.uniform4fv(p.at('uLit'), lamp)
    gl.uniform1f(p.at('uPixel'), (2 * Math.tan(view.halfAngle)) / view.height)
    shading ??= createShade(gl, SIZE)
    bindTexture(gl, UNIT, shading.shade)
    gl.uniform1i(p.at('uShade'), UNIT)
    gl.uniformMatrix4fv(p.at('uView'), false, fromEye(view))
    for (const f of all) {
      const it = range(f)
      if (!it) continue
      const { model, mesh } = it
      const [from, count] = through ? [mesh.from + mesh.solid, mesh.count - mesh.solid] : [mesh.from, mesh.solid]
      if (!count) continue
      place(p, f, t)
      gl.uniform3fv(p.at('uAt'), f.at.map((v, i) => v - view.eye[i]))
      gl.uniformMatrix3fv(p.at('uAxes'), false, f.axes.flat())
      gl.uniform3fv(p.at('uColours'), f.colours)
      gl.uniform3f(p.at('uBurns'), f.lit[0], f.lit[1], f.worn)
      gl.uniform4fv(p.at('uLantern'), f.lamp)
      gl.uniform1f(p.at('uShaded'), f.shaded ? 1 : 0)
      gl.bindVertexArray(model.array)
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, from * 4)
    }
    gl.bindVertexArray(null)
  }
  let lamp = new Float32Array(4)

  /** Corners of strips in a row, with doubled ones where the next begins. */
  function lay(view: View, corners: number[][]): number {
    const n = Math.min(STRIPS, corners.length)
    for (let i = 0; i < n; i++) {
      const [x, y, z, thick, ...made] = corners[i]
      strips.set([x - view.eye[0], y - view.eye[1], z - view.eye[2], thick, ...made], i * STRIP)
    }
    return n
  }
  function drawStrips(view: View, corners: number[][], kind: number) {
    const n = lay(view, corners)
    if (!n) return
    if (!stripped) {
      const array = gl.createVertexArray()
      gl.bindVertexArray(array)
      const data = buffer(gl.ARRAY_BUFFER, strips.byteLength, gl.DYNAMIC_DRAW)
      for (let i = 0; i < 2; i++) {
        gl.enableVertexAttribArray(i)
        gl.vertexAttribPointer(i, 4, gl.FLOAT, false, STRIP * 4, i * 16)
      }
      stripped = { array, data }
    }
    gl.bindVertexArray(stripped.array)
    gl.bindBuffer(gl.ARRAY_BUFFER, stripped.data)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, strips, 0, n * STRIP)
    const p = start().strip
    p.use()
    lightOf(context).bind(p)
    gl.uniformMatrix4fv(p.at('uView'), false, fromEye(view))
    gl.uniform4fv(p.at('uLit'), lamp)
    gl.drawArrays(kind, 0, n)
    gl.bindVertexArray(null)
  }

  return {
    keep,
    has: (name: string) => kept.has(name),
    prepare: () => void start(),
    set lamp(to: Float32Array<ArrayBuffer>) { lamp = to },
    /** The sun's picture of one boat and her crew. `sun` is the way to it in her own directions, `round` how large she is, m. */
    castShadow(all: Figure[], sun: Vector, middle: Vector, round: number, t: number) {
      const seen = all.filter((f) => f.shaded)
      if (!seen.length) return
      const aside = Math.abs(sun[1]) < 0.99 ? unit(cross(sun, [0, 1, 0])) : ([1, 0, 0] as Vector)
      const up = cross(aside, sun)
      ;[aside, up, sun.map((v) => -v)].forEach((way, i) => rows.set([...way.map((v) => v / (2 * round)), 0.5 - way.reduce((sum, v, k) => sum + v * middle[k], 0) / (2 * round)], i * 4))
      shading ??= createShade(gl, SIZE)
      gl.bindFramebuffer(gl.FRAMEBUFFER, shading.frame)
      gl.viewport(0, 0, SIZE, SIZE)
      gl.enable(gl.DEPTH_TEST)
      gl.disable(gl.BLEND)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.enable(gl.POLYGON_OFFSET_FILL)
      gl.polygonOffset(1.5, 2)
      const p = start().shade
      p.use()
      for (const f of seen) {
        const it = range(f)
        if (!it) continue
        place(p, f, t)
        gl.bindVertexArray(it.model.array)
        gl.drawElements(gl.TRIANGLES, it.mesh.solid, gl.UNSIGNED_INT, it.mesh.from * 4)
      }
      gl.bindVertexArray(null)
      gl.disable(gl.POLYGON_OFFSET_FILL)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    },
    /** Boats and people, and then lids over the boats, of which only the depth is drawn: they keep the sea out. */
    solid(view: View, all: Figure[], lids: number[][], t: number) {
      if (!all.length) return
      gl.enable(gl.DEPTH_TEST)
      gl.disable(gl.BLEND)
      figures(view, all, t, false)
      gl.colorMask(false, false, false, false)
      drawStrips(view, lids, gl.TRIANGLES)
      gl.colorMask(true, true, true, true)
    },
    /** Foam, ropes, nets and lines, over sea and sky. */
    air(view: View, all: Figure[], wakes: number[][], lines: number[][], t: number) {
      if (!all.length) return
      gl.enable(gl.DEPTH_TEST)
      gl.depthMask(false)
      gl.enable(gl.BLEND)
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
      drawStrips(view, wakes, gl.TRIANGLES)
      figures(view, all, t, true)
      drawStrips(view, lines, gl.TRIANGLES)
      gl.disable(gl.BLEND)
      gl.depthMask(true)
    },
  }
}
export type BoatDrawing = ReturnType<typeof createBoatDrawing>
/** Bones that leave everything where it is. */
export function still(many: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(BONES.length * ROWS)
  for (let i = 0; i < many; i++) out.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], i * ROWS)
  return out
}

const cross = (a: Vector, b: Vector): Vector => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Vector): Vector => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
/** The view, for places measured from the eye. */
function fromEye({ viewProjection: m, eye }: View): Float32Array {
  const out = new Float32Array(m)
  for (let r = 0; r < 4; r++) out[12 + r] = m[r] * eye[0] + m[4 + r] * eye[1] + m[8 + r] * eye[2] + m[12 + r]
  return out
}
