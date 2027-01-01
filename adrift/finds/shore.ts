/*
 * What the water knows of the nearest island: where its shore runs, for surf and shallow water, and what it mirrors:
 * the rock, whatever stands tall beside it, and the lamp of a lighthouse.
 */

import type { Program } from '../picture/gl.ts'
import type { Isle } from './isle.ts'

/** Something tall that the water mirrors: where it stands, half its width, how high it reaches, and its colour. */
export interface Post {
  at: [number, number]
  wide: number
  high: number
  colour: [number, number, number]
}
export function createShore() {
  const isle = new Float32Array(4)
  const bends = new Float32Array(10)
  const posts = new Float32Array(8)
  const colours = new Float32Array(6)
  const lantern = new Float32Array(4)
  return {
    glsl: /* glsl */ `
uniform vec4 uIsle;        // where its middle is, how far its shore is from there, and how high it is, or 0
uniform vec2 uBends[5];
uniform vec4 uPosts[2];    // where, half the width, and how high, or 0
uniform vec3 uPaints[2];
uniform vec4 uLantern;     // where, and how brightly it shines this way
/** How far a place is from the shore, m, below 0 on land. */
float offshore(vec2 at) {
  float far = length(at), angle = atan(at.y, at.x), sum = 1.0;
  for (int i = 0; i < 5; i++) sum += uBends[i].x * cos(float(i + 2) * angle + uBends[i].y);
  return far - uIsle.z * sum;
}
/** What of it is seen from the water in a direction, and how much it hides. Rough water blurs it. */
vec4 mirroredShore(vec3 from, vec3 way, float sigma) {
  vec4 got = vec4(0.0);
  float flatly = max(length(way.xz), 1e-3);
  vec2 along = way.xz / flatly;
  float climbs = way.y / flatly;
  if (uIsle.w > 0.0) {
    vec2 off = uIsle.xy - from.xz;
    float ahead = dot(off, along), aside = length(off - along * ahead);
    float wide = uIsle.z * 1.05;
    if (ahead > 0.0 && aside < wide * 1.3) {
      float u = aside / wide, high = uIsle.w * max(0.0, 1.0 - u * u) + 1.0;
      float met = max(0.0, ahead - 0.6 * wide * sqrt(max(0.0, 1.0 - u * u)));
      float y = from.y + climbs * met, blur = 0.8 + 0.9 * sigma * met;
      float hides = (1.0 - smoothstep(high - blur, high + blur, y)) * (1.0 - smoothstep(0.92, 1.25, u));
      vec3 face = vec3(-along.x, 0.35, -along.y);
      got = vec4(vec3(0.17, 0.15, 0.125) * (SKYLIGHT * vec3(0.36, 0.43, 0.5) + SUNLIGHT * 1.35 * max(dot(normalize(face), SUN), 0.0)), hides * 0.92);
    }
  }
  for (int i = 0; i < 2; i++) {
    if (uPosts[i].w <= 0.0) continue;
    vec2 off = uPosts[i].xy - from.xz;
    float ahead = dot(off, along);
    if (ahead < 1.0) continue;
    float aside = length(off - along * ahead), blur = 0.2 + 0.5 * sigma * ahead + 0.5 * max(0.0, uPosts[i].z - 2.4), y = from.y + climbs * ahead;
    float hides = (1.0 - smoothstep(uPosts[i].z - blur, uPosts[i].z + blur, aside)) * min(1.0, uPosts[i].z / blur) * (1.0 - smoothstep(uPosts[i].w - 2.0 * blur, uPosts[i].w + 2.0 * blur, y));
    vec3 face = vec3(-along.x, 0.0, -along.y);
    got = mix(got, vec4(uPaints[i] * (SKYLIGHT * vec3(0.36, 0.43, 0.5) + SUNLIGHT * 1.2 * max(0.15 * SUN.y, dot(face, SUN))), 1.0), hides * 0.9);
  }
  return got;
}
`,
    bind(p: Program, gl: WebGL2RenderingContext) {
      gl.uniform4fv(p.at('uIsle'), isle)
      gl.uniform2fv(p.at('uBends'), bends)
      gl.uniform4fv(p.at('uPosts'), posts)
      gl.uniform3fv(p.at('uPaints'), colours)
      gl.uniform4fv(p.at('uLantern'), lantern)
    },
    /** The nearest island, if one is near enough to matter. */
    set isle(to: Isle | null) {
      if (!to) {
        isle.fill(0)
        return
      }
      isle.set([...to.at, to.round, to.high])
      to.bends.forEach((bend, i) => bends.set(bend, i * 2))
    },
    set posts(to: Post[]) {
      posts.fill(0)
      to.slice(0, 2).forEach((one, i) => {
        posts.set([...one.at, one.wide, one.high], i * 4)
        colours.set(one.colour, i * 3)
      })
    },
    /** Where the lamp is in the world, and how brightly it shines this way now. */
    lantern: (x: number, y: number, z: number, strong: number) => lantern.set([x, y, z, strong]),
  }
}
export type Shore = ReturnType<typeof createShore>
