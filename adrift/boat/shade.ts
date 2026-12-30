/* The sun's view of the boat, which shadows are found with, and how parts of her move. */

import type { Gl } from '../picture/gl.ts'
import type { Vector } from './shapes.ts'

/** How a part has moved from where it was made. */
export interface Motion {
  shift?: Vector
  /** Turned around this axis through its origin, by so many radians. */
  axis?: Vector
  angle?: number
}

/** Boat to the sun's picture of it, 0 to 1. */
export const SHADE = /* glsl */ `
vec3 shadeAt(vec3 p, mat3 turn) {
  vec3 s = SUN * turn;
  vec3 a = normalize(cross(s, abs(s.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0)));
  vec3 q = p - vec3(0.0, 2.4, 0.3);
  return vec3(dot(q, a), dot(q, cross(a, s)), -dot(q, s)) / 17.4 + 0.5;
}`
export const SHADOW = /* glsl */ `
precision highp sampler2DShadow;
uniform sampler2DShadow uShade;
float unshaded(vec3 at) {
  if (any(lessThan(at.xy, vec2(0.0))) || any(greaterThan(at.xy, vec2(1.0)))) return 1.0;
  at.z = clamp(at.z, 0.0, 0.9999);
  // Weights that change smoothly from point to point, over five by five of them (after Ignacio Castaño). With fewer, light that
  // grazes a wall draws the points as teeth along each shadow, and they crawl as the boat rolls.
  float size = float(textureSize(uShade, 0).x);
  vec2 p = at.xy * size + 0.5, b = floor(p), f = p - b;
  b = (b - 0.5) / size;
  vec2 w0 = 4.0 - 3.0 * f, w2 = 1.0 + 3.0 * f;
  vec2 o0 = ((3.0 - 2.0 * f) / w0 - 2.0) / size, o1 = ((3.0 + f) / 7.0) / size, o2 = (f / w2 + 2.0) / size;
  #define SEE(X, Y) texture(uShade, vec3(b + vec2(X, Y), at.z))
  return (w0.y * (w0.x * SEE(o0.x, o0.y) + 7.0 * SEE(o1.x, o0.y) + w2.x * SEE(o2.x, o0.y))
        + 7.0 * (w0.x * SEE(o0.x, o1.y) + 7.0 * SEE(o1.x, o1.y) + w2.x * SEE(o2.x, o1.y))
        + w2.y * (w0.x * SEE(o0.x, o2.y) + 7.0 * SEE(o1.x, o2.y) + w2.x * SEE(o2.x, o2.y))) / 144.0;
}`

/** A picture of how far things are from the sun, to find shadows with. */
export function createShade(gl: Gl, size: number) {
  const shade = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, shade)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL)
  const frame = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shade, 0)
  gl.drawBuffers([gl.NONE])
  gl.readBuffer(gl.NONE)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  return { shade, frame }
}

/** A part's place and turn as a matrix. */
export function placedAt(m: Float32Array, at: Vector, { shift = [0, 0, 0], axis = [0, 1, 0], angle = 0 }: Motion): void {
  const [x, y, z] = axis
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  const k = 1 - c
  m.set([
    c + x * x * k, y * x * k + z * s, z * x * k - y * s, 0,
    x * y * k - z * s, c + y * y * k, z * y * k + x * s, 0,
    x * z * k + y * s, y * z * k - x * s, c + z * z * k, 0,
    at[0] + shift[0], at[1] + shift[1], at[2] + shift[2], 1,
  ])
}
