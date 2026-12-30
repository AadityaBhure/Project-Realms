/* What the parts of Adrift share: the boat with everything on her, who looks and hears from where, and the moment that is drawn. */

import type { Model } from './boat/model.ts'
import type { Vector } from './boat/shapes.ts'
import type { Ship } from './boat/ship.ts'
import type { Things } from './boat/things.ts'
import type { Walker } from './boat/walker.ts'
import type { createYacht, Yacht } from './boat/yacht.ts'
import type { Settings } from './sea/options.ts'
import type { View } from './sea/water.ts'
import type { Sounds } from './sound/sounds.ts'

export type Afloat = ReturnType<typeof createYacht>

/** Where someone looks from and which ways, in the boat's own directions. */
export interface Gaze {
  eye: Vector
  ahead: Vector
  right: Vector
  up: Vector
}

/** The boat, everything on her, and the sea around her. */
export interface Bench {
  model: Model
  ship: Ship
  walker: Walker
  things: Things
  sounds: Sounds
  /** How she moves and what pushes her, and where she is now. */
  afloat: Afloat
  body: Yacht
  /** Height of the sea at a place in the world. */
  water(x: number, z: number): number
  /** How the water there moves to and fro, m/s. */
  flows(x: number, z: number): [number, number]
  /** How it blows over the sea, m/s. */
  wind(): { x: number; z: number }
}

/** What someone hears from: where they are on board, and what is going on. Places and directions are the boat's own. */
export interface Scene {
  dt: number
  eye: Vector
  yaw: number
  pitch: number
  body: Yacht
  engines: Afloat['engines']
  things: Things
  /** The wind as it is felt on board, m/s. */
  wind: Vector
  /** The wind over the sea, m/s. */
  sea: number
  /** How high the water stands above a place on board, m. */
  deep(at: Vector): number
  /** A foot is put down, and whether in a hurry. */
  steps: boolean
  hurry: boolean
}

/** The picture that is about to be drawn. */
export interface Moment {
  view: View
  dt: number
  t: number
  /** The sea as it is now. The weather changes it. */
  state: Settings
  /** Height of the sun, -1 to 1. */
  sun: number
  /** Lets the waves become others in so many seconds. */
  turnSea(to: Settings, seconds: number): void
}
