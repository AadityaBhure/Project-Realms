/* What a sea must provide for the shaders, the light and the boat. */

import type { Program } from '../picture/gl.ts'
import type { SeaState } from './spectrum.ts'
import type { Gathering } from './waves.ts'

export interface Surface {
  /**
   * GLSL defining:
   *   vec3 surfacePlace(vec2 p, float spacing)  how far the water at rest point p has moved
   *   void surfaceShape(vec2 p, out vec2 slope, out float lost, out vec2 squeeze)
   *   vec2 surfaceSqueeze()                     average and variance of the squeeze
   *   vec3 surfaceBend(vec2 p, float cell)      sideways stretch along x, along z, and shear
   *   float surfaceHeld(vec2 p, float cell)     recent squeeze
   */
  glsl: string
  /** Advance to time t; dt since the last step. */
  step(t: number, dt: number): void
  bind(program: Program, unit: number, sharp: number): void
  setState(state: SeaState, seconds: number): void
  /** Lets a giant wave gather. Its crest passes one place at one time. */
  send(wave: Gathering): void
  /** Finishes a slow change within this many seconds. */
  hurry(seconds: number): void
  /** Whether to read the waves less sharply at a slant, which is much of the work on weak graphics. */
  soften(soft: boolean): void
  /** Water height for floating things and sightlines. */
  height(x: number, z: number, t: number): number
  /** The resting place of the water now at (x, z). */
  rest(x: number, z: number, t: number): [number, number]
  /** Mean square slope carried by the waves it includes. */
  readonly resolvedSlope: number
  readonly waveHeight: number
  dispose(): void
}
