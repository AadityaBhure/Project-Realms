/* What every shader may ask about the light. */

import type { Context, Program } from './gl.ts'
import type { Hollow } from '../sea/water.ts'

/** Where light comes from. */
export interface Light {
  /**
   * GLSL defining:
   *   vec3 SUN        direction of the brightest light, sun or moon
   *   vec3 SUNLIGHT   its colour and strength, 1 for a low sun in clear air
   *   vec3 SUNSHINE   the same without that sun's own tint, for things coloured to suit it
   *   vec3 SKYLIGHT   light from the whole sky, compared with that of a clear day
   *   vec3 sky(vec3 d)      what the sea mirrors from a direction
   *   vec3 beyond(vec3 d)   what the eye sees there, with the sun's disc
   *   float reaching(vec3 off)   share of SUN's light that gets to a place this far from the viewer
   *   vec3 finish(vec3 c)   from light to screen
   * If it defines UNDEVELOPED, finish() keeps all of the light, for something else to turn into a picture.
   * If it defines SHADED, some of the sea lies in shade, and sunlight from deep in the water counts too.
   * If it defines VEILED, it also defines:
   *   vec3 veil(vec3 c, vec3 off)   what is left of a colour at a place this far from the viewer
   *   void pelted(vec2 at, float far, inout vec2 slope, inout float rough, out float splash)   what falls on the water
   */
  glsl: string
  /** Hands a program its values. Texture units from 9 up are free. */
  bind(program: Program): void
}

/** Whatever is lit has to be made after the sky. */
export function lightOf({ light }: Context): Light {
  if (!light) throw new Error('Nothing can be lit before there is a sky.')
  return light
}
/** And the water after the boat, which keeps it out. */
export function hollowOf({ hollow }: Context): Hollow {
  if (!hollow) throw new Error('The sea needs to know where the boat is.')
  return hollow
}

export const EARTH = 6_371_000 / (1 - 0.13)
/** The curve of the Earth, so the horizon sits where it should. */
export const CURVE = `(1.0 / ${(2 * EARTH).toFixed(1)})`
