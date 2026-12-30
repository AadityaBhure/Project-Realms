/* What the things on board ask of the sounds. ears.ts makes them. */

import type { Vector } from '../boat/shapes.ts'

/** More about a sound: which thing, on what, where, how fast, m/s, and how heavy, kg. */
export interface What {
  name?: string
  on?: string
  at?: Vector
  speed?: number
  mass?: number
  kind?: 'switch' | 'knob' | 'lever' | 'key'
}

export interface Sounds {
  muted: boolean
  /** The first sound may only begin once someone has pressed something. */
  open(): void
  /** While the page is out of sight. */
  rest(): void
  wake(): void
  /** How much slides over something now, and how high the flame of the cooker is. */
  level(name: 'rub' | 'flame', to: number, what?: What): void
  strike(feel: string, what?: What): void
  click(what?: What): void
  splash(what?: What): void
  pour(what?: What): void
  sip(what?: What): void
  /** The gas of the cooker catches. */
  lights(at: Vector): void
  /** One stroke of the wipers takes so many seconds. */
  wipe(long: number): void
  thud(): void
  clink(): void
  /** A short blast of the horn, or as long as it is held. */
  horn(): void
  blow(on: boolean): void
  /** An engine is cranked from and until so many seconds after its key was turned. */
  crank(from: number, until: number): void
}
